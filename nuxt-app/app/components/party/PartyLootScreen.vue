<script setup lang="ts">
import { groupTowers, lootGrow, lootPreview, lootZoom } from "~/utils/partyLootWalk";
import { clockLabel } from "~/utils/partyVideoCopy";
import { STICK_RADIUS, type LootSync } from "~/composables/usePartyLootWalk";

const props = defineProps<{ me: { id: number; name: string } | null; sync: LootSync; watching?: boolean }>();

const field = useTemplateRef<HTMLElement>("field");
const world = useTemplateRef<HTMLElement>("world");
const mine = useTemplateRef<HTMLElement>("mine");
const here = useTemplateRef<HTMLElement>("here");
const zoom = ref(1);

// Written straight to the three things that move: a re-render, or a variable everything in the box inherits, costs too much sixty times a second.
const { box, terrain, stick, failing, near, nearCard, nearTower, choices, swapFor, notice, pickUp, letDrop, press, drag, release } = usePartyLootWalk(props.sync, ({ x, y }) => {
  if (world.value) world.value.style.transform = `scale(${zoom.value}) translate(${-x}px, ${-y}px)`;
  if (mine.value) mine.value.style.transform = `translate(${x}px, ${y}px)`;
  const size = box.value?.size;
  if (here.value && size) here.value.style.transform = `translate(${(x / size) * 100}%, ${(y / size) * 100}%)`;
}, props.watching);

const knob = computed(() => {
  if (!stick.value) return null;
  const { x, y, dx, dy } = stick.value;
  const over = Math.max(1, Math.hypot(dx, dy) / STICK_RADIUS);
  return { "--stick-x": `${x}px`, "--stick-y": `${y}px`, "--knob-x": `${dx / over}px`, "--knob-y": `${dy / over}px` };
});

const bagOpen = ref(false);
const looting = computed(() => box.value?.phase === "looting");
const ground = computed(() => groupTowers(box.value?.cards ?? []));
const hovered = ref<number | null>(null);
const preview = computed(() => lootPreview(box.value?.cards ?? [], hovered.value));

function hoverCard(event: PointerEvent) {
  if (event.pointerType === "touch") return;
  const target = (event.target as Element).closest<HTMLElement>("[data-card]");
  hovered.value = target ? Number(target.dataset.card) : null;
}

const CHOICE_NOTES = { free: "", mine: "In your bag", taken: "Taken" };
const secondsLeft = computed(() => (box.value?.msLeft == null ? null : Math.ceil(box.value.msLeft / 1000)));
const swapping = computed(() => (swapFor.value === null ? null : (box.value?.cards.find(({ id }) => id === swapFor.value)?.title ?? "this card")));
const sheetOpen = computed(() => box.value !== null && (bagOpen.value || swapping.value !== null || (box.value.phase === "over" && box.value.bag.length > 0)));

function closeSheet() {
  bagOpen.value = false;
  swapFor.value = null;
}

