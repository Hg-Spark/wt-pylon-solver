<script setup lang="ts">
import {ref} from "vue";
import Button from "primevue/button";
import InputNumber from "primevue/inputnumber";
import {useLoadoutStore} from "../../stores/loadout";
import type {OptionRow} from "../../types";

defineProps<{row: OptionRow}>();
const store = useLoadoutStore();
const expanded = ref(false);
</script>

<template>
  <div class="mount-row" :class="{selected: store.isRowSelected(row)}">
    <span class="mount-label">
      <span class="mount-label-text">{{ row.label }}</span>
      <span v-if="row.hasZeroDisplayDamage"
        class="zero-display-damage-badge"
        title="该挂载有实际伤害，但显示伤害为 0"
      >显示伤害 0</span>
    </span>
    <div class="mount-row-tools">
      <span class="mount-row-damage">伤害 {{ store.rowDamageValue(row.id) ?? "—" }}</span>
      <span v-if="(store.rowQuantityValue(row.id) || 0) > 0" class="mount-row-condition">
        {{ store.isRowSelected(row) ? "新增" : "未启用" }} {{ store.rowQuantityMode(row.id) === "exact" ? "=" : "≥" }}{{ store.rowQuantityValue(row.id) }}
      </span>
      <Button
        size="small"
        text
        severity="secondary"
        class="mount-row-detail-button"
        :label="expanded ? '收起' : '调整'"
        :aria-expanded="expanded"
        :aria-label="`${row.label}：${expanded ? '收起' : '展开'}伤害和新增数量设置`"
        @click.stop="expanded = !expanded"
      />
    </div>
    <div v-if="expanded" class="mount-advanced" @click.stop>
      <label class="mount-editor" title="修改单枚实际伤害，应用到同种武器各挂载预设">
        <span class="mount-advanced-label">单枚实际伤害</span>
        <InputNumber
          class="mount-number"
          :model-value="store.rowDamageValue(row.id)"
          :min="0"
          :max="1000000"
          :use-grouping="false"
          :max-fraction-digits="0"
          placeholder="—"
          @update:model-value="store.setRowDamage(row.id, $event)"
        />
      </label>
      <div class="quantity-field">
        <span class="mount-advanced-label">新增数量（固定挂载不计入）</span>
        <div class="quantity-editor">
          <Button
            title="= 恰好新增 N 枚；≥ 至少新增 N 枚。固定挂载不计入"
            class="quantity-mode-button"
            :label="store.rowQuantityMode(row.id) === 'exact' ? '=' : '≥'"
            severity="secondary"
            outlined
            :aria-label="`${row.label}数量条件，点击切换`"
            @click="store.toggleRowQuantityMode(row.id)"
          />
          <InputNumber
            class="quantity-input"
            :model-value="store.rowQuantityValue(row.id)"
            :min="0"
            :max="64"
            :use-grouping="false"
            :max-fraction-digits="0"
            :aria-label="`${row.label}新增数量`"
            @update:model-value="store.setRowQuantity(row.id, $event)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mount-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 7px;
  align-items: center;
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 4px 4px 4px 0;
  background: var(--surface);
}
.mount-row:hover { background: color-mix(in srgb, var(--primary-soft) 35%, var(--surface)); }
.mount-row.selected {
  box-shadow: inset 3px 0 var(--primary);
  background: color-mix(in srgb, var(--primary-soft) 55%, var(--surface));
}
.mount-label { display: flex; flex-wrap: wrap; align-items: center; min-width: 0; gap: 5px; }
.mount-label-text { overflow-wrap: anywhere; color: var(--text); font-size: 13px; font-weight: 700; line-height: 1.3; }
.zero-display-damage-badge {
  flex: 0 0 auto;
  padding: 1px 5px;
  border: 1px solid var(--p-orange-300);
  border-radius: 999px;
  background: var(--p-orange-50);
  color: var(--p-orange-800);
  font-size: 10px;
  font-weight: 800;
  line-height: 1.45;
  white-space: nowrap;
}
.mount-editor,
.quantity-field { position: relative; min-width: 0; }
.mount-row-tools {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.mount-row-damage {
  font-size: 12px;
  color: var(--muted-strong);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.mount-row-condition { font-size: 11px; font-weight: 700; color: var(--primary-dark); white-space: nowrap; }
.mount-row-detail-button.p-button { padding: 4px 6px; font-size: 12px; }
.mount-advanced {
  grid-column: 1 / -1;
  display: flex;
  gap: 18px;
  flex-wrap: wrap;
  align-items: flex-end;
  padding: 8px 3px 4px 4px;
  border-top: 1px dashed var(--line);
}
.mount-advanced-label { display: block; margin-bottom: 5px; font-size: 11px; color: var(--muted-strong); font-weight: 700; }
.quantity-editor { display: grid; grid-template-columns: 30px 44px; gap: 4px; width: 78px; min-width: 0; }
.quantity-mode-button.p-button {
  width: 30px;
  min-width: 30px;
  height: var(--control-h-sm);
  padding: 0;
  font-size: 14px;
  font-weight: 800;
}
.mount-number, .mount-number :deep(.p-inputnumber-input) { width: 105px; }
.quantity-input, .quantity-input :deep(.p-inputnumber-input) { width: 44px; min-width: 0; }
.mount-advanced :deep(.p-inputnumber-input) { height: var(--control-h-sm); padding: 0 4px; font-size: 12px; }

@media (max-width: 600px) {
  .mount-row { padding: 9px 2px; }
  .mount-row-tools { gap: 3px; }
  .mount-row-damage { font-size: 11px; }
  .mount-row-condition { font-size: 10px; }
  .mount-advanced { gap: 10px; }
}
</style>
