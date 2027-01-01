<script setup lang="ts">
import type { PartyEffects } from "~/composables/usePartyDisplay";
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { NO_EFFECTS } from "~/utils/partyEffectOptions";
import { effectNames, withKeptClear } from "~/utils/partyNextEffects";
import { roundTag } from "~/utils/partyQueueRound";

/** `hiding`: the host is playing too, so songs not revealed yet come without their names. */
const props = defineProps<{ state: PartyHostState; hiding?: boolean }>();

type QueueItem = PartyHostState["queue"][number];
/** Only what the host may want to act on or wait for; a clip that is ready says nothing. */
function clipNote(item: QueueItem) {
  const status = queueClipStatus(item);
  return status.key === "ready" ? null : status;
}
function titlesNote(item: QueueItem) {
  const status = item.kind === "video" && !item.video ? queueCensorStatus(item) : null;
  return status && ["scanning", "queued", "failed"].includes(status.key) ? status : null;
}
const songLine = (item: QueueItem) =>
  item.answer.themeSlot === "" && !item.video ? "Shown at the reveal" : item.video ? `YouTube · ${item.answer.artistName}` : `${item.answer.songTitle} · ${formatThemeSlotLabel(item.answer.themeSlot)}`;
const emit = defineEmits<{ jump: [index: number]; command: [command: PartyHostCommand] }>();

// Only songs still to come can move or go; the current one moves on with Next.
const isUpcoming = (index: number) => index > props.state.index;

// One scroll box holds the whole queue. Rows render in chunks around the
// current song and grow as the host scrolls, so a 2000-song queue stays fast.
// An endless queue shows only the next few (and with played songs the one before), plus any song the host added by hand or that belongs to a loot or team round.
const CHUNK = 20;
const ENDLESS_UPCOMING = 3;
const endless = computed(() => props.state.endless !== null);
const from = ref(0);
const to = ref(0);
const listEl = ref<HTMLElement | null>(null);

function resetRange() {
  from.value = Math.max(0, props.state.index - CHUNK);
  to.value = 0;
  reachAhead();
}
/** The list may be too short to scroll, so what comes next is always rendered. */
function reachAhead() {
  to.value = Math.min(props.state.queue.length, Math.max(to.value, props.state.index + 1 + CHUNK));
}
resetRange();

/** The current song is beside the queue and the played ones are done, so both stay out until asked for. */
const showPlayed = ref(false);
watch(showPlayed, async () => {
  await nextTick();
  scrollToCurrent();
});

const rows = computed(() => {
  const queue = props.state.queue;
  if (endless.value) {
    const start = showPlayed.value ? Math.max(0, props.state.index - 1) : props.state.index + 1;
    const end = Math.min(queue.length, props.state.index + 1 + ENDLESS_UPCOMING);
    const shown = queue.slice(start, end).map((item, offset) => ({ item, index: start + offset }));
    const added = queue.map((item, index) => ({ item, index })).filter(({ item, index }) => index >= end && (item.manual || item.specialRound));
    return [...shown, ...added];
  }
  const start = showPlayed.value ? from.value : props.state.index + 1;
  return queue.slice(start, Math.max(to.value, start)).map((item, offset) => ({ item, index: start + offset }));
});

function scrollToCurrent() {
  const list = listEl.value;
  const row = list?.querySelector<HTMLElement>('[aria-current="true"]')?.closest<HTMLElement>(".queue-row");
  if (list) list.scrollTop = row ? Math.max(0, row.offsetTop - row.offsetHeight) : 0;
}

async function onScroll() {
  const list = listEl.value;
  if (!list || endless.value) return;
  if (showPlayed.value && list.scrollTop < 40 && from.value > 0) {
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
    else reachAhead();
    await nextTick();
    scrollToCurrent();
  },
);
watch(() => props.state.queue.length, reachAhead);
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

const armed = computed(() => props.state.nextEffects);
/** What the next song's chips show: with effects kept for every song, those carry over unless the song has its own. */
const nextChips = computed(() => armed.value ?? (props.state.queue[props.state.index + 1]?.effects ? null : props.state.keptEffects));

