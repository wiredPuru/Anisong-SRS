<script setup lang="ts">
import {
  formatLyricsLength,
  formatLyricsOffset,
  stepLyricsOffset,
  type LyricsReply,
  type LyricsVersionsReply,
} from "~/utils/listenLyrics";

const props = defineProps<{
  reply: LyricsReply;
  songTitle: string;
  clipDurationSec: number | null;
}>();
const emit = defineEmits<{ close: []; update: [LyricsReply] }>();

const versions = shallowRef<LyricsVersionsReply | null>(null);
const listLoading = ref(true);
const listFailed = ref(false);
const saving = ref<number | "none" | null>(null);
const saveError = ref<string | null>(null);

async function loadVersions() {
  listLoading.value = true;
  listFailed.value = false;
  try {
    const query: Record<string, string> = { songId: String(props.reply.songId) };
    if (props.clipDurationSec !== null) query.duration = props.clipDurationSec.toFixed(2);
    versions.value = await $fetch<LyricsVersionsReply>("/api/lyrics/versions", { query });
  } catch {
    listFailed.value = true;
  } finally {
    listLoading.value = false;
  }
}

async function choose(lrclibId: number | null) {
  if (saving.value !== null) return;
  saving.value = lrclibId ?? "none";
  saveError.value = null;
  try {
    const next = await $fetch<LyricsReply>("/api/lyrics", {
      method: "PUT",
      body: { songId: props.reply.songId, lrclibId },
    });
    emit("update", next);
  } catch (err) {
    saveError.value = extractErrorMessage(err, "Couldn't save that version.");
  } finally {
    saving.value = null;
  }
}

const listMessage = computed(() => {
  if (listLoading.value) return null;
  if (listFailed.value || versions.value?.status === "unavailable") return "Couldn't reach LRCLIB.";
  if (versions.value?.status === "offline") return "Choosing a version needs online mode.";
  if (versions.value && versions.value.versions.length === 0) return "LRCLIB has no other versions.";
  return null;
});
const canRetryList = computed(() => listFailed.value || versions.value?.status === "unavailable");

const OFFSET_SAVE_DELAY_MS = 400;
const savedOffset = ref(props.reply.offsetMs);
const offsetError = ref<string | null>(null);
let offsetTimer: ReturnType<typeof setTimeout> | null = null;
// Choosing a version resets its timing on the server, so the saved value follows it.
watch(
  () => props.reply.lrclibId,
  () => {
    savedOffset.value = props.reply.offsetMs;
  },
);

async function saveOffset() {
  offsetTimer = null;
  const { songId, offsetMs } = props.reply;
  if (offsetMs === savedOffset.value) return;
  try {
    const next = await $fetch<LyricsReply>("/api/lyrics/offset", { method: "PUT", body: { songId, offsetMs } });
    savedOffset.value = next.offsetMs;
  } catch (err) {
    offsetError.value = extractErrorMessage(err, "Couldn't save the timing.");
    emit("update", { ...props.reply, songId, offsetMs: savedOffset.value });
  }
}

// Applied at once so the band moves while the song plays; saved once the clicks stop.
function shiftTo(offsetMs: number) {
  offsetError.value = null;
  emit("update", { ...props.reply, offsetMs });
  if (offsetTimer !== null) clearTimeout(offsetTimer);
  offsetTimer = setTimeout(() => void saveOffset(), OFFSET_SAVE_DELAY_MS);
}

