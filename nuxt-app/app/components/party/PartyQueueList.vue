<script setup lang="ts">
import type { PartyEffects } from "~/composables/usePartyDisplay";
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { NO_EFFECTS } from "~/utils/partyEffectOptions";
import { effectNames, withKeptClear } from "~/utils/partyNextEffects";
import { downloadSession } from "~/utils/partySongExport";

/** `hiding`: the host is playing too, so songs not revealed yet come without their names. */
const props = defineProps<{ state: PartyHostState; hiding?: boolean }>();

type QueueItem = PartyHostState["queue"][number];
const statusOf = (item: QueueItem) => queueClipStatus(item);
const titlesOf = (item: QueueItem) => (item.kind === "video" && !item.video ? queueCensorStatus(item) : null);
const songLine = (item: QueueItem) =>
  item.answer.themeSlot === "" && !item.video ? "Shown at the reveal" : item.video ? `YouTube · ${item.answer.artistName}` : `${item.answer.songTitle} · ${formatThemeSlotLabel(item.answer.themeSlot)}`;
const emit = defineEmits<{ saveSession: []; jump: [index: number]; command: [command: PartyHostCommand] }>();

// Only songs still to come can move or go; the current one moves on with Next.
const isUpcoming = (index: number) => index > props.state.index;

// One scroll box holds the whole queue. Rows render in chunks around the
// current song and grow as the host scrolls, so a 2000-song queue stays fast.
// An endless queue shows only the one before, the current one and the next few,
// plus any song the host added by hand or that belongs to a loot or team round.
const CHUNK = 20;
const ENDLESS_UPCOMING = 3;
const endless = computed(() => props.state.endless !== null);
const from = ref(0);
const to = ref(0);
const listEl = ref<HTMLElement | null>(null);

function resetRange() {
  from.value = Math.max(0, props.state.index - CHUNK);
  to.value = Math.min(props.state.queue.length, props.state.index + CHUNK);
}
resetRange();

const rows = computed(() => {
  const queue = props.state.queue;
  if (endless.value) {
    const start = Math.max(0, props.state.index - 1);
    const end = Math.min(queue.length, props.state.index + 1 + ENDLESS_UPCOMING);
    const shown = queue.slice(start, end).map((item, offset) => ({ item, index: start + offset }));
    const added = queue.map((item, index) => ({ item, index })).filter(({ item, index }) => index >= end && (item.manual || item.specialRound));
    return [...shown, ...added];
  }
  const end = Math.max(to.value, Math.min(queue.length, from.value));
  return queue.slice(from.value, end).map((item, offset) => ({ item, index: from.value + offset }));
});

function scrollToCurrent() {
  const list = listEl.value;
  const row = list?.querySelector<HTMLElement>('[aria-current="true"]')?.closest<HTMLElement>(".queue-row");
  if (list && row) list.scrollTop = Math.max(0, row.offsetTop - list.offsetTop - row.offsetHeight);
}

async function onScroll() {
  const list = listEl.value;
  if (!list || endless.value) return;
  if (list.scrollTop < 40 && from.value > 0) {
    const before = list.scrollHeight;
    from.value = Math.max(0, from.value - CHUNK);
    await nextTick();
    list.scrollTop += list.scrollHeight - before;
  } else if (list.scrollHeight - list.scrollTop - list.clientHeight < 40 && to.value < props.state.queue.length) {
    to.value = Math.min(props.state.queue.length, to.value + CHUNK);
  }
}

watch(
  () => props.state.index,
  async () => {
    if (props.state.index < from.value || props.state.index >= to.value) resetRange();
    await nextTick();
    scrollToCurrent();
  },
);
watch(() => props.state.queue.length, () => {
  if (to.value > props.state.queue.length) to.value = props.state.queue.length;
});
onMounted(() => nextTick(scrollToCurrent));

const waiting = computed(() => props.state.queue.length - props.state.index - 1);
// Clearing takes songs added by hand too, so it asks once more.
const confirmingClear = ref(false);
watch(waiting, () => (confirmingClear.value = false));
function clearQueue() {
  confirmingClear.value = false;
  emit("command", { type: "queueClear" });
}

// Clicking a song opens its menu; it never plays on its own.
const openIndex = ref<number | null>(null);
function toggleMenu(index: number) {
  openIndex.value = openIndex.value === index ? null : index;
}
const editCardId = ref<number | null>(null);

