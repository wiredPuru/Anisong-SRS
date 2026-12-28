<script setup lang="ts">
import { videoLength, videoSize } from "~/utils/partyVideoList";
import { readLabel } from "~/utils/partyAnswerKey";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: []; openSetList: [id: number] }>();

interface SavedVideo {
  id: string;
  title: string;
  channel: string;
  duration: number;
  addedAt: number;
  sizeBytes: number;
  /** How many answers its key holds, or null without one. */
  answers: number | null;
}
interface VideoJob {
  id: string;
  title: string | null;
  percent: number;
  error: string | null;
  setList: boolean;
}
interface VideoRead {
  id: string;
  setList: boolean;
  step: "waiting" | "reading" | "matching";
  percent: number;
  error: string | null;
  result: { setListId: number; name: string; found: number; missing: number } | null;
}
interface VideoList {
  videos: SavedVideo[];
  jobs: VideoJob[];
  reads: VideoRead[];
}

const POLL_MS = 1000;
const videos = ref<SavedVideo[]>([]);
const jobs = ref<VideoJob[]>([]);
const reads = ref<VideoRead[]>([]);
const loaded = ref(false);
const link = ref("");
const busy = ref(false);
const note = ref<string | null>(null);
const error = ref<string | null>(null);
const confirming = ref<string | null>(null);
const working = computed(() => jobs.value.some((job) => !job.error) || reads.value.some((read) => !read.error && !read.result));
const readOf = (id: string) => reads.value.find((read) => read.id === id);

function show(list: VideoList) {
  videos.value = list.videos;
  jobs.value = list.jobs;
  reads.value = list.reads;
  loaded.value = true;
}

let timer: ReturnType<typeof setTimeout> | undefined;
async function refresh() {
  clearTimeout(timer);
  try {
    show(await $fetch<VideoList>("/api/party/host/videos"));
  } catch (err) {
    if (!loaded.value) error.value = extractErrorMessage(err, "Couldn't load your videos.");
  }
  // Only while something is under way, and only while anyone is looking.
  if (props.open && working.value) timer = setTimeout(refresh, POLL_MS);
}

watch(() => props.open, (open) => {
  clearTimeout(timer);
  if (!open) return;
  note.value = error.value = confirming.value = null;
  void refresh();
});
onBeforeUnmount(() => clearTimeout(timer));

async function act(work: () => Promise<string | null>) {
  if (busy.value) return;
  busy.value = true;
  note.value = error.value = null;
  try {
    note.value = await work();
  } catch (err) {
    error.value = extractErrorMessage(err, "That didn't go through.");
  } finally {
    busy.value = false;
  }
  await refresh();
}

const save = (setList: boolean) =>
  act(async () => {
    const { alreadySaved } = await $fetch<{ alreadySaved: boolean }>("/api/party/host/videos", { method: "POST", body: { url: link.value, setList } });
    link.value = "";
    return alreadySaved && !setList ? "You already have that one." : null;
  });

const makeSetList = (id: string) =>
  act(async () => {
    await $fetch("/api/party/host/videos/set-list", { method: "POST", body: { id } });
    return null;
  });

const readAnswers = (id: string) =>
  act(async () => {
    await $fetch("/api/party/host/videos/answers", { method: "POST", body: { id } });
    return null;
  });

const dropRead = (id: string) =>
  act(async () => {
    await $fetch("/api/party/host/videos/set-list", { method: "DELETE", body: { id } });
    return null;
  });

const outcome = ({ found, missing }: { found: number; missing: number }) =>
  missing ? `Found ${found} of ${found + missing} songs. Open it to look up the other ${missing}.` : `Found all ${found} songs.`;

const queue = (video: SavedVideo, when: "now" | "end") =>
  act(async () => {
    const { queued } = await $fetch<{ queued: boolean }>("/api/party/host/videos/queue", { method: "POST", body: { id: video.id, when } });
    if (!queued) return "That one is already playing.";
    if (when === "now") emit("close");
    return when === "now" ? null : `"${video.title}" is at the end of the queue.`;
  });

const remove = (id: string) =>
  act(async () => {
    await $fetch("/api/party/host/videos", { method: "DELETE", body: { id } });
    confirming.value = null;
    return null;
  });
</script>

