<script setup lang="ts">
import type { useDiscoverKeep } from "~/composables/useDiscoverKeep";
import type { ClipSource } from "~/utils/clipSource";
import type { DiscoverHistorySong, DiscoverSong } from "~/utils/discover";
import { catalogListenTrack, listenTrackUnavailableReason } from "~/utils/listenRequests";
import { formatThemeSlotLabel } from "~/utils/themeSlotAnswer";

const props = defineProps<{
  keep: ReturnType<typeof useDiscoverKeep>;
  current: DiscoverSong | null;
  /** The song playing has not been revealed, so it is listed without its name. */
  hideCurrent: boolean;
  clipSource: ClipSource;
  offline: boolean;
}>();
const emit = defineEmits<{ play: [song: DiscoverSong]; close: [] }>();

const PAGE = 50;
const target = props.keep.target;
const tab = ref<"played" | "dismissed">("played");
const history = ref<{ played: DiscoverHistorySong[]; dismissed: DiscoverHistorySong[] } | null>(null);
const error = ref<string | null>(null);
const shown = ref(PAGE);
const panel = ref<HTMLElement | null>(null);
let token = 0;

async function load() {
  const mine = ++token;
  error.value = null;
  try {
    const found = await $fetch<{ played: DiscoverHistorySong[]; dismissed: DiscoverHistorySong[] }>("/api/listen/discover/history");
    if (mine !== token) return;
    for (const row of [...found.dismissed, ...found.played]) props.keep.learn(row.song, row);
    history.value = found;
  } catch (err) {
    if (mine === token) error.value = extractErrorMessage(err, "Couldn't load what you played.");
  }
}

const TABS = [["played", "Recently played"], ["dismissed", "Not interested"]] as const;
// Songs marked or taken back here stay listed until the window is opened again, so a slip can be undone.
const rows = computed(() => (history.value?.[tab.value] ?? []).slice(0, shown.value).map(({ song }) => {
  const playing = song.annSongId === props.current?.annSongId;
  return {
    song,
    playing,
    hidden: playing && props.hideCurrent,
    state: props.keep.states[song.annSongId]!,
    addLabel: props.keep.addLabel(song),
    reason: listenTrackUnavailableReason(catalogListenTrack(song), props.clipSource),
  };
}));
const more = computed(() => (history.value?.[tab.value].length ?? 0) > shown.value);

