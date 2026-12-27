<script setup lang="ts">
import type { PartyPlayerState } from "~/composables/usePartyPlayer";
import { TYPED_FIELDS, typedText, type TypedAnswer, type TypedField } from "~/utils/partyMarks";

// Mounted once per song (keyed by its number), so the boxes start from what the server kept.
const props = defineProps<{ typing: NonNullable<PartyPlayerState["typing"]>; song: number; save: (song: number, answer: TypedAnswer, ready: boolean) => Promise<boolean> }>();

const SAVE_DELAY_MS = 400;
const RETRY_MS = 1500;

const draft = reactive<TypedAnswer>({ anime: "", slot: "", song: "", artist: "", ...props.typing.saved });
const status = ref<"idle" | "saving" | "saved" | "retrying">(props.typing.saved ? "saved" : "idle");
const revealed = computed(() => props.typing.results !== null);
const fields = computed(() => props.typing.fields.map((field) => ({ ...field, label: TYPED_FIELDS.find(({ id }) => id === field.id)!.label })));
const boxes = ref<{ focus: () => void; blur: () => void }[]>([]);
let timer: ReturnType<typeof setTimeout> | null = null;
const ready = ref(props.typing.ready);
const submitButton = ref<HTMLButtonElement | null>(null);
let sending = false;
let changed = false;

// Every change is sent as it is typed, so a reveal never catches an unsent answer.
function schedule(delay: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void send(), delay);
}

// One request at a time: an older save landing last would undo a newer one.
async function send() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (revealed.value) return;
  if (sending) {
    changed = true;
    return;
  }
  sending = true;
  changed = false;
  const saved = await props.save(props.song, { ...draft }, ready.value);
  sending = false;
  if (changed) return void send();
  if (timer) return;
  status.value = saved ? "saved" : "retrying";
  if (!saved && !revealed.value) schedule(RETRY_MS);
}

watch(draft, () => {
  ready.value = false;
  status.value = "saving";
  schedule(SAVE_DELAY_MS);
});

function submit() {
  ready.value = true;
  status.value = "saving";
  void send();
}

function onEnter(id: TypedField) {
  void send();
  const index = fields.value.filter((field) => field.id !== "slot").findIndex((field) => field.id === id);
  const next = boxes.value[index + 1];
  if (next) next.focus();
  else submitButton.value?.focus();
}

const resultOf = (id: TypedField) => props.typing.results?.[id];
const savedText = (id: TypedField) => typedText(id, props.typing.saved?.[id] ?? "");

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <ul v-if="revealed" class="typed-results" aria-label="Your answers">
    <li v-for="field in fields" :key="field.id" :class="{ right: resultOf(field.id) !== undefined }">
      <span class="typed-mark" role="img" :aria-label="resultOf(field.id) !== undefined ? 'Right' : 'Wrong'">{{ resultOf(field.id) !== undefined ? "✓" : "✕" }}</span>
      <span class="typed-text"><small>{{ field.label }}</small>{{ savedText(field.id) || "No answer" }}</span>
      <strong v-if="resultOf(field.id)">+{{ resultOf(field.id) }}</strong>
    </li>
  </ul>
  <div v-else class="typed-form">
    <template v-for="field in fields" :key="field.id">
      <PartySlotField v-if="field.id === 'slot'" v-model="draft.slot" :types="typing.slotTypes" :points="field.points" />
      <PartyAnswerField v-else ref="boxes" v-model="draft[field.id]" :field="field.id" :label="field.label" :points="field.points" @enter="onEnter(field.id)" />
    </template>
    <button ref="submitButton" type="button" class="submit" :class="{ ready }" :disabled="ready" @click="submit">{{ ready ? "✓ Submitted" : "Submit" }}</button>
    <p class="typed-status" role="status">
      <template v-if="status === 'saving'">Saving...</template>
      <template v-else-if="status === 'retrying'">Couldn't save yet. Trying again...</template>
      <template v-else-if="ready">The host can see you're ready. You can still change an answer, then submit again.</template>
      <template v-else>Submit to tell the host you're ready. Whatever is typed counts at the reveal.</template>
    </p>
  </div>
</template>

<style scoped>
.typed-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.submit {
  min-height: 52px;
  border: 2px solid var(--outline);
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--font-display);
  font-size: 18px;
}

.submit.ready {
  border-color: var(--pass);
  background: none;
  color: var(--pass);
}

.typed-status {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.typed-results {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.typed-results li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.typed-results li.right {
  border-color: var(--pass);
}

.typed-mark {
  color: var(--fail);
  font-weight: 700;
}

.right .typed-mark,
.typed-results strong {
  color: var(--pass);
}

.typed-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}

.typed-text small {
  color: var(--muted);
}
</style>
