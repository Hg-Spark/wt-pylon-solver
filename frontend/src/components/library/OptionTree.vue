<script setup lang="ts">
import {computed, ref} from "vue";
import Checkbox from "primevue/checkbox";
import Tree from "primevue/tree";
import {useLoadoutStore} from "../../stores/loadout";
import OptionEditor from "./OptionEditor.vue";

const store = useLoadoutStore();
const treeNodes = computed(() => store.groupedRows.map((group) => ({
  key: group.key,
  label: `${group.label} (${group.rows.length})`,
  type: "group",
  children: group.subgroups.map((subgroup) => ({
    key: subgroup.key,
    label: `${subgroup.label} (${subgroup.rows.length})`,
    type: "subgroup",
    children: subgroup.rows.map((row) => ({
      key: row.id, label: row.label, type: "row", data: row, leaf: true,
    })),
  })),
})));
const expandedKeys = ref<Record<string, boolean>>(
  Object.fromEntries(store.groupedRows.flatMap((group) =>
    [group.key, ...group.subgroups.map((subgroup) => subgroup.key)]
      .map((key) => [key, true] as const),
  )),
);

const selectionKeys = computed<Record<string, {checked: boolean; partialChecked: boolean}>>(() => {
  const keys: Record<string, {checked: boolean; partialChecked: boolean}> = {};
  for (const group of store.groupedRows) {
    let groupCount = 0;
    for (const subgroup of group.subgroups) {
      let count = 0;
      for (const row of subgroup.rows) {
        if (store.isRowSelected(row)) {
          keys[row.id] = {checked: true, partialChecked: false};
          count += 1;
        }
      }
      if (count) {
        keys[subgroup.key] = {checked: count === subgroup.rows.length, partialChecked: count !== subgroup.rows.length};
      }
      groupCount += count;
    }
    if (groupCount) {
      keys[group.key] = {checked: groupCount === group.rows.length, partialChecked: groupCount !== group.rows.length};
    }
  }
  return keys;
});

function updateTreeSelection(value: unknown): void {
  const keys = value as Record<string, {checked?: boolean}>;
  store.updateSelection(Object.keys(keys).filter((key) => keys[key]?.checked));
}
</script>

<template>
  <div class="option-groups">
    <div class="mount-list-header">
      <label class="checkbox-with-label">
        <Checkbox
          binary
          :model-value="store.allRowsSelected"
          :indeterminate="store.allRowsPartiallySelected"
          aria-label="选择全部挂载"
          @update:model-value="store.toggleAllRows"
        />
        <span>全部挂载</span>
      </label>
      <span class="desktop-label">单枚伤害 · 高级条件</span>
      <a class="mobile-jump" href="#results-section-title">前往求解 ↓</a>
    </div>

    <Tree
      v-model:expandedKeys="expandedKeys"
      class="option-tree"
      :value="treeNodes"
      :selectionKeys="selectionKeys"
      selectionMode="checkbox"
      @update:selectionKeys="updateTreeSelection"
    >
      <template #group="{node}">
        <strong class="option-tree-group">{{ node.label }}</strong>
      </template>
      <template #subgroup="{node}">
        <span class="option-tree-subgroup">{{ node.label }}</span>
      </template>
      <template #row="{node}">
        <OptionEditor :row="node.data" />
      </template>
    </Tree>
  </div>
</template>

<style scoped>
.checkbox-with-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  user-select: none;
}
.checkbox-with-label > span { min-width: 0; }
.option-groups {
  overflow: visible;
  margin-top: 10px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface-soft);
}
.mount-list-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 7px;
  align-items: center;
  position: sticky;
  top: 0;
  z-index: 2;
  min-height: 40px;
  padding: 0 9px;
  border-bottom: 1px solid var(--line);
  background: var(--p-surface-100);
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
}
.mount-list-header > span { text-align: center; }
.mount-list-header .checkbox-with-label { color: var(--muted-strong); font-size: 12px; }
.option-tree.p-tree { padding: 0; border: 0; border-radius: 0; background: var(--surface); }
.option-tree-group { color: var(--text); font-size: 15px; font-weight: 800; }
.option-tree-subgroup { color: var(--text); font-size: 13px; font-weight: 750; }
</style>
