<script setup lang="ts">
import AutoComplete from "primevue/autocomplete";
import {AIRCRAFT_NATIONS, aircraftLabel, aircraftNationLabel, cleanAircraftName} from "../../domain/aircraft";
import {useAircraftSearch} from "../../composables/useAircraftSearch";
import {useLoadoutStore} from "../../stores/loadout";

const store = useLoadoutStore();
const {
  selectedNation, aircraftInput, aircraftSuggestions, aircraftSearchError,
  completeAircraft, selectAircraft, loadTypedAircraft,
} = useAircraftSearch();
</script>

<template>
  <div class="library-aircraft-picker">
    <div class="library-aircraft-field">
      <span class="aircraft-control">
        <select v-model="selectedNation" class="aircraft-nation-select" aria-label="飞机系别">
          <option value="">全部</option>
          <option v-for="nation in AIRCRAFT_NATIONS" :key="nation.value" :value="nation.value">{{ nation.label }}</option>
        </select>
        <AutoComplete
          input-id="aircraftId"
          v-model="aircraftInput"
          class="aircraft-autocomplete"
          :suggestions="aircraftSuggestions"
          :option-label="aircraftLabel"
          :min-length="0"
          :delay="0"
          complete-on-focus
          dropdown
          dropdown-mode="blank"
          append-to="body"
          scroll-height="280px"
          placeholder="搜索名称，或输入 ID 后回车"
          aria-label="搜索飞机名称或 Datamine ID"
          :disabled="store.isBusy"
          @keydown.enter="loadTypedAircraft"
          @complete="completeAircraft"
          @item-select="selectAircraft"
        >
          <template #option="{option}">
            <div class="aircraft-option">
              <span class="aircraft-option-name">{{ aircraftLabel(option) }}</span>
              <small>{{ option.en && cleanAircraftName(option.en) !== aircraftLabel(option) ? cleanAircraftName(option.en) + " · " : "" }}{{ option.id }}</small>
              <span class="aircraft-nation-mark">{{ aircraftNationLabel(option.nation) }}</span>
              <span v-if="store.recentIds.includes(option.id)" class="aircraft-recent-mark">最近</span>
            </div>
          </template>
        </AutoComplete>
      </span>
    </div>
    <p v-if="aircraftSearchError" class="aircraft-search-error" role="alert">{{ aircraftSearchError }}</p>
    <p v-if="store.loadedAircraft && typeof aircraftInput === 'string' && aircraftInput !== store.loadedAircraft">
      当前配置仍属于 {{ store.loadedAircraft }}
    </p>
  </div>
</template>

<style scoped>
.library-aircraft-field {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: 7px;
  min-width: 0;
  margin: 0;
  color: var(--muted-strong);
  font-size: 12px;
  font-weight: 700;
}
.aircraft-control { display: flex; gap: 6px; min-width: 0; }

.library-aircraft-picker { flex: none; width: 100%; min-width: 0; display: grid; align-content: start; gap: 5px; }
.library-aircraft-picker .library-aircraft-field { width: 100%; min-width: 0; }
.aircraft-control .aircraft-nation-select {
  flex: 0 0 92px;
  width: 92px;
  min-width: 0;
  height: var(--control-h);
  padding: 0 5px;
  border: 1px solid var(--line-strong);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
}
.aircraft-control .aircraft-nation-select:focus-visible { outline: 2px solid var(--primary); outline-offset: 1px; }
.aircraft-control .aircraft-autocomplete { position: relative; flex: 1 1 auto; min-width: 0; width: 100%; }
.aircraft-option { display: flex; flex-wrap: wrap; gap: 2px 8px; align-items: baseline; min-width: 0; }
.aircraft-option-name { font-size: 13px; font-weight: 700; }
.aircraft-option small { color: var(--muted); font-size: 11px; overflow-wrap: anywhere; }
.aircraft-nation-mark { margin-left: auto; color: var(--muted-strong); font-size: 10px; white-space: nowrap; }
.aircraft-recent-mark { margin-left: auto; color: var(--primary-dark); font-size: 10px; }

.aircraft-search-error { color: var(--warning); }

@media (max-width: 480px) {
  .aircraft-control { display: grid; grid-template-columns: 80px minmax(0, 1fr); }
  .aircraft-control .aircraft-nation-select { width: 80px; flex-basis: 80px; }
}
.library-aircraft-picker p { margin: 3px 0 0; font-size: 12px; }
</style>
