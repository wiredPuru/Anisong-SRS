<script setup lang="ts">
import type { PartyDifficulties } from "~/utils/endlessDifficulties";

/** Discover's difficulty mix, in a panel under its own header button. */
defineProps<{ label: string }>();
const difficulties = defineModel<PartyDifficulties>({ required: true });

const open = ref(false);
const rootRef = ref<HTMLElement | null>(null);
const buttonRef = ref<HTMLButtonElement | null>(null);

function onMousedown(event: MouseEvent) {
  if (open.value && event.target instanceof Node && !rootRef.value?.contains(event.target)) open.value = false;
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape" || !open.value) return;
  open.value = false;
  buttonRef.value?.focus();
}

onMounted(() => {
  window.addEventListener("mousedown", onMousedown);
  window.addEventListener("keydown", onKeydown);
});
onUnmounted(() => {
  window.removeEventListener("mousedown", onMousedown);
  window.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <div ref="rootRef" class="difficulty-menu">
    <button ref="buttonRef" type="button" class="chip" :class="{ open }" :aria-expanded="open" aria-haspopup="true" @click="open = !open">
      <span class="chip-label">Difficulty: {{ label }}</span>
      <span class="caret" aria-hidden="true">&#9662;</span>
    </button>
    <div v-if="open" class="panel" role="group" aria-label="Difficulty">
      <DifficultyMixPicker v-model="difficulties" outside-library />
      <p class="note">A change starts with the next song.</p>
    </div>
  </div>
</template>

<style scoped>
.difficulty-menu {
  position: relative;
  min-width: 0;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 340px;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  border: 1px solid var(--border);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.chip:hover,
.chip.open {
  border-color: var(--accent);
}

.chip-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.caret {
  flex: none;
  color: var(--muted);
  font-size: 11px;
}

.panel {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: var(--z-chrome);
  width: 440px;
  max-width: calc(100vw - 32px);
  padding: 14px;
  border-radius: var(--radius);
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  text-shadow: none;
}

.note {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 13px;
}

@media (max-width: 820px) {
  .difficulty-menu {
    order: 2;
    flex: 1 1 100%;
  }

  .chip {
    max-width: 100%;
  }

  .panel {
    position: fixed;
    top: auto;
    right: 12px;
    bottom: calc(var(--tabbar-space) + 12px);
    left: 12px;
    width: auto;
    background: var(--bg);
  }
}
</style>
