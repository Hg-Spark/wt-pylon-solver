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