<template>
  <PartyHostDialog :open="open" title="YouTube videos" wide @close="emit('close')">
    <form class="vp-form" @submit.prevent="save(false)">
      <label class="vp-label" for="video-link">Paste a YouTube link</label>
      <div class="vp-row">
        <input id="video-link" v-model="link" class="vp-input" type="text" inputmode="url" autocomplete="off" placeholder="https://www.youtube.com/watch?v=..." />
        <button type="submit" class="vp-btn primary" :disabled="busy || !link.trim()">Save video</button>
        <button type="button" class="vp-btn" :disabled="busy || !link.trim()" @click="save(true)">Make a set list</button>
      </div>
      <p class="vp-hint">It downloads to this computer, then plays on the display like any other song. You give the points.</p>
      <p class="vp-hint">Once it is saved, Claude reads the answers it shows, so you get a private answer key while it plays. That uses some of your Claude allowance, once per video.</p>
      <p class="vp-hint">"Make a set list" also finds those songs, so you can play them as a normal game.</p>
    </form>

    <p v-if="error" class="vp-error" role="alert">{{ error }}</p>
    <p v-if="note" class="vp-hint" role="status">{{ note }}</p>

    <ul v-if="jobs.length" class="vp-list">
      <li v-for="job in jobs" :key="job.id" class="vp-item">
        <div class="vp-text">
          <span class="vp-title">{{ job.title ?? (job.error ? `youtu.be/${job.id}` : "Looking up the video...") }}</span>
          <span v-if="job.error" class="vp-error">{{ job.error }}</span>
          <span v-else-if="job.setList" class="vp-meta">Saving it first, then making a set list</span>
          <span v-if="!job.error" class="vp-bar" role="progressbar" :aria-valuenow="job.percent" aria-valuemin="0" aria-valuemax="100" :aria-label="`Saving ${job.title ?? 'video'}`">
            <span class="vp-fill" :style="{ width: `${job.percent}%` }" />
          </span>
        </div>
        <span v-if="!job.error" class="vp-meta">{{ job.percent }}%</span>
        <button v-else type="button" class="vp-btn" :disabled="busy" @click="remove(job.id)">Dismiss</button>
      </li>
    </ul>

    <ul v-if="videos.length" class="vp-list">
      <li v-for="video in videos" :key="video.id" class="vp-item">
        <div class="vp-text">
          <span class="vp-title">{{ video.title }}</span>
          <span class="vp-meta">{{ video.channel }} · {{ videoLength(video.duration) }} · {{ videoSize(video.sizeBytes) }}<template v-if="video.answers !== null"> · Answer key: {{ video.answers }} answers</template></span>
        </div>
        <div v-if="confirming === video.id" class="vp-actions">
          <span class="vp-meta">Delete the saved video?</span>
          <button type="button" class="vp-btn danger" :disabled="busy" @click="remove(video.id)">Delete</button>
          <button type="button" class="vp-btn" @click="confirming = null">Keep</button>
        </div>
        <div v-else class="vp-actions">
          <button type="button" class="vp-btn primary" :disabled="busy" @click="queue(video, 'now')">Play now</button>
          <button type="button" class="vp-btn" :disabled="busy" @click="queue(video, 'end')">Add to queue</button>
          <button v-if="video.answers === null && !readOf(video.id)" type="button" class="vp-btn" :disabled="busy" @click="readAnswers(video.id)">Make an answer key</button>
          <button v-if="!readOf(video.id)" type="button" class="vp-btn" :disabled="busy" @click="makeSetList(video.id)">Make a set list</button>
          <button type="button" class="vp-btn" :disabled="busy" :aria-label="`Delete ${video.title}`" @click="confirming = video.id">Delete</button>
        </div>
        <template v-for="read in reads.filter((entry) => entry.id === video.id)" :key="`read-${read.id}`">
          <div v-if="read.result" class="vp-read" role="status">
            <span class="vp-text"><span>Set list "{{ read.result.name }}" is ready. {{ outcome(read.result) }}</span></span>
            <button type="button" class="vp-btn primary" @click="emit('openSetList', read.result.setListId)">Open set list</button>
            <button type="button" class="vp-btn" :disabled="busy" @click="dropRead(video.id)">Dismiss</button>
          </div>
          <div v-else-if="read.error" class="vp-read">
            <span class="vp-text vp-error" role="alert">{{ read.error }}</span>
            <button type="button" class="vp-btn" :disabled="busy" @click="read.setList ? makeSetList(video.id) : readAnswers(video.id)">Try again</button>
            <button type="button" class="vp-btn" :disabled="busy" @click="dropRead(video.id)">Dismiss</button>
          </div>
          <div v-else class="vp-read">
            <span class="vp-text">
              <span class="vp-meta">{{ readLabel(read) }}</span>
              <span class="vp-bar" role="progressbar" :aria-valuenow="read.percent" aria-valuemin="0" aria-valuemax="100" :aria-label="read.setList ? 'Making a set list' : 'Making the answer key'">
                <span class="vp-fill" :style="{ width: `${read.percent}%` }" />
              </span>
            </span>
            <button type="button" class="vp-btn" :disabled="busy" @click="dropRead(video.id)">Stop</button>
          </div>
        </template>
      </li>
    </ul>
    <p v-else-if="loaded && !jobs.length" class="vp-hint">No videos saved yet.</p>
  </PartyHostDialog>
</template>

<style scoped>
.vp-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vp-label {
  font-weight: 700;
}

.vp-row,
.vp-read,
.vp-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.vp-input {
  flex: 1 1 260px;
  min-width: 0;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 16px;
}

.vp-btn {
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.vp-btn.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

.vp-btn.danger {
  border-color: var(--fail);
  color: var(--fail);
}

.vp-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.vp-hint,
.vp-error {
  margin: 0;
  font-size: 14px;
}

.vp-hint,
.vp-meta {
  color: var(--muted);
}

.vp-error {
  color: var(--fail);
  font-weight: 700;
}

.vp-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.vp-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
}

.vp-read {
  flex-basis: 100%;
}

.vp-text {
  flex: 1 1 260px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.vp-title {
  font-weight: 700;
  overflow-wrap: anywhere;
}

.vp-meta {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.vp-bar {
  height: 10px;
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  overflow: hidden;
}

.vp-fill {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.3s ease;
}
</style>
