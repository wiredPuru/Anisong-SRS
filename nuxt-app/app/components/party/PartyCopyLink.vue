<script setup lang="ts">
import { copyText } from "~/utils/copyText";

const props = defineProps<{ url: string }>();

const NOTE_MS = 1500;
const note = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;

const label = computed(() => props.url.replace(/^https?:\/\//, ""));

async function copy() {
  note.value = (await copyText(props.url)) ? "Copied!" : "Could not copy";
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => (note.value = null), NOTE_MS);
}

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <button type="button" class="copy-link" title="Click to copy" @click="copy">
    <!-- Both share one cell, so the button keeps its size while it says "Copied!". -->
    <span :class="{ hidden: note }"><slot />{{ label }}</span>
    <span class="note" role="status">{{ note }}</span>
  </button>
</template>

<style scoped>
.copy-link {
  display: inline-grid;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-align: inherit;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.copy-link > span {
  grid-area: 1 / 1;
  min-width: 0;
}

.copy-link .note {
  justify-self: center;
  align-self: center;
}

.hidden {
  visibility: hidden;
}
</style>
