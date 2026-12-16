<script setup lang="ts">
import {computed} from "vue";
import Button from "primevue/button";
import Popover from "primevue/popover";
import {useLoadoutStore} from "../../stores/loadout";
import {formatNumber, formatReward} from "../../utils/format";
import type {PreparedOption, Selection} from "../../types";
import type {ResultRow} from "../results/rows";
import AtlasIcon from "./AtlasIcon.vue";
import MountPicker from "./MountPicker.vue";

interface MountStation {
  slot: number;
  selection: Selection | null;
  option: PreparedOption | null;
  state: "free" | "empty" | "fixed" | "result";
}

const store = useLoadoutStore();
const previewMode = defineModel<"initial" | "result">({required: true});
const props = defineProps<{activeRow: ResultRow | null}>();
const stationMenus = new Map<number, {toggle: (event: Event) => void; hide: () => void}>();
const mountStations = computed<MountStation[]>(() => {
  const selections = previewMode.value === "result" ? props.activeRow?.solution.selections || [] : [];
  const selected = new Map(selections.map((item) => [item.slot, item] as const));
  return store.pylons.map((pylon) => {
    const selection = selected.get(pylon.slot) || null;
    const fixed = store.fixedPylons[pylon.slot];
    const locked = Object.prototype.hasOwnProperty.call(store.fixedPylons, pylon.slot);
    const state: MountStation["state"] = previewMode.value === "result"
      ? (selection ? "result" : "empty")
      : !locked ? "free" : fixed == null ? "empty" : "fixed";
    const optionId = previewMode.value === "result" ? selection?.option_id : fixed;
    return {
      slot: pylon.slot,
      selection,
      option: optionId ? store.optionById.get(optionId) || null : null,
      state,
    };
  }).sort((a, b) => a.slot - b.slot);
});
const metrics = computed(() => previewMode.value === "initial" || !props.activeRow
  ? store.initialSummary : props.activeRow.solution);

function registerMountMenu(slot: number, instance: unknown): void {
  if (instance && typeof instance === "object" && "toggle" in instance && "hide" in instance) {
    stationMenus.set(slot, instance as {toggle: (event: Event) => void; hide: () => void});
  } else {
    stationMenus.delete(slot);
  }
}

function openMountMenu(slot: number, event: Event): void {
  for (const [other, menu] of stationMenus) {
    if (other !== slot) menu.hide();
  }
  stationMenus.get(slot)?.toggle(event);
}

function clearFixedPylon(slot: number): void {
  store.setFixedPylon(slot, undefined);
  stationMenus.get(slot)?.hide();
}

function mountName(station: MountStation): string {
  return station.option?.displayName || station.selection?.weapon_display_name || "未知挂载";
}
</script>

<template>
  <section class="mount-preview" aria-label="挂载布局编辑与预览">
    <div class="mount-preview-heading">
      <div>
        <strong>{{ previewMode === "initial" ? "初始挂载" : `方案 #${activeRow?.rank || 1} · 完整挂载` }}</strong>
      </div>
      <div class="mount-preview-actions">
        <Button label="初始配置" :outlined="previewMode !== 'initial'" size="small" severity="secondary" @click="previewMode = 'initial'" />
        <Button label="方案预览" :outlined="previewMode !== 'result'" size="small" severity="secondary" :disabled="!activeRow" @click="previewMode = 'result'" />
      </div>
    </div>
    <div v-if="store.fixedConflict && previewMode === 'initial'" class="mount-preview-warning" role="alert">
      {{ store.fixedConflict }}
    </div>
    <div class="mount-preview-scroll" tabindex="0" role="region" aria-label="挂点列表，可横向滚动">
      <div class="mount-preview-grid">
        <div v-for="station in mountStations" :key="station.slot" class="mount-preview-station-frame">
          <span class="mount-preview-number">P{{ station.slot }}</span>
          <div class="mount-preview-tile">
            <button
              type="button"
              class="mount-preview-station"
              :class="[`mount-preview-station-${station.state}`, {'mount-preview-station-support': station.option?.support}]"
              :disabled="previewMode === 'result'"
              :aria-label="`P${station.slot}：${station.option ? mountName(station) : station.state === 'free' ? '自由' : '空挂载'}`"
              @click="openMountMenu(station.slot, $event)"
            >
              <span class="mount-preview-icon">
                <AtlasIcon :option="station.option" :size="46">
                  <span class="mount-preview-icon-fallback">{{ station.state === "free" ? "+" : station.option ? "◇" : "—" }}</span>
                </AtlasIcon>
              </span>
              <span v-if="station.option && (station.selection?.count ?? station.option.count) > 1" class="mount-preview-count">×{{ station.selection?.count ?? station.option.count }}</span>
            </button>
            <button
              v-if="previewMode === 'initial' && station.state !== 'free'"
              type="button"
              class="mount-preview-clear"
              :aria-label="`清除 P${station.slot} 固定挂载，恢复自由`"
              title="恢复自由"
              @click.stop="clearFixedPylon(station.slot)"
            >×</button>
          </div>
          <span class="mount-preview-weapon" :title="station.option?.option_id || undefined">
            {{ station.option ? mountName(station) : station.state === "free" ? "自由" : "空" }}
          </span>
          <Popover v-if="previewMode === 'initial'" :ref="(instance) => registerMountMenu(station.slot, instance)" append-to="body" class="mount-picker-popover">
            <MountPicker :slot-number="station.slot" @selected="stationMenus.get(station.slot)?.hide()" />
          </Popover>
        </div>
      </div>
    </div>
    <div class="mount-preview-metrics" aria-label="当前挂载指标">
      <div><span>实际伤害</span><strong>{{ formatNumber(metrics.damage) }}</strong></div>
      <div><span>显示伤害</span><strong>{{ formatNumber(metrics.counted_base_damage) }}</strong></div>
      <div><span>重量</span><strong>{{ metrics.total_weight_kg == null ? '未知' : `${formatNumber(metrics.total_weight_kg, 1)} kg` }}</strong></div>
      <div><span>战区收益</span><strong>{{ formatReward(metrics.reward ?? null) }}</strong></div>
    </div>
    <div v-if="previewMode === 'result' && activeRow" class="mount-preview-footer">
      <span class="results-meta">{{ activeRow.slot_count }} 个挂点 · {{ activeRow.weapon_type_count }} 种武器</span>
      <Button size="small" label="以此方案作为初始挂载" severity="secondary" text @click="store.useSolutionAsInitial(activeRow.solution)" />
    </div>
  </section>
