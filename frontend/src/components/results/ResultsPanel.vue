<script setup lang="ts">
import {computed, ref, watch} from "vue";
import {useLoadoutStore} from "../../stores/loadout";
import {resultRow, type ResultRow} from "./rows";
import LoadoutPreview from "../preview/LoadoutPreview.vue";
import ResultsTable from "./ResultsTable.vue";
import SolverControls from "./SolverControls.vue";

const store = useLoadoutStore();
const selectedRowId = ref<string | null>(null);
const previewMode = ref<"initial" | "result">("initial");
const resultRows = computed(() => (store.lastResult?.solutions ?? []).map(resultRow));
const activeRow = computed(() => (
  resultRows.value.find((row) => row.id === selectedRowId.value) || resultRows.value[0] || null
));

watch(() => store.lastResult, (result) => {
  selectedRowId.value = null;
  previewMode.value = result?.solutions.length ? "result" : "initial";
});

function selectResult(row: ResultRow): void {
  selectedRowId.value = row.id;
  previewMode.value = "result";
}
</script>

<template>
  <section class="results-page" aria-labelledby="results-section-title">
    <SolverControls />
    <LoadoutPreview v-if="store.pylons.length" v-model="previewMode" :active-row="activeRow" />
    <ResultsTable
      v-if="resultRows.length"
      :rows="resultRows"
      :active-id="previewMode === 'result' ? activeRow?.id : undefined"
      @select="selectResult"
    />
    <div v-else-if="store.lastResult" class="empty-state results-empty">
      <strong>没有找到可行方案</strong>
      <p>调整目标伤害、候选武器或挂点矩阵中的固定配置后重新求解。</p>
    </div>

    <div v-else-if="store.status === 'solving'" class="empty-state results-empty" role="status">
      <strong>正在求解…</strong>
    </div>
  </section>
</template>
