<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";
import type { VideoKeyAnswer, VideoReadProgress } from "~/utils/partyAnswerKey";

// The answers a YouTube video is about to show, for the host alone. It follows
// the display, not the host's own copy.
const props = defineProps<{ state: PartyHostState; token: string }>();
const emit = defineEmits<{ peek: [seconds: number]; move: [seconds: number] }>();

const TICK_MS = 200;
const POLL_MS = 2000;

const id = ref<string | null>(null);
const answers = ref<VideoKeyAnswer[] | null>(null);
const read = ref<(VideoReadProgress & { error: string | null; result: object | null }) | null>(null);
const loaded = ref(false);
const starting = ref(false);
const error = ref<string | null>(null);
const seconds = ref(0);
const list = ref<HTMLElement | null>(null);

const reading = computed(() => read.value !== null && !read.value.error && !read.value.result);
const at = computed(() => (answers.value ? currentAnswer(answers.value, seconds.value) : -1));
const now = computed(() => answers.value?.[at.value] ?? null);

let gone = false;
let poll: ReturnType<typeof setTimeout> | undefined;
async function load() {
  clearTimeout(poll);
  try {
    const reply = await $fetch<{ id: string; answers: VideoKeyAnswer[] | null; read: typeof read.value }>("/api/party/host/videos/answers", { query: { t: props.token } });
    id.value = reply.id;
    answers.value = reply.answers;
    read.value = reply.read;
    loaded.value = true;
    error.value = null;
  } catch (err) {
    error.value = extractErrorMessage(err, "Couldn't load the answer key.");
  }
  // Without a key yet, it may be started from the YouTube window too.
  if (!answers.value && !gone) poll = setTimeout(load, POLL_MS);
}

async function start() {
  if (!id.value || starting.value) return;
  starting.value = true;
  let failure: string | null = null;
  try {
    await $fetch("/api/party/host/videos/answers", { method: "POST", body: { id: id.value } });
  } catch (err) {
    failure = extractErrorMessage(err, "Couldn't start reading the answers.");
  }
  await load();
  if (failure) {
    clearTimeout(poll);
    error.value = failure;
  }
  starting.value = false;
}

const report = computed(() => (props.state.position?.token === props.token ? props.state.position : null));
let reportedAt = performance.now();
function tick() {
  if (report.value) seconds.value = displayTimeNow(report.value, performance.now() - reportedAt);
}
watch(report, () => {
  reportedAt = performance.now();
  tick();
}, { immediate: true });

// Scrolls the list alone, never the panel around it.
watch([at, list], () => {
  const row = list.value?.children[at.value] as HTMLElement | undefined;
  if (row) list.value!.scrollTop = row.offsetTop - (list.value!.clientHeight - row.offsetHeight) / 2;
}, { flush: "post" });

let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  timer = setInterval(tick, TICK_MS);
  void load();
});
onBeforeUnmount(() => {
  gone = true;
  clearInterval(timer);
  clearTimeout(poll);
});
</script>

<template>
  <section class="key" aria-label="Answer key">
    <p class="key-head">Answer key <span class="key-soft">Only you see this</span></p>
    <template v-if="answers">
      <div class="key-now">
        <template v-if="now">
          <p class="key-when" :class="{ live: seconds >= now.start }">{{ at + 1 }} of {{ answers.length }} · {{ revealLabel(now, seconds) }}</p>
          <p class="key-title">{{ answerTitle(now) }}</p>
          <p class="key-details">{{ answerDetails(now) }}</p>
        </template>
        <p v-else class="key-soft">No more answers in this video.</p>
      </div>
      <ol ref="list" class="key-list" tabindex="0" aria-label="All answers">
        <li v-for="(answer, i) in answers" :key="i" class="key-item" :class="{ on: i === at, past: at < 0 || i < at }">
          <button type="button" class="key-row" :aria-current="i === at" title="Show this in your copy" @click="emit('peek', answer.start)">
            <span class="key-time">{{ clockLabel(answer.start) }}</span>
            <span class="key-text">
              <span class="key-anime">{{ answerTitle(answer) }}</span>
              <span class="key-soft">{{ answerDetails(answer) }}</span>
            </span>
          </button>
          <button
            type="button"
            class="key-move"
            :disabled="!report"
            title="Move everyone's screen to the start of this question"
            :aria-label="`Move the display to the question for ${answerTitle(answer)}`"
            @click="emit('move', questionStart(answers, i))"
          >
            To display
          </button>
        </li>
      </ol>
    </template>
    <p v-else-if="reading" class="key-soft" role="status">{{ readLabel(read!) }}</p>
    <template v-else-if="loaded">
      <p class="key-soft">Claude can read the answers this video shows and when. It takes a few minutes and uses some of your Claude allowance, once per video.</p>
      <button type="button" class="key-btn" :disabled="starting" @click="start">{{ read?.error ? "Try again" : "Make an answer key" }}</button>
    </template>
    <p v-if="error || (read?.error && !answers)" class="key-error" role="alert">{{ error ?? read?.error }}</p>
  </section>
</template>

<style scoped>
.key {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.key p {
  margin: 0;
}

.key-head {
  color: var(--accent-secondary);
  font-size: 14px;
  font-weight: 700;
}

.key-soft {
  color: var(--muted);
  font-size: 13px;
  font-weight: 400;
}

.key-now {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 14px;
  border: 2px solid var(--accent);
  border-radius: var(--radius-sm);
}

.key-when {
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.key-when.live {
  color: var(--pass);
}

.key-title {
  font-family: var(--font-display);
  font-size: 20px;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.key-details {
  font-size: 14px;
}

.key-list {
  position: relative;
  max-height: 170px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  list-style: none;
}

.key-item {
  display: flex;
  align-items: center;
  padding-right: 8px;
}

.key-row {
  display: flex;
  flex: 1;
  gap: 10px;
  min-width: 0;
  padding: 6px 12px;
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.key-item:hover {
  background: var(--surface-raised);
}

.key-item.on {
  background: color-mix(in srgb, var(--accent) 22%, transparent);
}

.key-item.past:not(:hover) {
  opacity: 0.6;
}

.key-move {
  flex-shrink: 0;
  padding: 2px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.key-move:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
}

.key-move:disabled {
  opacity: 0.45;
  cursor: default;
}

.key-time {
  flex-shrink: 0;
  min-width: 44px;
  color: var(--muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.key-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.key-anime {
  font-size: 14px;
  font-weight: 700;
}

.key-btn {
  align-self: flex-start;
  padding: 8px 16px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.key-btn:disabled {
  opacity: 0.5;
}

.key-error {
  color: var(--fail);
  font-size: 14px;
  font-weight: 700;
}
</style>
