import type {
  FixedPylons, OptionRow, PreparedPylon, QuantityConstraint, QuantityMode, Solution,
} from "../types";

export interface RowQuantitySetting {
  count: number;
  mode: QuantityMode;
}

export function createConfiguration() {
  return {
    selected: new Set<string>(),
    overrides: {} as Record<string, number>,
    quantities: {} as Record<string, RowQuantitySetting>,
    fixed: {} as FixedPylons,
  };
}

type Configuration = ReturnType<typeof createConfiguration>;

export function rowSelected(row: OptionRow, selected: ReadonlySet<string>): boolean {
  return row.optionIds.length > 0 && row.optionIds.every((id) => selected.has(id));
}

export function activeQuantities(
  config: Configuration, rows: ReadonlyMap<string, OptionRow>,
): QuantityConstraint[] {
  const constraints: QuantityConstraint[] = [];
  for (const [id, setting] of Object.entries(config.quantities)) {
    const row = rows.get(id);
    if (setting.count <= 0 || !row || !rowSelected(row, config.selected)) continue;
    constraints.push({
      constraint_id: id, option_ids: [...row.optionIds], count_by: "weapon", ...setting,
    });
  }
  return constraints;
}

export function unitValue(row: OptionRow | undefined, config: Configuration): number | null {
  if (!row) return null;
  const {option} = row;
  const value = config.overrides[option.option_id] ?? option.damage;
  return value == null ? null : Math.round(value / Math.max(option.count, 1));
}

export function withOverride(config: Configuration, row: OptionRow, value: number | null) {
  const overrides = {...config.overrides};
  for (const option of row.options) {
    if (value == null) delete overrides[option.option_id];
    else overrides[option.option_id] = Math.trunc(value) * Math.max(option.count, 1);
  }
  return {...config, overrides};
}

export function validateFixedPylons(pylons: readonly PreparedPylon[], fixed: Readonly<FixedPylons>): string | null {
  const bySlot = new Map(pylons.map((pylon) => [pylon.slot, pylon]));
  const locked = Object.entries(fixed);
  for (const [key, optionId] of locked) {
    const slot = Number(key);
    if (!bySlot.has(slot)) return `P${slot} 不存在。`;
    if (optionId == null) continue;
    const option = bySlot.get(slot)?.options.find((item) => item.option_id === optionId);
    if (!option) return `P${slot} 的固定预设已失效。`;
    for (const requiredId of option.required_option_ids || []) {
      const target = pylons.find((pylon) => pylon.options.some((item) => item.option_id === requiredId));
      if (!target || target.slot === slot) {
        return `P${slot} 的 ${option.displayName} 缺少可用的前置挂点。`;
      }
      if (Object.prototype.hasOwnProperty.call(fixed, target.slot) && fixed[target.slot] !== requiredId) {
        return `P${slot} 的 ${option.displayName} 需要 P${target.slot} 的指定配套挂载。`;
      }
    }
    for (const [otherKey, otherId] of locked) {
      if (otherId == null || otherKey === key) continue;
      const other = bySlot.get(Number(otherKey))?.options.find((item) => item.option_id === otherId);
      if (option.banned_option_ids?.includes(otherId) || other?.banned_option_ids?.includes(optionId)) {
        return `P${slot} 与 P${otherKey} 的固定挂载互斥。`;
      }
    }
  }
  return null;
}

export function initialFromSolution(solution: Solution, pylons: readonly PreparedPylon[]): FixedPylons {
  const next: FixedPylons = {};
  for (const selection of solution.selections || []) {
    if (pylons.some((pylon) => pylon.slot === selection.slot
      && pylon.options.some((option) => option.option_id === selection.option_id))) {
      next[selection.slot] = selection.option_id;
    }
  }
  return next;
}