</template>

<style scoped>
/* Compact WT-style pylon strip: adjoining rectangular cells, labels outside. */
.mount-preview { border: 1px solid var(--line); border-radius: 10px; padding: 11px; background: var(--surface-soft); }
.mount-preview-heading {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.mount-preview-heading strong { color: var(--text); font-size: 14px; }
.mount-preview-actions { display: flex; align-items: center; gap: 6px; }
.mount-preview-actions .p-button { font-size: 11px; }
.mount-preview-scroll { overflow-x: auto; padding-bottom: 5px; }
.mount-preview-grid { display: flex; gap: 0; width: max-content; max-width: none; }
.mount-preview-station-frame { flex: 0 0 74px; width: 74px; min-width: 0; text-align: center; }
.mount-preview-number { display: block; margin-bottom: 5px; font-size: 11px; font-weight: 800; color: var(--muted-strong); }
.mount-preview-tile { position: relative; border: 1px solid var(--line-strong); border-left: 0; }
.mount-preview-station-frame:first-child .mount-preview-tile { border-left: 1px solid var(--line-strong); }
.mount-preview-station {
  display: grid; place-items: center; position: relative;
  width: 100%; height: 68px; padding: 4px; border: 0; border-radius: 0;
  background: var(--surface); color: var(--text); cursor: pointer;
}
.mount-preview-station:not(:disabled):hover { background: var(--primary-soft); }
.mount-preview-station:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.mount-preview-station:disabled { cursor: default; opacity: 1; }
.mount-preview-station-fixed { background: color-mix(in srgb, var(--primary-soft) 28%, var(--surface)); }
.mount-preview-station-empty { background: var(--surface-soft); color: var(--muted); }
.mount-preview-station-support { box-shadow: inset 0 0 0 1px var(--p-primary-300); }
.mount-preview-icon { display: grid; place-items: center; width: 46px; height: 46px; }
.mount-preview-icon-fallback { font-size: 24px; color: var(--muted); }
.mount-preview-count {
  position: absolute;
  bottom: 2px;
  right: 3px;
  color: var(--text);
  font-size: 10px;
  font-weight: 700;
  background: color-mix(in srgb, var(--surface) 82%, transparent);
  padding: 0 2px;
}
.mount-preview-clear {
  position: absolute; top: 2px; right: 2px; display: grid; place-items: center;
  width: 18px; height: 18px; padding: 0; border: 0; border-radius: 2px;
  color: var(--muted-strong); background: color-mix(in srgb, var(--surface) 85%, transparent);
  font-size: 16px; line-height: 1; cursor: pointer;
}
.mount-preview-clear:hover { color: var(--warning); background: var(--surface); }
.mount-preview-clear:focus-visible { outline: 2px solid var(--primary); outline-offset: 1px; }
.mount-preview-weapon {
  display: block;
  margin-top: 5px;
  width: 100%;
  color: var(--muted-strong);
  font-size: 10px;
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mount-preview-warning {
  padding: 7px 9px;
  border: 1px solid var(--p-orange-300);
  border-radius: 6px;
  margin-bottom: 8px;
  color: var(--warning);
  font-size: 12px;
}
.mount-preview-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin-top: 9px; }
.mount-preview-metrics > div {
  display: grid;
  gap: 1px;
  padding: 7px 9px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--surface);
  min-width: 0;
}
.mount-preview-metrics span { font-size: 11px; color: var(--muted); }
.mount-preview-metrics strong { font-size: 14px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.mount-preview-footer {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

@media (max-width: 600px) {
  .mount-preview { padding: 8px; }
  .mount-preview-clear { width: 32px; height: 32px; }
  .mount-preview-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
