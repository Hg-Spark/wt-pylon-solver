<script setup lang="ts">
import {useLoadoutStore} from "../../stores/loadout";
import AircraftPicker from "./AircraftPicker.vue";
import OptionTree from "./OptionTree.vue";

const store = useLoadoutStore();
</script>

<template>
  <aside class="sidebar-panel library-panel" aria-labelledby="library-section-title">
    <div class="panel-heading library-heading">
      <div class="library-title">
        <h2 id="library-section-title">挂载库</h2>
        <p v-if="store.options.length">已启用 {{ store.selectedRowCount }} / {{ store.allRows.length }} 种</p>
      </div>
      <AircraftPicker />
    </div>

    <div v-if="!store.options.length" class="library-empty">
      <strong>{{ store.status === "loading" ? "正在加载挂载数据" : "还没有挂载数据" }}</strong>
      <p>{{ store.status === "loading" ? "正在读取选中的飞机挂载数据。" : "通过名称、型号或 Datamine ID 搜索并选择飞机。" }}</p>
    </div>

    <div v-else-if="!store.groupedRows.length" class="library-empty">
      <strong>没有可用挂载</strong>
      <p>当前飞机没有可用的挂载数据。</p>
    </div>
    <OptionTree v-else :key="store.loadedAircraft ?? ''" />
  </aside>
</template>

<style scoped>
.library-panel { padding: 14px 12px 16px; }
.panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 0 5px 10px; }
.panel-heading h2 { margin: 2px 0 0; font-size: 20px; letter-spacing: -.02em; }
.library-title p { margin: 3px 0 0; color: var(--muted); font-size: 12px; }

.library-heading { align-items: stretch; flex-direction: column; }
.library-title { min-width: 112px; }

@media (max-width: 600px) {
  .library-panel { padding-inline: 7px; }
  .library-heading { flex-wrap: wrap; }
  .panel-heading { padding-right: 4px; padding-left: 4px; }
}
</style>
