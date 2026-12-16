<script setup lang="ts">
import {computed, type CSSProperties} from "vue";
import type {PreparedOption} from "../../types";

const props = defineProps<{option: PreparedOption | null; size: number}>();

interface IconAtlas {
  image: string;
  width: number;
  height: number;
  icons: Record<string, {x: number; y: number; width: number; height: number}>;
}

// The generated atlas may be absent before the first build.
const iconAtlas = import.meta.glob<IconAtlas>("../../generated/icon-atlas*.ts", {
  eager: true,
  import: "default",
})["../../generated/icon-atlas.ts"];

const iconStyle = computed<CSSProperties | null>(() => {
  const {option, size} = props;
  const atlas = iconAtlas;
  const rect = option?.icon_type ? atlas?.icons[option.icon_type] : undefined;
  if (!atlas || !rect) return null;

  const scale = Math.min(size / rect.width, size / rect.height);
  return {
    width: `${size}px`,
    height: `${size}px`,
    backgroundImage: `url("${import.meta.env.BASE_URL}icons/${atlas.image}")`,
    backgroundSize: `${atlas.width * scale}px ${atlas.height * scale}px`,
    backgroundPosition: `${(size - rect.width * scale) / 2 - rect.x * scale}px ${(size - rect.height * scale) / 2 - rect.y * scale}px`,
    backgroundRepeat: "no-repeat",
  };
});
</script>

<template>
  <span v-if="iconStyle" class="atlas-icon" :style="iconStyle" aria-hidden="true" />
  <slot v-else />
</template>

<style scoped>
.atlas-icon { display: block; flex: 0 0 auto; }
</style>
