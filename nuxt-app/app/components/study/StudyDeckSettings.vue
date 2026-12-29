<script setup lang="ts">
// The gear on a deck: what it holds is up to the page, passed in as the slot.
defineProps<{ deckName: string }>();

const open = ref(false);
const rootRef = ref<HTMLElement | null>(null);
const buttonRef = ref<HTMLButtonElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const close = () => (open.value = false);

// A deck low on the page would open its panel past the bottom edge.
watch(open, () => panelRef.value?.scrollIntoView({ block: "nearest" }), { flush: "post" });

function onMouseDown(event: MouseEvent) {
  if (open.value && !rootRef.value?.contains(event.target as Node)) close();
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== "Escape" || !open.value) return;
  event.stopPropagation();
  close();
  buttonRef.value?.focus();
}

// Captured, because the fields inside keep their keys from the page.
onMounted(() => {
  window.addEventListener("mousedown", onMouseDown);
  window.addEventListener("keydown", onKeyDown, true);
});
onBeforeUnmount(() => {
  window.removeEventListener("mousedown", onMouseDown);
  window.removeEventListener("keydown", onKeyDown, true);
});
</script>

<template>
  <div ref="rootRef" class="deck-settings">
    <button
      ref="buttonRef"
      type="button"
      class="gear"
      :class="{ open }"
      :aria-expanded="open"
      :aria-label="`Settings for ${deckName}`"
      title="Deck settings"
      @click="open = !open"
    >
      <span aria-hidden="true">&#9881;&#xFE0E;</span>
    </button>
    <div v-if="open" ref="panelRef" class="settings-panel" role="group" :aria-label="`Settings for ${deckName}`">
      <slot :close="close" />
    </div>
  </div>
</template>

<style scoped>
.deck-settings {
  position: relative;
  flex: none;
}

.gear {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface-raised);
  color: var(--text);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.gear:hover,
.gear.open {
  border-color: var(--accent);
}

.settings-panel {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: var(--z-chrome);
  scroll-margin: 16px;
  display: grid;
  gap: 16px;
  width: 300px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow-soft);
  color: var(--text);
  font-size: 14px;
  text-align: left;
}

@media (max-width: 820px) {
  .settings-panel {
    position: fixed;
    top: auto;
    right: 12px;
    bottom: calc(var(--tabbar-space) + 12px);
    left: 12px;
    width: auto;
    max-height: calc(100dvh - var(--tabbar-space) - 24px - env(safe-area-inset-top, 0px));
    overflow-y: auto;
    overscroll-behavior: contain;
    /* Solid, since ambient mode makes --surface see-through. */
    background: var(--bg);
  }
}
</style>
