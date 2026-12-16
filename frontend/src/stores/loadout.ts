import {computed, onScopeDispose, ref, shallowRef, watch} from "vue";
import {defineStore} from "pinia";
import {fetchOptions} from "../services/api";
import {createSolverClient} from "../services/solverClient";
import {readRecentAircraft, saveRecentAircraft} from "../services/recentAircraft";
import {buildOptionRows, groupRows, prepareOption, preparePylons} from "../domain/options";
import {DEFAULTS, safeInteger} from "../domain/defaults";
import {
  activeQuantities, createConfiguration, initialFromSolution, rowSelected,
  unitValue, validateFixedPylons, withOverride, type RowQuantitySetting,
} from "../domain/configuration";
import {summarizeInitial} from "../domain/summary";
import type {SolverInput} from "../domain/solver";
import type {
  BombingRewardProfile, OptionRow, PreparedOption, PreparedPylon, Solution, SolveResult, SortBy,
} from "../types";

type AppStatus = "idle" | "loading" | "solving" | "ready" | "empty" | "error";

interface AircraftData {
  id: string;
  options: PreparedOption[];
  pylons: PreparedPylon[];
  profile: BombingRewardProfile | null;
}

export const useLoadoutStore = defineStore("loadout", () => {
  // Immutable snapshots stay free of Vue proxies across the Worker boundary.
  const aircraft = shallowRef<AircraftData | null>(null);
  const config = shallowRef(createConfiguration());
  const recentIds = ref(readRecentAircraft());
  const targetDamage = ref<number>(DEFAULTS.targetDamage);
  const top = ref<number>(DEFAULTS.top);
  const maxOverkill = ref<number>(DEFAULTS.maxOverkill);
  const sortBy = ref<SortBy>(DEFAULTS.sortBy);
  const status = ref<AppStatus>("idle");
  const errorMessage = ref("");
  const lastResult = shallowRef<SolveResult | null>(null);
  const solver = createSolverClient();
  let controller: AbortController | null = null;
  let revision = 0;

  const loadedAircraft = computed(() => aircraft.value?.id ?? null);
  const options = computed(() => aircraft.value?.options ?? []);
  const pylons = computed(() => aircraft.value?.pylons ?? []);
  const optionById = computed(() => new Map(options.value.map((option) => [option.option_id, option])));
  const allRows = computed(() => buildOptionRows(options.value));
  const rowById = computed(() => new Map(allRows.value.map((row) => [row.id, row])));
  const groupedRows = computed(() => groupRows(allRows.value));
  const selectedRowCount = computed(() => allRows.value.filter(isRowSelected).length);
  const allRowsSelected = computed(() => allRows.value.length > 0 && selectedRowCount.value === allRows.value.length);
  const allRowsPartiallySelected = computed(() => selectedRowCount.value > 0 && !allRowsSelected.value);
  const fixedPylons = computed(() => config.value.fixed);
  const fixedConflict = computed(() => validateFixedPylons(pylons.value, fixedPylons.value));
  const initialSummary = computed(() => summarizeInitial(
    fixedPylons.value, optionById.value, config.value.overrides, aircraft.value?.profile ?? null,
  ));
  const isBusy = computed(() => status.value === "loading" || status.value === "solving");
  const canSolve = computed(() => Boolean(aircraft.value) && !isBusy.value);

  function invalidateResult(): void {
    revision++;
    if (status.value === "solving") solver.cancel();
    lastResult.value = null;
    if (aircraft.value) {
      errorMessage.value = "";
      status.value = "ready";
    }
  }

  watch([targetDamage, top, maxOverkill, sortBy], invalidateResult, {flush: "sync"});
  onScopeDispose(() => {
    revision++;
    controller?.abort();
    solver.cancel();
  });

  async function selectAircraft(value: string): Promise<void> {
    const id = value.trim().toLowerCase();
    if (!id || loadedAircraft.value === id) return;
    controller?.abort();
    const request = new AbortController();
    controller = request;
    invalidateResult();
    aircraft.value = null;
    config.value = createConfiguration();
    status.value = "loading";
    errorMessage.value = "";
    try {
      const data = await fetchOptions(id, request.signal);
      if (request.signal.aborted) return;
      const prepared = data.options.map(prepareOption);
      const slots = preparePylons(data.pylons, prepared);
      if (!slots.some((slot) => slot.options.length)) {
        throw new Error("飞机数据缺少可用配置，请检查数据版本。");
      }
      aircraft.value = {id, options: prepared, pylons: slots, profile: data.reward_profile ?? null};
      recentIds.value = saveRecentAircraft(id, recentIds.value);
      status.value = "ready";
    } catch (error) {
      if (!request.signal.aborted) setError(error instanceof Error ? error.message : "读取挂载失败。");
    } finally {
      if (controller === request) controller = null;
    }
  }

  function setError(message: string): void {
    errorMessage.value = message;
    status.value = "error";
  }

  async function solve(): Promise<void> {
    const current = aircraft.value;
    if (!current || !canSolve.value) return;
    if (fixedConflict.value) return setError(fixedConflict.value);
    const request = ++revision;
    status.value = "solving";
    errorMessage.value = "";
    try {
      const startedAt = performance.now();
      const input: SolverInput = {
        pylons: current.pylons,
        rewardProfile: current.profile,
        targetDamage: safeInteger(targetDamage.value, DEFAULTS.targetDamage, 1),
        top: safeInteger(top.value, DEFAULTS.top, 1),
        maxOverkill: safeInteger(maxOverkill.value, DEFAULTS.maxOverkill, 0),
        sortBy: sortBy.value,
        allowedOptions: config.value.selected,
        damageOverrides: config.value.overrides,
        quantityConstraints: activeQuantities(config.value, rowById.value),
        fixedPylons: config.value.fixed,
      };
      const solutions = await solver.solve(input);
      if (request !== revision) return;
      lastResult.value = {
        aircraft: current.id,
        target_damage: input.targetDamage,
        reward_profile: input.rewardProfile,
        damage_overrides: input.damageOverrides,
        quantity_constraints: input.quantityConstraints,
        solutions,
        elapsed_ms: Math.round(performance.now() - startedAt),
      };
      status.value = solutions.length ? "ready" : "empty";
    } catch (error) {
      if (request === revision) setError(error instanceof Error ? error.message : "求解失败。");
    }
  }

  function isRowSelected(row: OptionRow): boolean {
    return rowSelected(row, config.value.selected);
  }

  function updateSelection(rowIds: string[]): void {
    const selected = new Set(rowIds.flatMap((id) => rowById.value.get(id)?.optionIds ?? []));
    config.value = {...config.value, selected};
    invalidateResult();
  }

  function toggleAllRows(): void {
    updateSelection(allRowsSelected.value ? [] : allRows.value.map((row) => row.id));
  }

  function rowDamageValue(id: string): number | null {
    return unitValue(rowById.value.get(id), config.value);
  }

  function setRowDamage(id: string, value: number | null): void {
    const row = rowById.value.get(id);
    if (!row || (value != null && (!Number.isFinite(value) || value < 0))) return;
    config.value = withOverride(config.value, row, value);
    invalidateResult();
  }

  function rowQuantityMode(id: string) {
    return config.value.quantities[id]?.mode ?? "at_least";
  }

  function rowQuantityValue(id: string) {
    return config.value.quantities[id]?.count ?? 0;
  }

  function updateQuantity(id: string, setting: RowQuantitySetting): void {
    const row = rowById.value.get(id);
    if (!row) return;
    const previous = rowQuantityValue(id);
    if (previous === setting.count && rowQuantityMode(id) === setting.mode) return;
    const quantities = {...config.value.quantities, [id]: setting};
    config.value = {...config.value, quantities};
    if (isRowSelected(row) && (previous || setting.count)) invalidateResult();
  }

  function toggleRowQuantityMode(id: string): void {
    updateQuantity(id, {count: rowQuantityValue(id), mode: rowQuantityMode(id) === "exact" ? "at_least" : "exact"});
  }

  function setRowQuantity(id: string, value: number | null): void {
    if (value != null && (!Number.isInteger(value) || value < 0 || value > 64)) return;
    updateQuantity(id, {count: value ?? 0, mode: rowQuantityMode(id)});
  }

  function fixedPylonChoiceConflict(slot: number, optionId: string | null): string | null {
    return validateFixedPylons(pylons.value, {...fixedPylons.value, [slot]: optionId});
  }

  function setFixedPylon(slot: number, value: string | null | undefined): void {
    const pylon = pylons.value.find((item) => item.slot === slot);
    if (!pylon || (value != null && !pylon.options.some((option) => option.option_id === value))) return;
    const fixed = {...fixedPylons.value};
    if (value === undefined) delete fixed[slot];
    else fixed[slot] = value;
    config.value = {...config.value, fixed};
    invalidateResult();
  }

  function useSolutionAsInitial(solution: Solution): void {
    config.value = {...config.value, fixed: initialFromSolution(solution, pylons.value)};
    invalidateResult();
  }

  return {
    aircraft, config, recentIds, loadedAircraft, options, pylons, optionById,
    targetDamage, top, maxOverkill, sortBy, status, errorMessage, lastResult, isBusy, canSolve,
    allRows, groupedRows, allRowsSelected, allRowsPartiallySelected, selectedRowCount,
    initialSummary, fixedPylons, fixedConflict, fixedPylonChoiceConflict,
    selectAircraft, solve, updateSelection, toggleAllRows, isRowSelected,
    rowDamageValue, setRowDamage, rowQuantityMode, rowQuantityValue, toggleRowQuantityMode,
    setRowQuantity, setFixedPylon, useSolutionAsInitial,
  };
});
