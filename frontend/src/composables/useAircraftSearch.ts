import {onMounted, ref, watch} from "vue";
import {fetchAircraftIndex} from "../services/api";
import {resolveAircraftId, searchAircraft} from "../domain/aircraft";
import {useLoadoutStore} from "../stores/loadout";
import type {AircraftIndexItem} from "../types";

export function useAircraftSearch() {
  const store = useLoadoutStore();
  const aircraftIndex = ref<AircraftIndexItem[]>([]);
  const aircraftSuggestions = ref<AircraftIndexItem[]>([]);
  const aircraftInput = ref<AircraftIndexItem | string | null>(store.loadedAircraft ?? store.recentIds[0] ?? "");
  const aircraftSearchError = ref("");
  const selectedNation = ref("");

  function refreshLabel(id: string): void {
    aircraftInput.value = aircraftIndex.value.find((item) => item.id === id) ?? id;
  }

  onMounted(async () => {
    const recent = store.recentIds[0];
    if (!store.loadedAircraft && recent) void loadAircraft(recent);
    try {
      aircraftIndex.value = await fetchAircraftIndex();
      if (store.loadedAircraft && aircraftInput.value === store.loadedAircraft) refreshLabel(store.loadedAircraft);
    } catch (error) {
      aircraftSearchError.value = error instanceof Error ? error.message : "无法加载飞机目录。";
    }
  });

  function completeAircraft({query}: {query: string}): void {
    if (aircraftIndex.value.length) aircraftSearchError.value = "";
    aircraftSuggestions.value = searchAircraft(aircraftIndex.value, query, store.recentIds, 20, selectedNation.value);
  }

  watch(selectedNation, () => {
    completeAircraft({query: typeof aircraftInput.value === "string" ? aircraftInput.value : ""});
  });

  async function loadAircraft(id: string): Promise<void> {
    aircraftSearchError.value = "";
    await store.selectAircraft(id);
    if (store.loadedAircraft === id) refreshLabel(id);
  }

  function selectAircraft(event: {value: AircraftIndexItem}): void {
    void loadAircraft(event.value.id);
  }

  function loadTypedAircraft(event: KeyboardEvent): void {
    // PrimeVue handles a highlighted suggestion before this event bubbles.
    if (!(event.target instanceof HTMLInputElement) || event.isComposing || store.isBusy
        || typeof aircraftInput.value !== "string") return;
    const id = resolveAircraftId(aircraftIndex.value, aircraftInput.value, selectedNation.value);
    if (id) void loadAircraft(id);
    else aircraftSearchError.value = "请从当前系别的搜索结果中选择飞机，或切换到全部后输入完整 ID。";
  }

  return {
    selectedNation, aircraftInput, aircraftSuggestions, aircraftSearchError,
    completeAircraft, selectAircraft, loadTypedAircraft,
  };
}
