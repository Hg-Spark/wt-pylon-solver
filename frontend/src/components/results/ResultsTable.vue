<script setup lang="ts">
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import {formatNumber, formatReward} from "../../utils/format";
import type {ResultRow} from "./rows";

const props = defineProps<{rows: ResultRow[]; activeId?: string}>();
const emit = defineEmits<{select: [row: ResultRow]}>();

function rowClass(row: ResultRow): string {
  return [
    row.rank === 1 ? "recommended-row" : "",
    row.id === props.activeId ? "selected-result-row" : "",
  ].filter(Boolean).join(" ");
}
</script>

<template>
  <div class="table-panel">
    <DataTable
      :value="rows"
      data-key="id"
      sort-field="rank"
      :sort-order="1"
      :row-class="rowClass"
      @row-click="emit('select', $event.data)"
      class="results-datatable"
      table-style="width: 100%"
    >
      <Column field="rank" header="排名" sortable header-class="numeric-column" body-class="numeric-column rank-column">
        <template #body="{data}">
          <span class="table-rank">{{ data.rank }}</span>
        </template>
      </Column>

      <Column field="damage" header="实际伤害" sortable header-class="numeric-column" body-class="numeric-column">
        <template #body="{data}">{{ formatNumber(data.damage) }}</template>
      </Column>
      <Column field="reward" header="战区收益" sortable header-class="numeric-column" body-class="numeric-column">
        <template #body="{data}">{{ formatReward(data.reward) }}</template>
      </Column>
      <Column field="total_weight_kg" header="总重 (kg)" sortable header-class="numeric-column weight-column" body-class="numeric-column weight-column">
        <template #body="{data}">{{ data.total_weight_kg == null ? '未知' : formatNumber(data.total_weight_kg, 1) }}</template>
      </Column>
      <Column field="loadout_description" header="总挂载" header-class="result-composition-column" body-class="result-composition-column">
        <template #body="{data}">
          <span class="result-composition" :title="data.loadout_description">{{ data.loadout_description }}</span>
        </template>
      </Column>
    </DataTable>
  </div>
</template>

<style scoped>
.table-panel {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}
.results-datatable { font-variant-numeric: tabular-nums; }
.result-composition {
  display: block;
  max-width: 380px;
  overflow-wrap: anywhere;
  color: var(--muted-strong);
  font-size: 12px;
}
.table-rank { color: var(--primary-dark); font-size: 15px; font-weight: 800; }

@media (max-width: 600px) {
  .table-panel { border-radius: 8px; }
}
</style>