function playNow(index: number) {
  openIndex.value = null;
  emit("jump", index);
}

const upNext = computed(() => {
  const index = props.state.index + 1;
  const item = props.state.queue[index];
  return item ? { index, item } : null;
});

const nowPlaying = computed(() => props.state.queue[props.state.index] ?? null);
const playingLabel = computed(() => (props.state.playing ? "Playing now" : "Paused"));

const upNextTitles = computed(() => (upNext.value ? titlesOf(upNext.value.item) : null));

const armed = computed(() => props.state.nextEffects);
/** What the chips show: with effects kept for every song, those carry over unless the song has its own. */
const upNextChips = computed(() => armed.value ?? (upNext.value?.item.effects ? null : props.state.keptEffects));
const nextFxOpen = ref(false);
/** What will play: the host's own choice, or the effect the song already carries. */
const nextFxNames = computed(() => {
  const own = upNext.value?.item;
  if (upNextChips.value) return effectNames(upNextChips.value);
  return own?.effects ? `${own.effectsFrom === "auto" ? "Auto: " : ""}${effectNames(own.effects)}` : "";
});

function armNext(effects: PartyEffects | null) {
  const kept = props.state.keptEffects;
  // These chips have no "Clear over" of their own, so they follow the one kept for every song.
  emit("command", { type: "effects", target: "next", effects: withKeptClear(effects ?? (kept && NO_EFFECTS), kept) });
}

function setSongEffects(index: number, effects: PartyEffects | null) {
  emit("command", { type: "queueEffects", index, effects });
}

// Drag a song still to come onto another upcoming row to put it there.
const dragFrom = ref<number | null>(null);
const dragOver = ref<number | null>(null);

function onDragStart(event: DragEvent, index: number) {
  dragFrom.value = index;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
  }
}

function onDragOver(event: DragEvent, index: number) {
  if (dragFrom.value === null || !isUpcoming(index)) return;
  event.preventDefault();
  dragOver.value = index;
}

function onDrop(event: DragEvent, index: number) {
  event.preventDefault();
  const from = dragFrom.value;
  endDrag();
  if (from !== null && from !== index && isUpcoming(index)) emit("command", { type: "queueMove", from, to: index });
}

function endDrag() {
  dragFrom.value = null;
  dragOver.value = null;
}

</script>

