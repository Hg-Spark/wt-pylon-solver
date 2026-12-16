<script setup lang="ts">
import {computed, ref} from "vue";
import InputText from "primevue/inputtext";
import {useLoadoutStore} from "../../stores/loadout";
import type {PreparedOption} from "../../types";
import AtlasIcon from "./AtlasIcon.vue";

const props = defineProps<{slotNumber: number}>();
const emit = defineEmits<{selected: []}>();
const store = useLoadoutStore();
const mountSearch = ref("");
const mountCategory = ref("all");
const options = computed(() => store.pylons.find((item) => item.slot === props.slotNumber)?.options ?? []);
const query = computed(() => mountSearch.value.trim().toLowerCase());
const showEmptyMount = computed(() => !query.value || "空挂载".includes(query.value) || "empty".includes(query.value));

function selectMount(optionId: string | null): void {
  if (store.fixedPylonChoiceConflict(props.slotNumber, optionId)) return;
  store.setFixedPylon(props.slotNumber, optionId);
  emit("selected");
}

function mountRelationText(option: PreparedOption): string {
  const describe = (ids: string[] | undefined): string =>
    (ids || []).map((id) => {
      const slot = store.pylons.find((pylon) => pylon.options.some((item) => item.option_id === id));
      const name = store.optionById.get(id)?.displayName || id;
      return slot ? `P${slot.slot} ${name}` : name;
    }).join("、");
  const relations: string[] = [];
  if (option.required_option_ids?.length) relations.push(`前置：${describe(option.required_option_ids)}`);
  if (option.banned_option_ids?.length) relations.push(`互斥：${describe(option.banned_option_ids)}`);
  return relations.join(" · ");
}

interface MountWeaponGroup {
  key: string;
  label: string;
  iconOption: PreparedOption;
  variants: PreparedOption[];
}
interface MountCategoryGroup {
  key: string;
  label: string;
  groups: MountWeaponGroup[];
}

const categories = computed(() => {
  const categories = new Map<string, string>();
  for (const option of options.value) {
    categories.set(option.category, option.categoryLabel);
  }
  return [
    {value: "all", label: "全部"},
    ...[...categories].sort((a, b) => a[1].localeCompare(b[1], "zh-CN"))
      .map(([value, label]) => ({value, label})),
  ];
});

function mountOptionGroups(): MountWeaponGroup[] {
  const groups = new Map<string, MountWeaponGroup>();
  for (const option of options.value) {
    if (mountCategory.value !== "all" && option.category !== mountCategory.value) continue;
    if (query.value && ![option.displayName, option.weapon_id, option.option_id, option.categoryLabel]
      .some((value) => value?.toLowerCase().includes(query.value))) continue;
    const key = `${option.category}:${option.weapon_id || option.displayName || option.option_id}:${Boolean(option.support)}`;
    const group = groups.get(key);
    if (group) group.variants.push(option);
    else groups.set(key, {
      key, label: option.displayName, iconOption: option, variants: [option],
    });
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      variants: group.variants.sort((a, b) => a.count - b.count || a.option_id.localeCompare(b.option_id)),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "zh-CN") || a.key.localeCompare(b.key));
}

const categoryGroups = computed(() => {
  const groups = mountOptionGroups();
  const categories = new Map<string, MountCategoryGroup>();
  for (const group of groups) {
    const category = group.iconOption.category;
    if (!categories.has(category)) {
      categories.set(category, {key: category, label: group.iconOption.categoryLabel, groups: []});
    }
    categories.get(category)!.groups.push(group);
  }
  const priority = ["bomb", "rocket", "missile", "other"];
  return [...categories.values()].sort((a, b) =>
    (priority.indexOf(a.key) === -1 ? priority.length : priority.indexOf(a.key))
    - (priority.indexOf(b.key) === -1 ? priority.length : priority.indexOf(b.key))
    || a.label.localeCompare(b.label, "zh-CN"));
});

function singleMountLabel(group: MountWeaponGroup): string {
  const count = group.variants[0].count;
  return count === 1 ? group.label : `${group.label} ×${count}`;
}
</script>