const message = computed(() => {
  if (failing.value) return "Reconnecting...";
  if (box.value?.phase === "over") return "Time's up! Watch the screen.";
  if (secondsLeft.value !== null) return clockLabel(secondsLeft.value);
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
    :style="{ '--grow': lootGrow(zoom), '--size': box?.size ?? 0 }"
    @pointerover="hoverCard"
    @pointerleave="hovered = null"
    @pointerdown="press"
    @pointermove="drag"
    @pointerup="release"
    @pointercancel="release"
    @contextmenu.prevent
  >
    <div v-if="box" ref="world" class="world">
      <PartyLootTerrain v-if="terrain" :terrain="terrain" />
      <PartyLootTower
        v-for="tower in ground.towers"
        :key="`tower-${tower.id}`"
        :left="tower.left"
        :near="tower.id === nearTower"
        :data-card="box.cards.find((card) => card.tower === tower.id)?.id"
        :style="{ '--x': tower.x, '--y': tower.y }"
      />
      <div
        v-for="card in ground.loose"
        :key="card.id"
        class="card"
        :class="{ near: card.id === near }"
        :data-card="card.id"
        :style="{ '--x': card.x, '--y': card.y }"
      >
        <span class="face" aria-hidden="true">?</span>
        <span v-if="card.showTitle" class="title">{{ card.title }}</span>
      </div>
      <PartyLootWalker
        v-for="player in box.players"
        :id="player.id"
        :key="player.id"
        class="other"
        :name="player.name"
        :away="player.away"
        :style="{ '--x': player.x, '--y': player.y }"
      />
      <div v-if="me" ref="mine" class="mine"><PartyLootWalker :id="me.id" :name="me.name" me /></div>
    </div>

    <div v-if="terrain" class="map" role="img" aria-label="Map of the box with where you are">
      <PartyLootTerrain :terrain="terrain" class="ground" />
      <div ref="here" class="here"><span /></div>
    </div>

    <p class="message" :class="{ clock: looting && !failing, urgent: secondsLeft !== null && secondsLeft <= 10 }">{{ box || failing ? message : "Dropping you in..." }}</p>
    <p class="notice" role="status">{{ notice || (!stick && !sheetOpen ? preview : "") }}</p>

    <div v-if="knob" class="stick" :style="knob" aria-hidden="true"><span /></div>
    <p v-else-if="!looting && !sheetOpen" class="hint">Drag anywhere to walk, or use the arrow keys</p>

    <div v-if="looting && box && !sheetOpen" class="actions" :class="{ choosing: choices.length }" @pointerdown.stop @mousedown.prevent>
      <section v-if="choices.length" class="choices" aria-label="Songs in this tower">
        <p>Choose a song</p>
        <button v-for="(song, index) in choices" :key="song.id" type="button" :disabled="song.state !== 'free'" @click="pickUp(song.id, true)">
          <kbd>{{ index + 1 }}</kbd>
          <span>{{ song.title }}</span>
          <small>{{ CHOICE_NOTES[song.state] }}</small>
        </button>
      </section>
      <button type="button" class="bag" @click="bagOpen = true">Bag {{ box.bag.length }}/{{ box.carry }}</button>
      <button v-if="!choices.length" type="button" class="pick" :disabled="!nearCard" @click="pickUp(near)">
        <template v-if="nearCard">Pick up<small>{{ nearCard.title }}</small></template>
        <template v-else>Walk to a card</template>
      </button>
    </div>

    <div v-if="sheetOpen && box" class="sheet" @pointerdown.stop>
      <h2>{{ swapping ? "Your bag is full" : `Your songs (${box.bag.length}/${box.carry})` }}</h2>
      <p v-if="swapping">Which one do you drop for <strong>{{ swapping }}</strong>?</p>
      <p v-else-if="!box.bag.length">Nothing yet. Walk up to a card and pick it up.</p>
      <ul>
        <li v-for="card in box.bag" :key="card.id">
          <span>{{ card.title }}</span>
          <button v-if="looting" type="button" @click="letDrop(card.id)">Drop</button>
        </li>
      </ul>
      <button v-if="looting" type="button" class="close" @click="closeSheet">{{ swapping ? "Keep my songs" : "Close" }}</button>
    </div>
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
  will-change: transform;
}

.mine,
.other {
  pointer-events: none;
}

.mine {
  position: absolute;
  z-index: 1;
}

.mine :deep(.walker) {
  scale: var(--grow);
}

/* Positions arrive about eight times a second; this fills in between them. */
.other {
  transform: translate(calc(var(--x) * 1px), calc(var(--y) * 1px)) scale(var(--grow));
  transition: transform 0.16s linear;
}

.card {
  position: absolute;
  width: 0;
  height: 0;
  transform: translate(calc(var(--x) * 1px), calc(var(--y) * 1px)) scale(var(--grow));
}

.face {
  position: absolute;
  left: -30px;
  top: -38px;
  display: grid;
  place-items: center;
  width: 60px;
  height: 76px;
  border: 4px solid var(--outline);
  border-radius: 12px;
  background: var(--tone-answer);
  color: var(--bg);
  font-size: 38px;
  font-weight: 700;
}

/* Wider than the card, for thumbs. */
.face::after {
  content: "";
  position: absolute;
  inset: -22px;
}

.near .face {
  background: var(--tone-songs);
  outline: 5px solid var(--text);
  outline-offset: 3px;
}

.title {
  position: absolute;
  bottom: 48px;
  left: 0;
  z-index: 1;
  width: max-content;
  max-width: 230px;
  padding: 4px 12px;
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  font-size: 19px;
  font-weight: 700;
  line-height: 1.25;
  text-align: center;
  translate: -50% 0;
  pointer-events: none;
}

/* Towers are big enough to see from afar. */
.world :deep(.tower) {
  transform: translate(calc(var(--x) * 1px), calc(var(--y) * 1px)) scale(calc((1 + var(--grow)) / 2));
}

.card.near {
  z-index: 1;
}

/* Below the clock, which can be as wide as the screen. */
.map {
  position: absolute;
  top: calc(66px + env(safe-area-inset-top));
  right: calc(12px + env(safe-area-inset-right));
  width: 116px;
  height: 116px;
  overflow: hidden;
  border: 2px solid var(--tone-answer);
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface-sunken) 88%, transparent);
  pointer-events: none;
}

