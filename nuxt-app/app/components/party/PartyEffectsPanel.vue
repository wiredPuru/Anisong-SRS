<script setup lang="ts">
import type { PartyEffects, PartyPicture } from "~/composables/usePartyDisplay";
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { queueCensorStatus } from "~/utils/partyCensorStatus";
import { BLUR_LEVELS, NO_EFFECTS, PIXELATE_LEVELS, isPlain, levelIndex, setPicture, setRandom, setStrength, stepEffect } from "~/utils/partyEffectOptions";
import { canScanTitles } from "~/utils/partyHostActions";
import { effectNames, nextEffectsLabel, withKeptClear } from "~/utils/partyNextEffects";

const props = defineProps<{ state: PartyHostState; unfolded?: boolean }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

type Target = "current" | "next";
const PICTURES: { value: PartyPicture; label: string }[] = [
  { value: "bubbles", label: "Bubbles" },
  { value: "music", label: "Music player" },
  { value: "video", label: "Clear video" },
];
const STEPPED = [
  { key: "blur", label: "Blur", levels: BLUR_LEVELS },
  { key: "pixelate", label: "Pixelate", levels: PIXELATE_LEVELS },
] as const;
type Stepped = (typeof STEPPED)[number];
const SEND_THROTTLE_MS = 150;

const target = ref<Target>("current");
const kept = computed(() => props.state.keptEffects !== null);
const nextItem = computed(() => props.state.queue[props.state.index + 1]);
/** What the next song starts with when the host sets nothing for it. */
const unset = computed(() => withKeptClear(nextItem.value?.effects, props.state.keptEffects) ?? props.state.keptEffects);
const upcoming = computed(() => props.state.nextEffects ?? unset.value ?? NO_EFFECTS);
const drafts = reactive<Record<Target, PartyEffects>>({ current: { ...props.state.effects }, next: { ...upcoming.value } });
const draft = computed(() => drafts[target.value]);
const armed = computed(() => props.state.nextEffects !== null);
const open = ref(false);
const clearVideo = computed(() => draft.value.picture === "video" && !draft.value.blur && !draft.value.pixelate);
const isPicked = (picture: PartyPicture) => (picture === "video" ? clearVideo.value : draft.value.picture === picture);
const expanded = computed(() => props.unfolded || open.value);
const nextLabel = computed(() => nextEffectsLabel(props.state));
const nextHasOwn = computed(() => nextItem.value?.effectsFrom === "host");

// The server is the source of truth; follow it unless a change of the host's
// own is still on its way there.
const timers: Record<Target, ReturnType<typeof setTimeout> | null> = { current: null, next: null };
watch(() => props.state.effects, (effects) => {
  if (!timers.current) drafts.current = { ...effects };
});
watch(upcoming, (effects) => {
  if (!timers.next) drafts.next = { ...effects };
});

function send(to: Target) {
  timers[to] = null;
  const effects = { ...drafts[to] };
  // With effects kept for every song, or given by difficulty, a clear next song has to say so.
  emit("command", { type: "effects", target: to, effects: to === "next" && isPlain(effects) && !unset.value ? null : effects });
}

function update(patch: Partial<PartyEffects>) {
  const to = target.value;
  // On this song a pick changes what Random chose; for the next one it stands in for Random.
  const picks = "picture" in patch;
  drafts[to] = { ...(to === "next" && picks ? setRandom(drafts[to], false) : drafts[to]), ...patch };
  queueSend(to);
}

function toggleRandom() {
  const to = target.value;
  drafts[to] = setRandom(drafts[to], !drafts[to].random);
  queueSend(to);
}

function queueSend(to: Target) {
  timers[to] ??= setTimeout(() => send(to), SEND_THROTTLE_MS);
}

/** Sends what hides the picture as one pick, since each effect replaces the last. */
function hideWith({ blur, pixelate, picture }: PartyEffects) {
  update({ blur, pixelate, picture });
}

function setRow({ key }: Stepped, value: number) {
  hideWith(setStrength(draft.value, key, value));
}