<template>
  <div class="mount-picker">
    <strong>P{{ slotNumber }} · 挂载</strong>
    <div class="mount-picker-filters">
      <select v-model="mountCategory" aria-label="挂载分类" class="mount-picker-category">
        <option v-for="category in categories" :key="category.value" :value="category.value">{{ category.label }}</option>
      </select>
      <InputText v-model="mountSearch" class="mount-picker-search" size="small" placeholder="搜索武器…" aria-label="搜索挂点武器" />
    </div>
    <div class="mount-picker-options">
      <button
        v-if="showEmptyMount"
        type="button"
        class="mount-picker-single"
        :class="{chosen: store.fixedPylons[slotNumber] === null}"
        :disabled="Boolean(store.fixedPylonChoiceConflict(slotNumber, null))"
        :title="store.fixedPylonChoiceConflict(slotNumber, null) || undefined"
        @click="selectMount(null)"
      >
        <span class="mount-picker-icon-fallback">—</span>
        <span class="mount-picker-weapon-name">空挂载</span>
      </button>
      <section v-for="category in categoryGroups" :key="category.key" class="mount-picker-category-section">
        <h4 class="mount-picker-section-label">{{ category.label }}</h4>
        <template v-for="group in category.groups" :key="group.key">
          <button
            v-if="group.variants.length === 1"
            type="button"
            class="mount-picker-single"
            :class="{chosen: store.fixedPylons[slotNumber] === group.variants[0].option_id}"
            :disabled="Boolean(store.fixedPylonChoiceConflict(slotNumber, group.variants[0].option_id))"
            :title="store.fixedPylonChoiceConflict(slotNumber, group.variants[0].option_id) || mountRelationText(group.variants[0]) || group.variants[0].option_id"
            @click="selectMount(group.variants[0].option_id)"
          >
            <AtlasIcon :option="group.iconOption" :size="32">
              <span class="mount-picker-icon-fallback">◇</span>
            </AtlasIcon>
            <span class="mount-picker-weapon-name">
              {{ singleMountLabel(group) }}
              <small v-if="mountRelationText(group.variants[0])" class="mount-picker-relations">{{ mountRelationText(group.variants[0]) }}</small>
            </span>
          </button>
          <div v-else class="mount-picker-weapon-row">
            <AtlasIcon :option="group.iconOption" :size="32">
              <span class="mount-picker-icon-fallback">◇</span>
            </AtlasIcon>
            <span class="mount-picker-weapon-name" :title="group.label">
              {{ group.label }}
              <small v-if="mountRelationText(group.iconOption)" class="mount-picker-relations">{{ mountRelationText(group.iconOption) }}</small>
            </span>
            <div class="mount-picker-variants" role="group" :aria-label="`${group.label} 数量`">
              <button
                v-for="variant in group.variants"
                :key="variant.option_id"
                type="button"
                class="mount-picker-variant"
                :class="{chosen: store.fixedPylons[slotNumber] === variant.option_id}"
                :disabled="Boolean(store.fixedPylonChoiceConflict(slotNumber, variant.option_id))"
                :title="store.fixedPylonChoiceConflict(slotNumber, variant.option_id) || mountRelationText(variant) || variant.option_id"
                :aria-label="`${group.label} ×${variant.count}`"
                @click="selectMount(variant.option_id)"
              >×{{ variant.count }}</button>
            </div>
          </div>
        </template>
      </section>
      <span v-if="!showEmptyMount && !categoryGroups.length" class="mount-picker-no-matches">没有匹配的挂载</span>
    </div>
  </div>
</template>

<style scoped>
.mount-picker { display: flex; flex-direction: column; gap: 8px; width: 100%; }
.mount-picker > strong { font-size: 13px; }
.mount-picker-filters { display: grid; grid-template-columns: 118px minmax(0, 1fr); gap: 6px; min-width: 0; }
.mount-picker-category {
  min-width: 0;
  width: 100%;
  border: 1px solid var(--line-strong);
  border-radius: 5px;
  background: var(--surface);
  color: var(--text);
  padding: 4px;
  font-size: 12px;
}
.mount-picker-search { width: 100%; min-width: 0; }
.mount-picker-options { max-height: min(420px, 60vh); overflow-y: auto; display: grid; align-content: start; gap: 2px; }
.mount-picker-category-section { display: grid; gap: 2px; min-width: 0; }
.mount-picker-section-label {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 4px 0 0;
  padding: 7px 6px 5px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--muted-strong);
  font-size: 11px;
  font-weight: 700;
}
.mount-picker-single, .mount-picker-weapon-row {
  width: 100%;
  min-width: 0;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--text);
  font-size: 12px;
}
.mount-picker-single {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-height: 46px;
  padding: 5px 7px;
  text-align: left;
  cursor: pointer;
}
.mount-picker-weapon-row {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  padding: 5px 6px;
}
.mount-picker-single:hover, .mount-picker-weapon-row:hover { background: var(--surface-soft); }

.mount-picker-weapon-name { min-width: 0; overflow-wrap: anywhere; }
.mount-picker-variants { display: grid; grid-template-columns: repeat(3, 44px); gap: 4px; justify-content: end; }
.mount-picker-variant {
  min-width: 44px;
  min-height: 44px;
  padding: 2px 4px;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.mount-picker-variant:hover:not(:disabled) { border-color: var(--p-primary-400); background: var(--primary-soft); }
.mount-picker-single:disabled, .mount-picker-variant:disabled { opacity: .48; cursor: not-allowed; }
.mount-picker-relations {
  display: block;
  margin-top: 3px;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.35;
  font-weight: 400;
}
.mount-picker-single.chosen, .mount-picker-variant.chosen { border-color: var(--p-primary-400); background: var(--primary-soft); }
.mount-picker-single:focus-visible, .mount-picker-variant:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.mount-picker-icon-fallback { display: grid; place-items: center; width: 32px; height: 32px; color: var(--muted); }
.mount-picker-no-matches { text-align: center; font-size: 12px; color: var(--muted); padding: 8px; }

@media (max-width: 480px) {
  .mount-picker-variants { grid-template-columns: repeat(2, 44px); }
  .mount-picker-filters { grid-template-columns: 100px minmax(0, 1fr); }
}
</style>
