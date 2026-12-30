<script setup lang="ts">
import type { PartyHistoryShow, PartyHistoryTheme } from "~/composables/usePartyDisplay";
import { historyRowKey } from "~/utils/partyThemeHistory";

// Every opening and ending of the show and its other seasons: party mode's
// list, inside the Details card and in its own popup.
const props = defineProps<{
  aniListId: number;
  animeTitle: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
  // The list would name the answer, so it is not even fetched until then.
  hidden?: boolean;
  // In Details: a short box with a button that opens the popup.
  compact?: boolean;
  // The row the popup opens on, when one was clicked in Details.
  startRow?: string | null;
}>();
const emit = defineEmits<{ expand: [row: string | null]; previewing: [on: boolean] }>();

const openRow = ref(props.startRow ?? null);
watch(openRow, (row) => emit("previewing", row !== null));

function onOpen(row: string) {
  if (props.compact) emit("expand", row);
  else openRow.value = openRow.value === row ? null : row;
}

const pickOf = (show: PartyHistoryShow, theme: PartyHistoryTheme) =>
  ({ aniListId: show.aniListId!, slot: theme.slot, song: theme.song, version: null, exactSlot: theme.slotMatters });

const { offlineMode } = useNetworkMode();
const reply = ref<{ shows: PartyHistoryShow[]; complete: boolean } | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const requests = createLatestRequest();
const boxRef = ref<HTMLElement | null>(null);

async function load(again = false) {
  const isCurrent = requests.start();
  reply.value = null;
  error.value = null;
  loading.value = !props.hidden;
  if (props.hidden) return;
  const { aniListId, animeTitle, songTitle, artistName, themeSlot } = props;
  try {
    const found = await $fetch<{ shows: PartyHistoryShow[]; complete: boolean }>("/api/theme-history", { query: { aniListId, animeTitle, songTitle, artistName, themeSlot, ...(again ? { again: "1" } : {}) } });
    if (!isCurrent()) return;
    reply.value = found;
    // The row clicked in Details, unless it is gone from the list since.
    if (openRow.value && !found.shows.some((show) => show.themes.some((theme) => historyRowKey(show, theme) === openRow.value))) openRow.value = null;
    if (openRow.value) emit("previewing", true);
    void nextTick(showRow);
  } catch (failure) {
    if (isCurrent()) error.value = extractErrorMessage(failure, "Couldn't load the openings and endings.");
  } finally {
    if (isCurrent()) loading.value = false;
  }
}

// A long show can have the song far down the list. Only the list's own
// box scrolls, so the card and the page stay put.
function showRow() {
  const box = boxRef.value;
  const row = box?.querySelector<HTMLElement>(".history-row:has(.history-detail)") ?? box?.querySelector<HTMLElement>(".history-row.playing");
  if (!row || !box) return;
  const below = row.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
  if (below > 0) box.scrollTop += below + box.clientHeight / 2;
}

// A player opening at the bottom edge would be out of sight.
async function showOpened() {
  if (props.compact || !openRow.value) return;
  await nextTick();
  boxRef.value?.querySelector(".history-detail")?.scrollIntoView({ block: "nearest" });
}

watch(() => [props.aniListId, props.songTitle, props.themeSlot, props.hidden], () => load(), { immediate: true });
onScopeDispose(requests.invalidate);
</script>

<template>
  <section class="themes" :class="{ compact }">
    <div class="themes-head">
      <h2 class="themes-heading">Openings and endings</h2>
      <button v-if="compact && !hidden" type="button" class="themes-expand" @click="emit('expand', null)">Open larger</button>
    </div>
    <p v-if="hidden" class="themes-note">Shown once the answer is revealed.</p>
    <p v-else-if="loading" class="themes-note" role="status">Looking up this show's openings and endings...</p>
    <p v-else-if="error" class="themes-note themes-error" role="alert">{{ error }} <button type="button" class="themes-retry" @click="load(true)">Try again</button></p>
    <template v-else-if="reply">
      <p v-if="offlineMode" class="themes-note">Offline: only songs in your library are listed.</p>
      <p v-else-if="!reply.complete" class="themes-note">
        Some songs may be missing, since a site didn't answer. <button type="button" class="themes-retry" @click="load(true)">Try again</button>
      </p>
      <div ref="boxRef" class="themes-box" tabindex="0" aria-label="Openings and endings list">
        <PartyThemeHistory :shows="reply.shows" openable :open-row="compact ? null : openRow" @open="onOpen">
          <template #row="{ show, theme }">
            <StudyThemePreview :pick="pickOf(show, theme)" @library="theme.library = $event" @vue:mounted="showOpened" @resized="showOpened" />
          </template>
        </PartyThemeHistory>
      </div>
    </template>
  </section>
</template>

<style scoped>
.themes {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  --history-size: 15px;
}

.themes.compact {
  min-height: auto;
  flex: none;
  --history-size: 14px;
}

.themes-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.themes-box {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.themes.compact .themes-box {
  flex: none;
  max-height: 240px;
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.themes-heading {
  margin: 0;
  font: 400 20px var(--font-display);
}

.themes.compact .themes-heading {
  font-size: 16px;
}

.themes-note {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.themes-error {
  color: var(--fail);
}

.themes-retry,
.themes-expand {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