const { isTypingTarget } = useHotkeyGuard();
function onKeydown(event: KeyboardEvent) {
  if (isTypingTarget(event)) return;
  if (event.key === "Escape") emit("close");
}

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  void loadVersions();
});
onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown);
  // Closing right after a click still keeps that click.
  if (offsetTimer !== null) {
    clearTimeout(offsetTimer);
    void saveOffset();
  }
});
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click.self="emit('close')">
      <div class="panel" role="dialog" aria-modal="true" aria-labelledby="lyrics-fix-title">
        <button type="button" class="close-btn" aria-label="Close" @click="emit('close')">✕</button>
        <h2 id="lyrics-fix-title" class="title">Fix lyrics</h2>
        <p class="song">{{ songTitle }}</p>

        <section v-if="reply.status === 'synced'" class="timing" aria-label="Timing">
          <h3 class="section-title">Timing</h3>
          <div class="timing-row">
            <button type="button" class="small-btn" @click="shiftTo(stepLyricsOffset(reply.offsetMs, -1))">Earlier 0.5s</button>
            <output class="offset" aria-live="polite">{{ formatLyricsOffset(reply.offsetMs) }}</output>
            <button type="button" class="small-btn" @click="shiftTo(stepLyricsOffset(reply.offsetMs, 1))">Later 0.5s</button>
            <button type="button" class="small-btn" :disabled="reply.offsetMs === 0" @click="shiftTo(0)">Reset</button>
          </div>
          <p class="timing-hint">Later if the lines show before they're sung, earlier if they lag.</p>
          <p v-if="offsetError" class="error" role="alert">{{ offsetError }}</p>
        </section>

        <section class="versions" aria-label="Versions">
          <h3 class="section-title">Versions</h3>
          <ActivityStatus v-if="listLoading" label="Searching LRCLIB" />
          <p v-else-if="listMessage" class="list-message">
            {{ listMessage }}
            <button v-if="canRetryList" type="button" class="small-btn" @click="loadVersions">Retry</button>
          </p>
          <ol v-else-if="versions" class="version-list">
            <li v-for="version in versions.versions" :key="version.lrclibId">
              <button
                type="button"
                class="version"
                :class="{ current: version.lrclibId === reply.lrclibId }"
                :aria-pressed="version.lrclibId === reply.lrclibId"
                :disabled="saving !== null"
                @click="choose(version.lrclibId)"
              >
                <span class="version-name">
                  <span class="track" lang="ja">{{ version.trackName }}</span>
                  <span class="artist">{{ version.artistName }}</span>
                </span>
                <span class="tags">
                  <span class="tag">{{ formatLyricsLength(version.durationSec) }}</span>
                  <span class="tag">{{ version.synced ? "Synced" : "Plain" }}</span>
                  <span class="tag">{{ version.japanese ? "Japanese" : "Romaji only" }}</span>
                  <span v-if="!version.titleMatch" class="tag warn">Title differs</span>
                  <span v-if="version.lrclibId === reply.lrclibId" class="tag in-use">In use</span>
                  <span v-else-if="saving === version.lrclibId" class="tag">Saving...</span>
                </span>
              </button>
            </li>
          </ol>
          <button
            type="button"
            class="small-btn none-btn"
            :disabled="saving !== null || reply.status === 'none'"
            @click="choose(null)"
          >
            {{ reply.status === "none" ? "No lyrics in use" : "No lyrics for this song" }}
          </button>
          <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
        </section>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  background: var(--scrim);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  z-index: var(--z-modal);
}

.panel {
  position: relative;
  width: 100%;
  max-width: 560px;
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 28px;
  border-radius: calc(var(--radius) + 8px);
  background: var(--bg);
  border: 2px solid var(--outline);
  box-shadow: var(--shadow-soft);
  overflow: hidden;
}

.close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-size: 16px;
  cursor: pointer;
}

.title {
  margin: 0;
  padding-right: 36px;
  font-size: 18px;
  font-weight: 800;
  color: var(--text);
}

.song {
  margin: -8px 0 0;
  color: var(--muted);
}

.section-title {
  margin: 0;
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--faint);
}

.timing {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.timing-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.offset {
  min-width: 4.5em;
  text-align: center;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: var(--text);
}

.timing-hint {
  margin: 0;
  font-size: 0.8rem;
  color: var(--muted);
}

.versions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.version-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  max-height: 46vh;
}

.version {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.version:hover:not(:disabled) {
  border-color: var(--accent);
}

.version.current {
  border-color: var(--accent);
  background: var(--surface-raised);
}

.version:disabled {
  cursor: default;
}

.version-name {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.track,
.artist {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.artist {
  font-size: 0.8rem;
  color: var(--muted);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
  flex: none;
  max-width: 60%;
}

.tag {
  padding: 1px 8px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  font-size: 0.72rem;
  color: var(--muted);
  white-space: nowrap;
}

.tag.warn {
  border-color: var(--fail);
  color: var(--fail);
}

.tag.in-use {
  border-color: var(--accent);
  color: var(--accent);
}

.list-message {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
}

.small-btn {
  padding: 4px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

.small-btn:hover:not(:disabled) {
  border-color: var(--accent);
}

.small-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.none-btn {
  align-self: flex-start;
}

.error {
  margin: 0;
  color: var(--fail);
}
</style>