.map .ground {
  border-radius: 0;
}

/* A bridge drawn to scale would be a speck. */
.map :deep(.deck) {
  stroke: var(--wood);
  stroke-width: calc(var(--size) * 0.02);
}

.map :deep(:is(.plank, .rail, .ripple, .shine)) {
  display: none;
}

/* As large as the map, so moving it by a share of itself moves the dot across the map. */
.here {
  position: absolute;
  inset: 0;
}

.here span {
  position: absolute;
  left: 0;
  top: 0;
  width: 11px;
  height: 11px;
  border: 2px solid var(--bg);
  border-radius: 50%;
  background: var(--text);
  translate: -50% -50%;
}

.message,
.notice,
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

.clock {
  padding: 4px 22px;
  font-size: 30px;
  font-variant-numeric: tabular-nums;
}

.urgent {
  color: var(--fail);
}

.notice {
  overflow-wrap: anywhere;
  border-radius: var(--radius);
  top: calc(74px + env(safe-area-inset-top));
  width: max-content;
  max-width: calc(100% - 28px);
  padding: 6px 16px;
  background: var(--text);
  color: var(--bg);
  font-weight: 700;
}

.notice:empty {
  display: none;
}

.actions {
  position: absolute;
  left: 50%;
  bottom: calc(18px + env(safe-area-inset-bottom));
  display: flex;
  gap: 10px;
  width: min(520px, calc(100% - 28px));
  translate: -50% 0;
}

.actions button,
.sheet button {
  border: 0;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

/* The bag sits under the songs, so walking up to a tower does not squeeze them. */
.actions.choosing {
  flex-direction: column;
  align-items: flex-start;
}

.choosing .bag {
  height: 44px;
}

.choices {
  display: grid;
  gap: 6px;
  box-sizing: border-box;
  width: 100%;
  max-height: 46vh;
  padding: 10px;
  overflow-y: auto;
  border-radius: var(--radius);
  background: var(--surface);
  touch-action: pan-y;
}

.choices p {
  margin: 0;
  font-weight: 700;
  text-align: center;
}

.actions .choices button {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 4px 14px;
  border-radius: var(--radius-sm);
  background: var(--tone-songs);
  color: var(--buzzer-ink);
  font-size: 16px;
  line-height: 1.2;
  text-align: left;
}

.actions .choices button:disabled {
  background: var(--surface-raised);
  color: var(--muted);
  cursor: default;
}

.choices span {
  display: -webkit-box;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.choices small {
  flex: none;
  font-size: 13px;
}

.choices kbd {
  font: inherit;
  opacity: 0.7;
}

@media (hover: none) {
  .choices kbd {
    display: none;
  }
}

.bag {
  flex: none;
  padding: 0 18px;
}

.actions .pick {
  display: grid;
  flex: 1;
  align-content: center;
  min-width: 0;
  height: 76px;
  padding: 0 16px;
  background: var(--tone-songs);
  color: var(--buzzer-ink);
  font-size: 21px;
}

.actions .pick:disabled {
  background: color-mix(in srgb, var(--surface) 85%, transparent);
  color: var(--muted);
  font-size: 17px;
  cursor: default;
}

.pick small {
  overflow: hidden;
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sheet {
  position: absolute;
  left: 50%;
  bottom: calc(14px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(520px, calc(100% - 28px));
  max-height: 60%;
  padding: 18px;
  border-radius: var(--radius);
  background: var(--surface);
  translate: -50% 0;
}

.sheet h2,
.sheet p {
  margin: 0;
}

.sheet h2 {
  font-size: 20px;
}

.sheet ul {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  touch-action: pan-y;
}

.sheet li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 48px;
  padding: 4px 4px 4px 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
}

.sheet button {
  flex: none;
  min-height: 44px;
  padding: 0 18px;
  background: var(--surface-sunken);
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