<template>
  <section class="queue" aria-labelledby="queue-title">
    <div class="queue-head">
      <h2 id="queue-title" class="queue-title">Queue</h2>
      <button v-if="state.sessionSongs" type="button" class="reroll-btn" title="Every song played, who scored, what for, and what they answered" @click="downloadSession">Export session</button>
      <button v-if="state.sessionSongs" type="button" class="reroll-btn" title="Keep this game's songs and scores. It is also saved by itself at the end of the game" @click="emit('saveSession')">Save session</button>
      <button v-if="state.queue.length - state.index > 2" type="button" class="reroll-btn" title="Shuffle the songs still to come" @click="emit('command', { type: 'queueShuffle' })">
        &#8644; Shuffle upcoming
      </button>
      <template v-if="waiting > 0">
        <span v-if="confirmingClear" class="clear-confirm" role="group" aria-label="Clear the queue?">
          <button type="button" class="reroll-btn clear-yes" @click="clearQueue">Clear {{ waiting }} song{{ waiting === 1 ? "" : "s" }}</button>
          <button type="button" class="reroll-btn" @click="confirmingClear = false">Keep</button>
        </span>
        <button v-else type="button" class="reroll-btn" :title="endless ? 'Drop every song still to come; the endless playlist picks new ones' : 'Drop every song still to come'" @click="confirmingClear = true">Clear queue</button>
      </template>
    </div>
    <label class="auto-scan" data-palette-target="option-auto-scan">
      <input
        type="checkbox"
        :checked="state.censorSettings.auto"
        @change="emit('command', { type: 'censorSettings', settings: { ...state.censorSettings, auto: ($event.target as HTMLInputElement).checked } })"
      />
      Auto-scan title cards
      <span class="auto-scan-hint">next 3 songs, {{ scanLevelsSummary(state.censorSettings.levels) }}, uses your Claude allowance</span>
    </label>
    <div v-if="nowPlaying" class="up-next now">
      <span class="up-next-text">
        <span class="up-next-label">{{ playingLabel }}</span>
        <span class="up-next-title" :title="nowPlaying.answer.animeTitleEnglish">{{ nowPlaying.answer.animeTitleEnglish }}</span>
        <span class="up-next-song">{{ songLine(nowPlaying) }}</span>
        <span v-if="roundTag(nowPlaying)" class="round-chip" :class="`round-${nowPlaying.specialRound}`">{{ roundTag(nowPlaying) }}</span>
      </span>
      <span class="now-count">{{ state.index + 1 }} / {{ state.queue.length }}</span>
      <PartyClipFix v-if="!nowPlaying.video && clipProblem(nowPlaying)" class="up-next-fix" :item="nowPlaying" :index="state.index" @command="emit('command', $event)" />
    </div>
    <div v-if="upNext" class="up-next">
      <span class="up-next-text">
        <span class="up-next-label">Up next</span>
        <span v-if="upNext.item.video || hiding" class="up-next-title" :title="upNext.item.answer.animeTitleEnglish">{{ upNext.item.answer.animeTitleEnglish }}</span>
        <PartyMainAppLink
          v-else
          class="up-next-title"
          :path="animeCardsSearchPath(upNext.item.answer.animeTitleRomaji)"
          :label="upNext.item.answer.animeTitleEnglish"
        >{{ upNext.item.answer.animeTitleEnglish }}</PartyMainAppLink>
        <span class="up-next-song">
          {{ songLine(upNext.item) }}
          <span class="clip-status" :class="`clip-status-${statusOf(upNext.item).key}`" role="img" :aria-label="statusOf(upNext.item).label" :title="statusOf(upNext.item).label">{{ statusOf(upNext.item).mark }}</span>
          <span v-if="upNextTitles" class="titles-status" :class="`titles-${upNextTitles.key}`" :title="upNextTitles.label">Titles <span aria-hidden="true">{{ upNextTitles.mark }}</span><span class="sr-only">: {{ upNextTitles.label }}</span></span>
        </span>
        <span v-if="roundTag(upNext.item)" class="round-chip" :class="`round-${upNext.item.specialRound}`">{{ roundTag(upNext.item) }}</span>
      </span>
      <span class="up-next-buttons">
        <button
          type="button"
          class="reroll-btn up-next-fx"
          :aria-expanded="nextFxOpen"
          :title="nextFxNames ? `Effects for the next song: ${nextFxNames}` : 'Effects for the next song'"
          @click="nextFxOpen = !nextFxOpen"
        >
          {{ nextFxNames || "Effects" }}
        </button>
        <button v-if="upNextTitles" type="button" class="reroll-btn" :disabled="upNextTitles.key === 'queued' || upNextTitles.key === 'scanning'" :title="upNextTitles.label" @click="emit('command', { type: 'censorScan', index: upNext.index })">
          {{ upNext.item.censor?.scannedAt ? "Scan again" : "Scan titles" }}
        </button>
        <button v-if="!upNext.item.video" type="button" class="reroll-btn" title="Swap the next song for another" aria-label="Reroll the next song" @click="emit('command', { type: 'queueReroll', index: upNext.index })">&#8635;</button>
      </span>
      <PartyClipFix v-if="!upNext.item.video && clipProblem(upNext.item)" class="up-next-fix" :item="upNext.item" :index="upNext.index" @command="emit('command', $event)" />
      <p v-if="upNextTitles?.key === 'failed'" class="up-next-failed">{{ upNextTitles.label }}</p>
      <PartyEffectToggles v-if="nextFxOpen" class="up-next-toggles" open :effects="upNextChips" label="Effects for the next song" @change="armNext" />
    </div>
    <ol ref="listEl" class="queue-list" @scroll.passive="onScroll">
      <li
        v-for="{ item, index } in rows"
        :key="`${index}-${item.cardId}`"
        class="queue-row"
        :class="{
          'is-dragging': dragFrom === index,
          'drop-above': dragOver === index && dragFrom !== null && dragFrom > index,
          'drop-below': dragOver === index && dragFrom !== null && dragFrom < index,
        }"
        :draggable="isUpcoming(index)"
        @dragstart="isUpcoming(index) && onDragStart($event, index)"
        @dragover="onDragOver($event, index)"
        @drop="onDrop($event, index)"
        @dragend="endDrag"
      >
        <span v-if="isUpcoming(index)" class="queue-grip" aria-hidden="true" title="Drag to reorder">&#8942;&#8942;</span>
        <button
          type="button"
          class="queue-item"
          :class="{ 'is-current': index === state.index, 'is-done': index < state.index }"
          :aria-current="index === state.index ? 'true' : undefined"
          :aria-expanded="openIndex === index"
          @click="toggleMenu(index)"
        >
          <span class="queue-num">{{ index + 1 }}</span>
          <span class="queue-text">
            <span class="queue-anime">{{ item.answer.animeTitleEnglish }}</span>
            <span v-if="index === state.index" class="now-chip">{{ playingLabel }}</span>
            <span v-if="roundTag(item)" class="round-chip" :class="`round-${item.specialRound}`">{{ roundTag(item) }}</span>
            <span class="queue-song">
              {{ songLine(item) }}
              <span class="clip-status" :class="`clip-status-${statusOf(item).key}`" role="img" :aria-label="statusOf(item).label" :title="statusOf(item).label">{{ statusOf(item).mark }}</span>
              <span v-if="titlesOf(item)" class="titles-status" :class="`titles-${titlesOf(item)!.key}`" :title="titlesOf(item)!.label">Titles <span aria-hidden="true">{{ titlesOf(item)!.mark }}</span><span class="sr-only">: {{ titlesOf(item)!.label }}</span></span>
              <span v-if="isUpcoming(index) && item.effects" class="fx-chip">{{ item.effectsFrom === "auto" ? "Auto: " : "" }}{{ effectNames(item.effects) }}</span>
            </span>
          </span>
        </button>
        <span v-if="isUpcoming(index)" class="queue-edit">
          <button
            type="button"
            class="qbtn qbtn-remove"
            :aria-label="`Remove ${item.answer.animeTitleEnglish} from the queue`"
            @click="emit('command', { type: 'queueRemove', index })"
          >
            &#10005;
          </button>
        </span>
        <div v-if="openIndex === index" class="queue-menu">
          <button type="button" class="reroll-btn" @click="playNow(index)">&#9654; Play now</button>
          <button v-if="isUpcoming(index) && !item.video" type="button" class="reroll-btn" @click="emit('command', { type: 'queueReroll', index })">&#8635; Reroll</button>
          <button v-if="item.cardId > 0" type="button" class="reroll-btn" @click="editCardId = item.cardId">&#9998; Edit card</button>
          <PartyClipFix v-if="!item.video" :item="item" :index="index" @command="emit('command', $event)" />
          <PartyCensorReview v-if="item.kind === 'video' && !item.video" :index="index" :title="item.answer.animeTitleEnglish" :censor="item.censor" :blur="state.censorSettings.blur" @command="emit('command', $event)" />
          <PartyEffectToggles v-if="isUpcoming(index)" :effects="item.effects" label="Effects for this song" @change="setSongEffects(index, $event)" />
        </div>
      </li>
    </ol>
  <PartyCardEditModal v-if="editCardId !== null" :card-id="editCardId" @close="editCardId = null" />
  </section>
