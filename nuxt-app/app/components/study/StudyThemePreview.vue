<script setup lang="ts">
import { addCatalogSong } from "~/composables/useListenSongDownload";
import type { CardWithDetails } from "~/composables/useStudySession";
import type { ClipSource } from "~/utils/clipSource";
import { catalogListenTrack, libraryListenTrack, listenCard, type ListenCatalogSong, type ListenTrack } from "~/utils/listenRequests";
import type { PartyHistoryAdd } from "~/utils/partyThemeHistory";
import { previewSources } from "~/utils/themePreview";

// One row of the openings and endings, played under it, with Add and Download.
const props = defineProps<{ pick: PartyHistoryAdd }>();
// "resized" once the clip, or the reason there is none, takes its place.
const emit = defineEmits<{ library: [state: "saved" | "linked"]; resized: [] }>();

interface ThemeSong {
  settings: { audioOnly: boolean; clipSource: ClipSource; hasDownloadFolder: boolean };
  card?: CardWithDetails;
  song?: ListenCatalogSong;
  slotTakenBy?: string | null;
}

const VOLUME_STORAGE_KEY = "gaqSrs:playerVolume";
const found = ref<ThemeSong | null>(null);
const track = ref<ListenTrack | null>(null);
const error = ref<string | null>(null);
// Fixed once found, so adding or downloading does not restart what is playing.
const sources = ref<ReturnType<typeof previewSources>>([]);
const failed = ref(0);
const source = computed(() => sources.value[failed.value] ?? null);
const ready = ref(false);
watch(source, () => { ready.value = false; });
// A slow video can be left for the song alone.
const audioAt = computed(() => (source.value?.kind === "video" && !ready.value ? sources.value.findIndex((entry) => entry.kind === "audio") : -1));

const downloads = useListenSongDownload(
  computed(() => found.value?.settings.audioOnly ?? false),
  computed(() => found.value?.settings.clipSource ?? "both"),
);
const adding = ref(false);
const addError = ref<string | null>(null);
const busy = computed(() => adding.value || (track.value !== null && downloads.busy(track.value)));
const saved = computed(() => track.value?.kind === "library" && downloads.state(track.value) === "downloaded");
const problem = computed(() => addError.value ?? (track.value ? downloads.downloadError[track.value.key] : null) ?? null);
const progress = computed(() => {
  const key = track.value && downloads.progressKey(track.value);
  return formatDownloadProgress(key ? downloads.downloadProgress[key] : undefined);
});

let disposed = false;
onScopeDispose(() => { disposed = true; });

onMounted(async () => {
  const { aniListId, slot, song, exactSlot } = props.pick;
  try {
    const reply = await $fetch<ThemeSong>("/api/theme-history/song", { method: "POST", body: { aniListId, slot, song, exactSlot } });
    if (disposed) return;
    found.value = reply;
    track.value = reply.card ? libraryListenTrack(reply.card) : catalogListenTrack(reply.song!);
    const clips = listenCard({ entryId: 1, origin: "request", track: track.value });
    sources.value = previewSources(clips, reply.settings.audioOnly, reply.settings.clipSource);
  } catch (failure) {
    error.value = extractErrorMessage(failure, "Couldn't find a clip for this song.");
  }
  if (!disposed) emit("resized");
});

function setVolume(event: Event) {
  const player = event.target as HTMLMediaElement;
  try {
    const stored = Number(localStorage.getItem(VOLUME_STORAGE_KEY) ?? 1);
    if (stored >= 0 && stored <= 1) player.volume = stored;
  } catch {
    // Storage can be unavailable; full volume then.
  }
}

function keep(card: CardWithDetails) {
  track.value = libraryListenTrack(card);
  emit("library", card.localVideoPath || card.localAudioPath ? "saved" : "linked");
}

async function add() {
  if (track.value?.kind !== "catalog" || busy.value) return;
  adding.value = true;
  addError.value = null;
  try {
    keep(await addCatalogSong(track.value.song));
  } catch (failure) {
    addError.value = extractErrorMessage(failure, "Couldn't add the song to your library.");
  } finally {
    adding.value = false;
  }
}

async function download() {
  if (!track.value) return;
  addError.value = null;
  const before = track.value.key;
  const card = await downloads.download(track.value);
  if (!card) return;
  addError.value = downloads.downloadError[before] ?? null;
  keep(card);
}
</script>

<template>
  <div class="preview">
    <p v-if="error" class="preview-note preview-error" role="alert">{{ error }}</p>
    <p v-else-if="!track" class="preview-note" role="status">Finding the clip...</p>
    <template v-else>
      <video
        v-if="source?.kind === 'video'"
        :key="source.url"
        :src="source.url"
        controls
        autoplay
        playsinline
        @loadedmetadata="setVolume"
        @canplay="ready = true"
        @error="failed += 1"
      />
      <audio v-else-if="source" :key="source.url" :src="source.url" controls autoplay @loadedmetadata="setVolume" @error="failed += 1" />
      <p v-else class="preview-note preview-error" role="alert">This clip couldn't be played.</p>

      <p v-if="found?.slotTakenBy && track.kind === 'catalog'" class="preview-note">
        Can't be added: your library already has "{{ found.slotTakenBy }}" as {{ formatThemeSlotLabel(pick.slot) }} of this show.
      </p>
      <div v-else class="preview-actions">
        <button v-if="audioAt >= 0" type="button" @click="failed = audioAt">Audio only</button>
        <button v-if="track.kind === 'catalog'" type="button" :disabled="busy" @click="add">{{ adding ? "Adding..." : "Add to library" }}</button>
        <span v-else class="preview-note">{{ saved ? "In your library, downloaded" : "In your library" }}</span>
        <button v-if="!saved && found?.settings.hasDownloadFolder && downloads.state(track)" type="button" :disabled="busy" @click="download">
          {{ busy && !adding ? progress : track.kind === "catalog" ? "Add and download" : "Download" }}
        </button>
      </div>
      <p v-if="problem" class="preview-note preview-error" role="alert">{{ problem }}</p>
    </template>
  </div>
</template>

<style scoped>
.preview {
  flex-basis: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 0 10px;
  cursor: default;
}

.preview video {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: 42vh;
  border-radius: var(--radius-sm);
  background: var(--record-groove);
}

.preview audio {
  width: 100%;
}

.preview-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.preview-actions button {
  padding: 6px 16px;
  border: 1px solid var(--accent-secondary);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent-secondary);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}

.preview-actions button:disabled {
  opacity: 0.6;
  cursor: default;
}

.preview .preview-note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.preview .preview-error {
  color: var(--fail);
}
</style>
