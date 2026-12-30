<script setup lang="ts">
withDefaults(defineProps<{ label?: string; activeCount?: number }>(), { label: "Display", activeCount: 0 });

const open = ref(false);
const rootRef = ref<HTMLElement | null>(null);

// Only clicks on the page close it. The auto-reveal and answer-category
// modals it opens are teleported to <body>, so they count as outside, and
// the panel stays mounted (v-show) so they survive it closing.
function onMousedown(event: MouseEvent) {
  if (!open.value || !(event.target instanceof Node)) return;
  if (rootRef.value?.contains(event.target)) return;
  if (event.target instanceof Element && event.target.closest(".backdrop, [role='dialog']")) return;
  open.value = false;
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && open.value) open.value = false;
}

onMounted(() => {
  window.addEventListener("mousedown", onMousedown);
  window.addEventListener("keydown", onKeydown);
});
onUnmounted(() => {
  window.removeEventListener("mousedown", onMousedown);
  window.removeEventListener("keydown", onKeydown);
});

defineExpose({ close: () => (open.value = false) });
</script>

<template>
  <div ref="rootRef" class="display-menu">
    <button
      type="button"
      class="icon-btn"
      :aria-expanded="open"
      aria-haspopup="true"
      :aria-label="label"
      @click="open = !open"
    >
      <span aria-hidden="true">✦</span>
      <span v-if="activeCount" class="icon-badge">{{ activeCount }}</span>
      <span v-if="!open" class="tooltip">{{ label }}</span>
    </button>
    <div v-show="open" class="menu-panel" role="group" :aria-label="`${label} options`">
      <slot />
      <!-- A new tab, so a running Study or Listen session is not lost. -->
      <NuxtLink to="/settings?section=hotkeys" target="_blank" rel="noopener" class="menu-link">Hotkeys...</NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.display-menu {
  position: relative;
}

.menu-panel {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: var(--z-chrome);
  display: grid;
  gap: 14px;
  width: 248px;
  padding: 14px;
  border-radius: 20px;
  border: 1px solid var(--glass-border);
  background: var(--glass-surface-panel);
  -webkit-backdrop-filter: var(--glass-blur);
  backdrop-filter: var(--glass-blur);
  box-shadow: var(--shadow-soft);
}

/* The toggles were laid out for a header strip; in the menu they stack, and
   their hotkey tooltips open to the left instead of over the next row. */
.menu-panel :deep(.display-toggles) {
  flex-direction: column;
  align-items: stretch;
  flex-wrap: nowrap;
}

.menu-panel :deep(.toggle-btn) {
  text-align: left;
  border-radius: var(--radius-pill);
  padding: 8px 14px;
}

.menu-panel :deep(.seg) {
  border-radius: var(--radius-pill);
}

.menu-panel :deep(.seg-btn) {
  flex: 1;
}

.menu-panel :deep(.seg-btn:first-child) {
  border-radius: var(--radius-pill) 0 0 var(--radius-pill);
}

.menu-panel :deep(.seg-btn:last-child) {
  border-radius: 0 var(--radius-pill) var(--radius-pill) 0;
}

.menu-panel :deep(.categories-btn) {
  width: auto;
  border-radius: var(--radius-pill);
}

.menu-panel :deep(.display-toggles .tooltip) {
  top: 50%;
  left: auto;
  right: calc(100% + 22px);
  transform: translateY(-50%);
}

.menu-panel :deep(.theme-chips) {
  flex-wrap: wrap;
}

.menu-panel :deep(.theme-chips-note) {
  display: none;
}

.menu-link {
  justify-self: start;
  padding-top: 10px;
  border-top: 1px solid var(--glass-border);
  width: 100%;
  color: var(--accent-secondary);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}

.menu-link:hover,
.menu-link:focus-visible {
  text-decoration: underline;
}

/* On a phone the button sits mid-toolbar, too far left for a panel hung from
   its right edge, so the panel becomes a sheet across the screen just above
   the tab bar. Solid rather than glass, since it lands on the video, and its
   left-opening tooltips would leave the screen. */
@media (max-width: 820px) {
  .menu-panel {
    position: fixed;
    top: auto;
    right: max(12px, env(safe-area-inset-right, 0px));
    bottom: calc(var(--tabbar-space) + 12px);
    left: max(12px, env(safe-area-inset-left, 0px));
    width: auto;
    max-height: calc(100dvh - var(--tabbar-space) - 24px - env(safe-area-inset-top, 0px));
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--bg);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    box-shadow: 0 -12px 40px rgba(var(--shade-rgb), 0.55);
  }

  .menu-panel :deep(.display-toggles .tooltip) {
    display: none;
  }
}
</style>
