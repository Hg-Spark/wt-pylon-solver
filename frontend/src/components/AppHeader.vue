<script setup lang="ts">
import Message from "primevue/message";
import {useLoadoutStore} from "../stores/loadout";

const store = useLoadoutStore();
const revision = import.meta.env.VITE_DATAMINE_REV;
const dataDate = import.meta.env.VITE_DATAMINE_DATE;
</script>

<template>
  <header class="app-header">
    <div class="brandbar">
      <div class="brand-block">
        <div class="brand-mark" aria-hidden="true">WT</div>
        <h1>wt-pylon-solver</h1>
      </div>
      <a v-if="revision && dataDate" class="data-version"
        :href="`https://github.com/gszabi99/War-Thunder-Datamine/commit/${revision}`"
        target="_blank" rel="noopener noreferrer">
        数据 {{ dataDate }} · {{ revision.slice(0, 7) }}
      </a>
    </div>

    <Message v-if="store.errorMessage" class="global-alert" severity="error" :closable="false">
      {{ store.errorMessage }}
    </Message>
  </header>
</template>

<style scoped>
.brandbar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  align-items: center;
  min-height: 62px;
  padding: 10px 24px;
  border-bottom: 1px solid var(--line);
  background: color-mix(in srgb, var(--surface) 90%, transparent);
}
.brand-block { display: flex; align-items: center; gap: 11px; min-width: 0; }
.brand-mark {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: linear-gradient(145deg, var(--primary), var(--p-primary-500));
  color: #fff;
  font-size: 19px;
  font-weight: 800;
  box-shadow: 0 6px 14px color-mix(in srgb, var(--primary) 20%, transparent);
}
.brand-block h1 { margin: 1px 0 0; font-size: 20px; letter-spacing: -.025em; }
.data-version { margin-left: auto; color: var(--muted-strong); font-size: 12px; }

.global-alert { margin: 8px 18px 0; }

@media (max-width: 760px) {
  .brandbar { padding: 9px 12px; }
  .brand-block h1 { font-size: 17px; }
  .global-alert { margin-inline: 10px; }
}
</style>
