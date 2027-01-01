<script setup lang="ts">
/** The header's less used buttons, folded into one. */
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const toggle = ref<HTMLButtonElement | null>(null);

function onPointerDown(event: PointerEvent) {
  if (open.value && !root.value?.contains(event.target as Node)) open.value = false;
}
function onEscape() {
  open.value = false;
  toggle.value?.focus();
}
onMounted(() => window.addEventListener("pointerdown", onPointerDown));
onBeforeUnmount(() => window.removeEventListener("pointerdown", onPointerDown));
</script>

<template>
  <div ref="root" class="menu" @keydown.esc.stop="onEscape">
    <button ref="toggle" type="button" class="menu-toggle" :aria-expanded="open" @click="open = !open">Menu</button>
    <div v-if="open" class="menu-list" @click="open = false"><slot /></div>
  </div>
</template>

<style scoped>
.menu {
  position: relative;
}

.menu-toggle,
.menu-list :slotted(button) {
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  padding: 5px 12px;
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.menu-list {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: var(--z-chrome);
  display: grid;
  min-width: 210px;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  box-shadow: var(--shadow-soft);
}

.menu-list :slotted(button) {
  padding: 9px 12px;
  border: none;
  border-radius: var(--radius-sm);
  background: none;
  text-align: left;
}

.menu-list :slotted(button:hover),
.menu-list :slotted(button:focus-visible) {
  background: var(--surface-raised);
}
</style>