</template>

<style scoped>
.queue {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.queue-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
}

.queue-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.queue-list {
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
  flex: 1 0 320px;
  /* Sized by the basis above, not by its rows, however many there are. */
  height: 0;
  min-height: 320px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.queue-row {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  border-bottom: 1px solid var(--border);
}

.queue-row:nth-child(even) {
  background: rgba(255, 255, 255, 0.045);
}

.up-next {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 8px;
  padding: 6px 9px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--accent) 8%, transparent);
}

.up-next.now {
  border-color: var(--pass);
  background: color-mix(in srgb, var(--pass) 14%, transparent);
}

.up-next.now .up-next-label {
  color: var(--pass);
}

.now-count {
  color: var(--muted);
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.up-next-text {
  flex: 1 1 180px;
  min-width: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: baseline;
  column-gap: 7px;
  line-height: 1.2;
}

.up-next-text :is(.up-next-song, .round-chip) {
  grid-column: 1 / -1;
  justify-self: start;
  max-width: 100%;
}

.up-next-label {
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.up-next-title {
  font-size: 14px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.up-next-song {
  color: var(--muted);
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.auto-scan {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  font-size: 14px;
  cursor: pointer;
}

.auto-scan-hint {
  color: var(--muted);
  font-size: 12px;
}

.up-next-fix {
  flex-basis: 100%;
}

.up-next-buttons {
  display: flex;
  gap: 5px;
}

.up-next-fx {
  max-width: 130px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.up-next-failed {
  flex-basis: 100%;
  margin: 0;
  overflow-wrap: anywhere;
  color: var(--fail);
  font-size: 13px;
}

/* The button above opens it. */
.up-next-toggles :deep(summary) {
  display: none;
}

.reroll-btn {
  flex: none;
  padding: 3px 9px;
  min-height: 27px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.reroll-btn:hover {
  background: color-mix(in srgb, var(--accent) 16%, transparent);
}

.queue-row.is-dragging {
  opacity: 0.4;
}

.queue-row.drop-above {
  box-shadow: inset 0 3px 0 var(--accent);
}

.queue-row.drop-below {
  box-shadow: inset 0 -3px 0 var(--accent);
}

.queue-row[draggable="true"] {
  cursor: grab;
}

.queue-grip {
  display: grid;
  place-items: center;
  padding: 0 4px 0 10px;
  color: var(--faint);
  letter-spacing: -3px;
  user-select: none;
}

.queue-edit {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
}

.qbtn {
  width: 30px;
  height: 30px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: transparent;
  color: var(--text);
  font-size: 14px;
  cursor: pointer;
}


.qbtn-remove {
  color: var(--fail);
}

.queue-item {
  flex: 1;
  min-width: 0;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border: none;
  background: transparent;
  color: var(--text);
  font-family: var(--font-sans);
  text-align: left;
  cursor: pointer;
}

.queue-item.is-done {
  color: var(--faint);
}

.queue-item.is-current {
  background: color-mix(in srgb, var(--pass) 18%, transparent);
  box-shadow: inset 5px 0 0 var(--pass);
}

.now-chip {
  align-self: flex-start;
  margin: 2px 0;
  padding: 1px 9px;
  border-radius: var(--radius-pill);
  background: var(--pass);
  color: var(--accent-ink);
  font-size: 11px;
  font-weight: 700;
}

.queue-num {
  min-width: 2ch;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.queue-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.queue-anime {
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.queue-song {
  font-size: 13px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.clip-status {
  margin-left: 4px;
}

.clip-status-fetching {
  display: inline-block;
  animation: clip-status-pulse 1.4s ease-in-out infinite;
}

.clip-status-ready {
  color: var(--pass);
}

.clip-status-partial {
  color: var(--accent-secondary);
}

.clip-status-waiting {
  color: var(--faint);
}

.clip-status-failed,
.clip-status-noSource {
  color: var(--fail);
}

.fx-chip {
  display: inline-block;
  margin-left: 6px;
  padding: 0 7px;
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 11px;
  font-weight: 700;
}

.round-chip {
  align-self: flex-start;
  max-width: 100%;
  margin: 2px 0;
  padding: 1px 9px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--star) 30%, transparent);
  color: var(--text);
  font-size: 11px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.round-team {
  background: color-mix(in srgb, var(--accent-secondary) 35%, transparent);
}

.clear-confirm {
  display: inline-flex;
  gap: 8px;
}

.clear-yes {
  border-color: var(--fail);
  color: var(--fail);
}

.titles-status {
  display: inline-block;
  margin-left: 6px;
  padding: 0 7px;
  border: 1px solid currentColor;
  border-radius: var(--radius-pill);
  color: var(--faint);
  font-size: 11px;
}

.titles-ready {
  color: var(--pass);
}

.titles-scanning,
.titles-queued {
  color: var(--accent);
}

.titles-failed {
  color: var(--fail);
}

@keyframes clip-status-pulse {
  50% { opacity: 0.35; }
}

@media (prefers-reduced-motion: reduce) {
  .clip-status-fetching {
    animation: none;
  }
}

.reroll-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.queue-menu {
  flex-basis: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 14px 10px;
}
@media (pointer: coarse) {
  .reroll-btn {
    min-height: 34px;
  }
}
</style>