const nextFxOpen = ref(false);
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
      <h2 id="queue-title" class="queue-title">Queue <span v-if="!endless" class="queue-count">{{ waiting }} to come</span></h2>
      <button v-if="state.index > 0 || showPlayed" type="button" class="reroll-btn" :aria-pressed="showPlayed" @click="showPlayed = !showPlayed">{{ showPlayed ? "Hide played" : "Show played" }}</button>
      <button v-if="state.queue.length - state.index > 2" type="button" class="reroll-btn" title="Shuffle the songs still to come" @click="emit('command', { type: 'queueShuffle' })">
        Shuffle
      </button>
      <template v-if="waiting > 0">
        <span v-if="confirmingClear" class="clear-confirm" role="group" aria-label="Clear the queue?">
          <button type="button" class="reroll-btn clear-yes" @click="clearQueue">Clear {{ waiting }} song{{ waiting === 1 ? "" : "s" }}</button>
          <button type="button" class="reroll-btn" @click="confirmingClear = false">Keep</button>
        </span>
        <button v-else type="button" class="reroll-btn" :title="endless ? 'Drop every song still to come; the endless playlist picks new ones' : 'Drop every song still to come'" @click="confirmingClear = true">Clear</button>
      </template>
    </div>
    <ol ref="listEl" class="queue-list" @scroll.passive="onScroll">
      <li
        v-for="{ item, index } in rows"
        :key="`${index}-${item.cardId}`"
        class="queue-row"
        :class="{
          'is-next': index === state.index + 1,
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
            <span class="queue-anime"><span v-if="index === state.index + 1" class="next-label">Up next</span>{{ item.answer.animeTitleEnglish }}</span>
            <span v-if="roundTag(item)" class="round-chip" :class="`round-${item.specialRound}`">{{ roundTag(item) }}</span>
            <span class="queue-song">
              {{ songLine(item) }}
              <span v-if="clipNote(item)" class="clip-status" :class="`clip-status-${clipNote(item)!.key}`" role="img" :aria-label="clipNote(item)!.label" :title="clipNote(item)!.label">{{ clipNote(item)!.mark }}</span>
              <span v-if="titlesNote(item)" class="titles-status" :class="`titles-${titlesNote(item)!.key}`" :title="titlesNote(item)!.label">Titles <span aria-hidden="true">{{ titlesNote(item)!.mark }}</span><span class="sr-only">: {{ titlesNote(item)!.label }}</span></span>
              <span v-if="isUpcoming(index) && item.effects" class="fx-chip">{{ item.effectsFrom === "auto" ? "Auto: " : "" }}{{ effectNames(item.effects) }}</span>
            </span>
          </span>
        </button>
        <span v-if="isUpcoming(index)" class="queue-edit">
          <template v-if="index === state.index + 1">
            <button
              type="button"
              class="reroll-btn next-fx-btn"
              :class="{ on: nextChips }"
              :aria-expanded="nextFxOpen"
              :title="nextChips ? `Effects for the next song: ${effectNames(nextChips)}` : 'Effects for the next song'"
              @click="nextFxOpen = !nextFxOpen"
            >
              {{ nextChips ? effectNames(nextChips) : "Effects" }}
            </button>
            <button v-if="!item.video" type="button" class="qbtn" title="Swap the next song for another" aria-label="Reroll the next song" @click="emit('command', { type: 'queueReroll', index })">&#8635;</button>
          </template>
          <button
            type="button"
            class="qbtn qbtn-remove"
            :aria-label="`Remove ${item.answer.animeTitleEnglish} from the queue`"
            @click="emit('command', { type: 'queueRemove', index })"
          >
            &#10005;
          </button>
        </span>
        <PartyClipFix v-if="index === state.index + 1 && !item.video && clipProblem(item) && openIndex !== index" class="next-fix" :item="item" :index="index" @command="emit('command', $event)" />
        <PartyEffectToggles v-if="index === state.index + 1 && nextFxOpen" class="next-fx" open :effects="nextChips" label="Effects for the next song" @change="armNext" />
        <div v-if="openIndex === index" class="queue-menu">
          <button type="button" class="reroll-btn" @click="playNow(index)">&#9654; Play now</button>
          <button v-if="index > state.index + 1 && !item.video" type="button" class="reroll-btn" @click="emit('command', { type: 'queueReroll', index })">&#8635; Reroll</button>
          <button v-if="item.cardId > 0" type="button" class="reroll-btn" @click="editCardId = item.cardId">&#9998; Edit card</button>
          <PartyMainAppLink v-if="!item.video && !(hiding && index >= state.index)" class="reroll-btn" :path="animeCardsSearchPath(item.answer.animeTitleRomaji)" :label="item.answer.animeTitleEnglish">Find in Cards</PartyMainAppLink>
          <PartyClipFix v-if="!item.video" :item="item" :index="index" @command="emit('command', $event)" />
          <PartyCensorReview v-if="item.kind === 'video' && !item.video" :index="index" :title="item.answer.animeTitleEnglish" :censor="item.censor" :blur="state.censorSettings.blur" @command="emit('command', $event)" />
          <PartyEffectToggles v-if="index > state.index + 1" :effects="item.effects" label="Effects for this song" @change="setSongEffects(index, $event)" />
        </div>
      </li>
      <li v-if="!rows.length" class="queue-empty">{{ endless ? "Picking the next songs..." : "Nothing after this song. Add songs to keep going." }}</li>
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
  gap: 4px 8px;
}

.queue-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.queue-title {
  margin-right: auto;
}

.queue-count {
  margin-left: 6px;
  color: var(--muted);
  font-family: var(--font-sans);
  font-size: 13px;
}

.queue-empty {
  padding: 18px 14px;
  color: var(--muted);
}

.queue-row.is-next {
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}

.next-label {
  margin-right: 7px;
  color: var(--accent);
  font-size: 12px;
}

.next-fix,
.next-fx {
  padding: 0 10px 8px;
}

/* The button in the row above opens it. */
.next-fx :deep(summary) {
  display: none;
}

.next-fx-btn {
  align-self: center;
  max-width: 130px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.next-fx-btn.on {
  border-color: var(--accent);
}

/* Moving and removing show up under the pointer, and always where nothing can hover. */
@media (hover: hover) {
  .queue-row:not(:hover, :focus-within) :is(.queue-grip, .qbtn-remove) {
    opacity: 0;
  }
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

.reroll-btn {
  flex: none;
  padding: 3px 9px;
  min-height: 27px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  text-decoration: none;
  font-weight: 700;
  cursor: pointer;
}

.reroll-btn:hover {
  border-color: var(--accent);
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
