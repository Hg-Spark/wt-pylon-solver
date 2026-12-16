<script setup lang="ts">
import Button from "primevue/button";
import InputNumber from "primevue/inputnumber";
import Select from "primevue/select";
import {DEFAULTS} from "../../domain/defaults";
import {useLoadoutStore} from "../../stores/loadout";
import type {SortBy} from "../../types";

const store = useLoadoutStore();
const sortOptions: Array<{label: string; value: SortBy}> = [
  {label: "高收益", value: "high_yield"},
  {label: "少挂点", value: "weapons"},
  {label: "低总重", value: "weight"},
];

function setTargetDamage(value: number | null): void {
  if (value != null) store.targetDamage = value;
}

function setMaxOverkill(value: number | null): void {
  if (value != null) store.maxOverkill = value;
}

function setTop(value: number | null): void {
  if (value != null) store.top = value;
}
</script>

<template>
  <div class="results-toolbar">
    <div class="results-title-block">
      <div class="results-title-line">
        <h2 id="results-section-title">方案结果</h2>
        <span v-if="store.lastResult" class="results-meta">
          {{ store.lastResult.solutions.length }} 个
        </span>
        <a class="mobile-jump" href="#library-section-title">返回挂载库 ↑</a>
      </div>
    </div>

    <div class="result-controls" aria-label="求解控制">
      <label class="result-control" for="targetDamage">
        <span>目标伤害</span>
        <InputNumber
          input-id="targetDamage"
          :model-value="store.targetDamage"
          :min="1"
          :use-grouping="false"
          :max-fraction-digits="0"
          @update:model-value="setTargetDamage"
        />
      </label>

      <label class="result-control" for="sortBy">
        <span>求解偏好</span>
        <Select
          input-id="sortBy"
          append-to="self"
          v-model="store.sortBy"
          :options="sortOptions"
          option-label="label"
          option-value="value"
        />
      </label>

      <Button
        class="button-solve"
        label="求解方案"
        :loading="store.status === 'solving'"
        :disabled="!store.canSolve"
        @click="store.solve"
      />
    </div>
    <details class="advanced-settings">
      <summary>高级条件<span v-if="store.top !== DEFAULTS.top || store.maxOverkill !== DEFAULTS.maxOverkill"> · 已修改</span></summary>
      <div class="advanced-controls">
        <label class="result-control" for="top">
          <span>最多返回方案数</span>
          <InputNumber
            input-id="top"
            :model-value="store.top"
            :min="1"
            :max="50"
            :use-grouping="false"
            :max-fraction-digits="0"
            @update:model-value="setTop"
          />
        </label>
        <label class="result-control" for="maxOverkill">
          <span>最大超伤</span>
          <InputNumber
            input-id="maxOverkill"
            :model-value="store.maxOverkill"
            :min="0"
            :use-grouping="false"
            :max-fraction-digits="0"
            @update:model-value="setMaxOverkill"
          />
        </label>
      </div>
    </details>
  </div>
</template>

<style scoped>
.advanced-settings summary { width: fit-content; color: var(--muted-strong); cursor: pointer; font-size: 13px; }
.advanced-settings summary span { color: var(--primary-dark); }
.advanced-controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding-top: 8px; }
.results-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: end;
  gap: 10px;
  min-width: 0;
  padding: 0 5px 10px;
}
.results-title-block { min-width: 0; }
.results-title-line { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 9px; row-gap: 0; }
.results-title-line h2 { margin: 2px 0 0; font-size: 20px; letter-spacing: -.02em; }
.result-controls {
  display: grid;
  grid-template-columns: minmax(110px, 1fr) minmax(120px, 1fr) 104px;
  width: 100%;
  align-items: end;
  justify-content: end;
  gap: 6px;
  min-width: 0;
}
.result-control {
  display: grid;
  gap: 4px;
  min-width: 0;
  color: var(--muted-strong);
  font-size: 12px;
  font-weight: 700;
}
.result-control > span { white-space: nowrap; }
.result-controls .button-solve { width: 96px; min-width: 0; height: var(--control-h); margin: 0; }

@media (max-width: 760px) {
  .results-toolbar { gap: 8px; }
}

@media (max-width: 600px) {
  .result-controls { grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }
  .result-controls .button-solve { grid-column: 1 / -1; width: 100%; }
}
</style>