function stepBy(row: Stepped, direction: 1 | -1) {
  setRow(row, stepEffect(draft.value, row.key, direction)[row.key]);
}

function toggle(row: Stepped) {
  setRow(row, draft.value[row.key] > 0 ? 0 : row.levels.at(-1)!);
}

function reset() {
  const to = target.value;
  if (timers[to]) clearTimeout(timers[to]);
  timers[to] = null;
  drafts[to] = { ...((to === "next" && nextItem.value?.effects) || NO_EFFECTS) };
  emit("command", { type: "effects", target: to, effects: null });
}

const titleIndex = computed(() => props.state.index + (target.value === "next" ? 1 : 0));
const titleSong = computed(() => (props.state.index >= 0 ? props.state.queue[titleIndex.value] ?? null : null));
const titleStatus = computed(() => (titleSong.value ? queueCensorStatus(titleSong.value) : null));

function cancelDrafts() {
  for (const to of ["current", "next"] as const) {
    if (timers[to]) clearTimeout(timers[to]);
    timers[to] = null;
  }
}
onBeforeUnmount(cancelDrafts);
watch(() => props.state.currentToken, () => {
  cancelDrafts();
  target.value = "current";
  drafts.current = { ...props.state.effects };
  drafts.next = { ...upcoming.value };
});
</script>

<template>
  <section class="effects" aria-labelledby="effects-title">
    <div class="effects-head">
      <h2 id="effects-title" class="effects-title">
        <button type="button" :aria-expanded="expanded" @click="open = !open">{{ expanded ? '▾' : '▸' }} Effects</button>
      </h2>
      <span class="effects-note" role="status">{{ effectNames(state.effects) }}</span>
      <div v-if="expanded" class="effects-tabs" role="tablist" aria-label="Apply effects to">
        <button type="button" role="tab" class="fx-pill" :class="{ active: target === 'current' }" :aria-selected="target === 'current'" @click="target = 'current'">
          This song
        </button>
        <button type="button" role="tab" class="fx-pill" :class="{ active: target === 'next' }" :aria-selected="target === 'next'" @click="target = 'next'">
          Next song<span v-if="armed" class="armed">Set</span>
        </button>
      </div>
    </div>
    <template v-if="expanded">
      <p v-if="nextLabel" class="effects-note" role="status">Next song: <strong>{{ nextLabel }}</strong></p>
      <p v-if="state.lightning" class="effects-note">A lightning round sets the screen itself. Only Mute applies until you stop it.</p>
      <p v-else-if="target === 'next' && nextHasOwn" class="effects-note">The next song has its own effects set in the queue. Those win over these.</p>

      <div class="fx-row">
        <button type="button" class="fx-pill fx-toggle" :class="{ on: draft.random }" :aria-pressed="draft.random === true" data-palette-target="effects-random" @click="toggleRandom">
          Random
        </button>
        <label class="fx-check" data-palette-target="effects-keep" title="Every song starts with these effects until you untick this. A change made under Next song lasts too. For one song only, use its own effects in the queue or Shift with a letter.">
          <input
            type="checkbox"
            :checked="kept"
            @change="emit('command', { type: 'effectsKeep', effects: ($event.target as HTMLInputElement).checked ? { ...draft } : null })"
          />
          Keep for every song
        </label>
        <button type="button" class="fx-pill" title="Clear these effects. This also turns off Keep for every song." @click="reset">Reset</button>
      </div>

      <div class="fx-strengths">
        <div v-for="row in STEPPED" :key="row.key" class="fx-stepper" :data-palette-target="`effects-${row.key}`">
          <button type="button" class="fx-pill fx-toggle" :class="{ on: draft[row.key] > 0 }" :aria-pressed="draft[row.key] > 0" @click="toggle(row)">
            {{ row.label }}
          </button>
          <button type="button" class="fx-pill fx-step" :disabled="draft[row.key] <= 0" :aria-label="`Less ${row.label}`" @click="stepBy(row, -1)">−</button>
          <span class="fx-pips" aria-hidden="true">
            <span v-for="n in row.levels.length - 1" :key="n" class="fx-pip" :class="{ lit: levelIndex(row.levels, draft[row.key]) >= n }" />
          </span>
          <button type="button" class="fx-pill fx-step" :disabled="levelIndex(row.levels, draft[row.key]) >= row.levels.length - 1" :aria-label="`More ${row.label}`" @click="stepBy(row, 1)">+</button>
        </div>
      </div>

      <div class="fx-row" role="radiogroup" aria-label="Picture">
        <button
          v-for="option in PICTURES"
          :key="option.value"
          type="button"
          role="radio"
          class="fx-pill"
          :class="{ active: isPicked(option.value) }"
          :aria-checked="isPicked(option.value)"
          @click="hideWith(setPicture(draft, option.value))"
        >
          {{ option.label }}
        </button>
      </div>
      <PartyBubbleSliders v-if="draft.picture === 'bubbles' || state.effects.picture === 'bubbles'" :state="state" @command="emit('command', $event)" />

      <div class="fx-row">
        <label class="fx-check" data-palette-target="effects-mute">
          <input type="checkbox" :checked="draft.muted" @change="update({ muted: ($event.target as HTMLInputElement).checked })" />
          Mute
        </label>
        <label class="fx-check">
          <input type="checkbox" :checked="draft.decay" @change="update({ decay: ($event.target as HTMLInputElement).checked })" />
          Clear over
        </label>
        <PartyNumberInput
          class="fx-seconds"
          min="5"
          max="120"
          :value="draft.decaySeconds"
          :disabled="!draft.decay"
          aria-label="Seconds to clear"
          @change="update({ decaySeconds: Number(($event.target as HTMLInputElement).value) || NO_EFFECTS.decaySeconds })"
        />
        <span class="fx-unit">seconds</span>
      </div>

      <div v-if="titleSong && titleStatus" class="fx-row">
        <button
          type="button"
          class="fx-pill"
          :disabled="!canScanTitles(state, titleIndex)"
          :title="target === 'next' ? 'Find and blur titles in the next song\'s video (C)' : 'Find and blur titles in this song\'s video'"
          @click="emit('command', { type: 'censorScan', index: titleIndex })"
        >
          Blur titles
        </button>
        <span class="fx-unit" role="status">{{ titleSong.kind === "video" ? titleStatus.label : "Audio only, nothing to blur" }}</span>
      </div>

    </template>
  </section>
