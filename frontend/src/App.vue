<script setup lang="ts">
import AppHeader from "./components/AppHeader.vue";
import OptionLibrary from "./components/library/OptionLibrary.vue";
import ResultsPanel from "./components/results/ResultsPanel.vue";
</script>

<template>
  <div class="app-shell">
    <AppHeader />

    <main class="workspace-layout">
      <div class="workspace-grid">
        <OptionLibrary />
        <ResultsPanel />
      </div>
    </main>
  </div>
</template>
