<script setup lang="ts">
import {
  formatLyricsLength,
  formatLyricsOffset,
  stepLyricsOffset,
  type LyricsReply,
  type LyricsVersion,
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
const saving = ref<string | null>(null);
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

type LrclibVersion = Extract<LyricsVersion, { source: "lrclib" }>;
type KaramoeVersion = Extract<LyricsVersion, { source: "karamoe" }>;
type Choice = { lrclibId: number | null } | { karamoeKid: string };

function choiceKey(choice: Choice): string {
  if ("karamoeKid" in choice) return `karamoe:${choice.karamoeKid}`;
  return choice.lrclibId === null ? "none" : `lrclib:${choice.lrclibId}`;
}

async function choose(choice: Choice) {
  if (saving.value !== null) return;
  saving.value = choiceKey(choice);
  saveError.value = null;
  try {
    const next = await $fetch<LyricsReply>("/api/lyrics", {
      method: "PUT",
      body: { songId: props.reply.songId, ...choice },
    });
    emit("update", next);
  } catch (err) {
    saveError.value = extractErrorMessage(err, "Couldn't save that version.");
  } finally {
    saving.value = null;
  }
}

const karamoeVersions = computed(() =>
  (versions.value?.versions ?? []).filter((version): version is KaramoeVersion => version.source === "karamoe"),
);
const lrclibVersions = computed(() =>
  (versions.value?.versions ?? []).filter((version): version is LrclibVersion => version.source === "lrclib"),
);

function isKaramoeInUse(version: KaramoeVersion): boolean {
  return props.reply.source === "karamoe" && version.karamoeKid === props.reply.karamoeKid;
}
function isLrclibInUse(version: LrclibVersion): boolean {
  return props.reply.source === "lrclib" && version.lrclibId === props.reply.lrclibId;
}

const bothOffline = computed(() => versions.value?.karamoeStatus === "offline" && versions.value.lrclibStatus === "offline");

function groupMessage(source: "karamoe" | "lrclib"): string | null {
  const reply = versions.value;
  if (!reply || bothOffline.value) return null;
  const status = source === "karamoe" ? reply.karamoeStatus : reply.lrclibStatus;
  if (status === "unavailable") return source === "karamoe" ? "Couldn't reach kara.moe." : "Couldn't reach LRCLIB.";
  if (status === "offline") return "Choosing a version needs online mode.";
  const empty = source === "karamoe" ? karamoeVersions.value.length === 0 : lrclibVersions.value.length === 0;
  if (empty) return source === "karamoe" ? "kara.moe has no karaoke for this show." : "LRCLIB has no other versions.";
  return null;
}
const karamoeMessage = computed(() => groupMessage("karamoe"));
const lrclibMessage = computed(() => groupMessage("lrclib"));

const OFFSET_SAVE_DELAY_MS = 400;
const savedOffset = ref(props.reply.offsetMs);
const offsetError = ref<string | null>(null);
let offsetTimer: ReturnType<typeof setTimeout> | null = null;
// Choosing a version resets its timing on the server, so the saved value follows it.
watch(
  [() => props.reply.source, () => props.reply.lrclibId, () => props.reply.karamoeKid],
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
          <ActivityStatus v-if="listLoading" label="Searching lyrics" />
          <p v-else-if="listFailed" class="list-message">
            Couldn't load versions.
            <button type="button" class="small-btn" @click="loadVersions">Retry</button>
          </p>
          <p v-else-if="bothOffline" class="list-message">Choosing a version needs online mode.</p>
          <div v-else-if="versions" class="version-groups">
            <div class="group">
              <h4 class="group-title">Karaoke (kara.moe)</h4>
              <p class="credit">Karaoke Mugen base, ODbL 1.0</p>
              <p v-if="karamoeMessage" class="list-message">
                {{ karamoeMessage }}
                <button v-if="versions.karamoeStatus === 'unavailable'" type="button" class="small-btn" @click="loadVersions">Retry</button>
              </p>
              <ol v-else class="version-list">
                <li v-for="version in karamoeVersions" :key="version.karamoeKid">
                  <button
                    type="button"
                    class="version"
                    :class="{ current: isKaramoeInUse(version) }"
                    :aria-pressed="isKaramoeInUse(version)"
                    :disabled="saving !== null"
                    @click="choose({ karamoeKid: version.karamoeKid })"
                  >
                    <span class="version-name">
                      <span class="track" lang="ja">{{ version.trackName }}</span>
                      <span v-if="version.artistName" class="artist">{{ version.artistName }}</span>
                    </span>
                    <span class="tags">
                      <span class="tag">{{ formatLyricsLength(version.durationSec) }}</span>
                      <span class="tag">Syllable timed</span>
                      <span class="tag">Romaji only</span>
                      <span v-if="!version.titleMatch" class="tag warn">Title differs</span>
                      <span v-if="isKaramoeInUse(version)" class="tag in-use">In use</span>
                      <span v-else-if="saving === `karamoe:${version.karamoeKid}`" class="tag">Saving...</span>
                    </span>
                  </button>
                </li>
              </ol>
            </div>
            <div class="group">
              <h4 class="group-title">LRCLIB</h4>
              <p v-if="lrclibMessage" class="list-message">
                {{ lrclibMessage }}
                <button v-if="versions.lrclibStatus === 'unavailable'" type="button" class="small-btn" @click="loadVersions">Retry</button>
              </p>
              <ol v-else class="version-list">
                <li v-for="version in lrclibVersions" :key="version.lrclibId">
                  <button
                    type="button"
                    class="version"
                    :class="{ current: isLrclibInUse(version) }"
                    :aria-pressed="isLrclibInUse(version)"
                    :disabled="saving !== null"
                    @click="choose({ lrclibId: version.lrclibId })"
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
                      <span v-if="isLrclibInUse(version)" class="tag in-use">In use</span>
                      <span v-else-if="saving === `lrclib:${version.lrclibId}`" class="tag">Saving...</span>
                    </span>
                  </button>
                </li>
              </ol>
            </div>
          </div>
          <button
            type="button"
            class="small-btn none-btn"
            :disabled="saving !== null || reply.status === 'none'"
            @click="choose({ lrclibId: null })"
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

.version-groups {
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  max-height: 46vh;
  min-height: 0;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.group-title {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text);
}

.credit {
  margin: -4px 0 0;
  font-size: 0.72rem;
  color: var(--faint);
}

.version-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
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