</template>

<style scoped>
.effects {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.effects-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
}

.effects-title button {
  background: none;
  color: inherit;
  border: 0;
  padding: 0;
  font: inherit;
  cursor: pointer;
}

.effects-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.effects-tabs,
.fx-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.effects-note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.fx-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 2px 6px;
  min-height: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.fx-pill.active {
  border-color: var(--accent);
  color: var(--accent);
}

.fx-pill.on {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

.fx-pill:disabled {
  opacity: 0.45;
  cursor: default;
}

.armed {
  padding: 0 8px;
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 11px;
  line-height: 18px;
}

.fx-strengths {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 158px), 1fr));
  gap: 5px 10px;
}

.fx-stepper {
  display: flex;
  align-items: center;
  gap: 5px;
}

.fx-toggle {
  min-width: 4.5em;
}

.fx-step {
  width: 23px;
  padding: 0;
}

.fx-pips {
  display: flex;
  gap: 2px;
}

.fx-pip {
  width: 4px;
  height: 13px;
  border-radius: 3px;
  background: var(--border);
}

.fx-pip.lit {
  background: var(--accent);
}

.fx-check {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 700;
}

.fx-seconds {
  width: 64px;
  padding: 4px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 13px;
}

.fx-unit {
  color: var(--muted);
  font-size: 13px;
}
@media (pointer: coarse) {
  .fx-pill {
    min-height: 32px;
  }

  .fx-step {
    width: 32px;
  }
}
</style>
