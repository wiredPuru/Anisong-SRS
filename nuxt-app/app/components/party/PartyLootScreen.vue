<script setup lang="ts">
import { lootZoom } from "~/utils/partyLootWalk";
import { STICK_RADIUS, type LootSync } from "~/composables/usePartyLootWalk";

const props = defineProps<{ me: { id: number; name: string } | null; sync: LootSync }>();

const field = useTemplateRef<HTMLElement>("field");
const zoom = ref(1);

// Written straight to the element: sixty times a second is too often for a re-render.
const { box, stick, failing, press, drag, release } = usePartyLootWalk(props.sync, ({ x, y }) => {
  field.value?.style.setProperty("--me-x", String(x));
  field.value?.style.setProperty("--me-y", String(y));
});

const knob = computed(() => {
  if (!stick.value) return null;
  const { x, y, dx, dy } = stick.value;
  const over = Math.max(1, Math.hypot(dx, dy) / STICK_RADIUS);
  return { "--stick-x": `${x}px`, "--stick-y": `${y}px`, "--knob-x": `${dx / over}px`, "--knob-y": `${dy / over}px` };
});

const message = computed(() => {
  if (failing.value) return "Reconnecting...";
  if (box.value?.phase === "over") return "Time's up! Watch the screen.";
  return "Look around! The host starts soon.";
});

let watcher: ResizeObserver | null = null;
onMounted(() => {
  watcher = new ResizeObserver(([entry]) => {
    if (entry) zoom.value = lootZoom(entry.contentRect.width, entry.contentRect.height);
  });
  watcher.observe(field.value!);
});
onBeforeUnmount(() => watcher?.disconnect());
</script>

<template>
  <section
    ref="field"
    class="loot"
    aria-label="Looting box"
    :style="{ '--zoom': zoom, '--size': box?.size ?? 0 }"
    @pointerdown="press"
    @pointermove="drag"
    @pointerup="release"
    @pointercancel="release"
    @contextmenu.prevent
  >
    <div v-if="box" class="world">
      <PartyLootWalker
        v-for="player in box.players"
        :id="player.id"
        :key="player.id"
        class="other"
        :name="player.name"
        :away="player.away"
        :style="{ '--x': player.x, '--y': player.y }"
      />
      <PartyLootWalker v-if="me" :id="me.id" class="mine" :name="me.name" me />
    </div>

    <p class="message" role="status">{{ box || failing ? message : "Dropping you in..." }}</p>

    <div v-if="knob" class="stick" :style="knob" aria-hidden="true"><span /></div>
    <p v-else class="hint">Drag anywhere to walk, or use the arrow keys</p>
  </section>
</template>

<style scoped>
.loot {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: var(--surface-sunken);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

/* Lays the box out in its own units, then moves it so this player stays in the middle. */
.world {
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(var(--size) * 1px);
  height: calc(var(--size) * 1px);
  border-radius: 40px;
  outline: 10px solid var(--tone-answer);
  background:
    radial-gradient(circle, color-mix(in srgb, var(--text) 14%, transparent) 0 3px, transparent 4px) 0 0 / 90px 90px,
    var(--surface-raised);
  transform-origin: 0 0;
  transform: scale(var(--zoom)) translate(calc(var(--me-x) * -1px), calc(var(--me-y) * -1px));
  will-change: transform;
}

.mine {
  z-index: 1;
  transform: translate(calc(var(--me-x) * 1px), calc(var(--me-y) * 1px));
}

/* Positions arrive about eight times a second; this fills in between them. */
.other {
  transform: translate(calc(var(--x) * 1px), calc(var(--y) * 1px));
  transition: transform 0.16s linear;
}

.message,
.hint {
  position: absolute;
  left: 50%;
  margin: 0;
  border-radius: var(--radius-pill);
  text-align: center;
  translate: -50% 0;
  pointer-events: none;
}

.message {
  top: calc(14px + env(safe-area-inset-top));
  width: max-content;
  max-width: calc(100% - 28px);
  padding: 8px 18px;
  background: var(--surface);
  font-weight: 700;
}

.hint {
  bottom: calc(24px + env(safe-area-inset-bottom));
  width: max-content;
  max-width: calc(100% - 28px);
  padding: 6px 16px;
  background: color-mix(in srgb, var(--surface) 80%, transparent);
  color: var(--muted);
  font-size: 14px;
}

.stick {
  position: absolute;
  left: var(--stick-x);
  top: var(--stick-y);
  width: 112px;
  height: 112px;
  border: 3px solid color-mix(in srgb, var(--text) 45%, transparent);
  border-radius: 50%;
  background: color-mix(in srgb, var(--bg) 35%, transparent);
  translate: -50% -50%;
  pointer-events: none;
}

.stick span {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--text);
  opacity: 0.85;
  translate: calc(-50% + var(--knob-x)) calc(-50% + var(--knob-y));
}
</style>