function open(next: "played" | "dismissed") {
  tab.value = next;
  shown.value = PAGE;
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
    emit("close");
  } else if (event.key === "Tab" && panel.value) {
    const targets = [...panel.value.querySelectorAll<HTMLElement>("button:not(:disabled), select:not(:disabled), input, a[href]")];
    const first = targets[0], last = targets.at(-1);
    const inside = panel.value.contains(document.activeElement);
    if (event.shiftKey ? !inside || document.activeElement === first || document.activeElement === panel.value : !inside || document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
}

let opener: Element | null = null;
onMounted(() => {
  opener = document.activeElement;
  panel.value?.focus();
  window.addEventListener("keydown", onKeydown, true);
  void load();
});
onUnmounted(() => {
  token += 1;
  window.removeEventListener("keydown", onKeydown, true);
  if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
});
// The song that just started joins the list.
watch(() => props.current?.annSongId, () => void load());
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click.self="emit('close')">
      <section ref="panel" class="panel" role="dialog" aria-modal="true" aria-labelledby="discover-history-title" tabindex="-1">
        <header>
          <h2 id="discover-history-title">Songs you discovered</h2>
          <button type="button" class="close-btn" aria-label="Close" @click="emit('close')">&times;</button>
        </header>
        <div class="controls">
          <div class="tabs" role="group" aria-label="Which songs">
            <button v-for="[id, label] in TABS" :key="id" type="button" :class="{ on: tab === id }" :aria-pressed="tab === id" @click="open(id)">{{ label }}</button>
          </div>
          <DeckTargetPicker v-model="target" label="Add to deck" />
        </div>
        <OfflineNotice v-if="offline" message="Playing and adding these songs needs online mode." />
        <p v-if="error" class="line failed" role="alert">{{ error }} <button type="button" @click="load">Retry</button></p>
        <p v-else-if="!history" class="line" role="status">Loading...</p>
        <p v-else-if="!rows.length" class="line">
          {{ tab === "played" ? "Songs show up here once Discover has played them." : "Songs you mark Not interested show up here, so you can take them back." }}
        </p>
        <div v-if="rows.length" class="list">
          <ul>
            <li v-for="row in rows" :key="row.song.annSongId">
              <div class="copy">
                <template v-if="row.hidden">
                  <strong>Playing now</strong>
                  <span>Its name shows once you reveal it.</span>
                </template>
                <template v-else>
                  <strong>{{ row.song.songTitle ?? "Unknown song" }}</strong>
                  <span>{{ row.song.artistName ?? "Unknown artist" }}</span>
                  <span>{{ row.song.animeTitleRomaji }} &middot; {{ formatThemeSlotLabel(row.song.themeSlot) }}</span>
                  <span v-if="row.playing" class="playing">Playing</span>
                </template>
                <span v-if="row.reason" class="failed">{{ row.reason }}</span>
                <span v-if="row.state.message" :class="{ failed: row.state.message.failed }" role="status">{{ row.state.message.text }}</span>
              </div>
              <div class="actions">
                <button v-if="!row.playing" type="button" :disabled="offline || Boolean(row.reason)" @click="emit('play', row.song)">Play again</button>
                <button type="button" :disabled="!row.addLabel || row.state.busy || offline" @click="keep.add(row.song)">{{ row.addLabel ?? "In library" }}</button>
                <button type="button" :disabled="row.state.busy" @click="keep.setDismissed(row.song, !row.state.dismissed)">{{ row.state.dismissed ? "Take back" : "Not interested" }}</button>
              </div>
            </li>
          </ul>
          <button v-if="more" type="button" class="more" @click="shown += PAGE">Show more</button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: var(--z-above-immersive); display: grid; place-items: center; padding: 1rem; background: var(--scrim); }
.panel { display: flex; flex-direction: column; gap: 0.75rem; width: min(52rem, 100%); max-height: 90dvh; padding: 1.5rem; border: 1px solid var(--outline); border-radius: var(--radius); background: var(--bg); color: var(--text); box-shadow: var(--shadow-soft); outline: none; }
header, .controls { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem; }
h2, p { margin: 0; }
h2 { font-family: var(--font-display); font-size: 1.4rem; }
.tabs { display: flex; gap: 0.4rem; }
.tabs .on { border-color: var(--accent); color: var(--accent); }
.line, .copy span { color: var(--muted); font-size: 0.85rem; }
.list { min-height: 0; overflow: auto; overscroll-behavior: contain; }
ul { list-style: none; margin: 0; padding: 0; }
li { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.8rem 0; border-top: 1px solid var(--border); }
.copy { display: grid; gap: 0.15rem; min-width: 0; overflow-wrap: anywhere; }
.copy .playing { color: var(--pass); }
.line.failed, .copy .failed { color: var(--fail); }
.actions { display: flex; flex: none; gap: 0.4rem; }
button { padding: 0.5rem 0.8rem; border: 1px solid var(--border); border-radius: var(--radius-pill); background: var(--surface-raised); color: var(--text); font: 700 0.8rem var(--font-sans); cursor: pointer; }
button:disabled { opacity: 0.5; cursor: default; }
.close-btn { font-size: 1.2rem; line-height: 1; }
.more { margin-top: 0.5rem; }
@media (max-width: 640px) {
  .panel { padding: 1rem; }
  li { flex-direction: column; align-items: stretch; gap: 0.5rem; }
  .actions { flex-wrap: wrap; }
}
</style>
