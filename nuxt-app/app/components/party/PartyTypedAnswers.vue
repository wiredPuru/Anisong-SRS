<script setup lang="ts">
import type { PartyPlayerState } from "~/composables/usePartyPlayer";
import { TYPED_FIELDS, type TypedAnswer, type TypedField } from "~/utils/partyMarks";

// Mounted once per song (keyed by its number), so the boxes start from what the server kept.
const props = defineProps<{ typing: NonNullable<PartyPlayerState["typing"]>; song: number; save: (song: number, answer: TypedAnswer) => Promise<boolean> }>();

const SAVE_DELAY_MS = 400;
const RETRY_MS = 1500;

const draft = reactive<TypedAnswer>({ anime: "", song: "", artist: "", ...props.typing.saved });
const status = ref<"idle" | "saving" | "saved" | "retrying">(props.typing.saved ? "saved" : "idle");
const revealed = computed(() => props.typing.results !== null);
const fields = computed(() => props.typing.fields.map((field) => ({ ...field, label: TYPED_FIELDS.find(({ id }) => id === field.id)!.label })));
const boxes = ref<{ focus: () => void; blur: () => void }[]>([]);
let timer: ReturnType<typeof setTimeout> | null = null;
let run = 0;

// Every change is sent as it is typed, so a reveal never catches an unsent answer.
function schedule(delay: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void send(), delay);
}

async function send() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (revealed.value) return;
  const mine = ++run;
  const saved = await props.save(props.song, { ...draft });
  if (mine !== run || timer) return;
  status.value = saved ? "saved" : "retrying";
  if (!saved && !revealed.value) schedule(RETRY_MS);
}

watch(draft, () => {
  status.value = "saving";
  schedule(SAVE_DELAY_MS);
});

function onEnter(index: number) {
  void send();
  const next = boxes.value[index + 1];
  if (next) next.focus();
  else boxes.value[index]?.blur();
}

const resultOf = (id: TypedField) => props.typing.results?.[id];
const typedText = (id: TypedField) => props.typing.saved?.[id] ?? "";

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <ul v-if="revealed" class="typed-results" aria-label="Your answers">
    <li v-for="field in fields" :key="field.id" :class="{ right: resultOf(field.id) !== undefined }">
      <span class="typed-mark" role="img" :aria-label="resultOf(field.id) !== undefined ? 'Right' : 'Wrong'">{{ resultOf(field.id) !== undefined ? "✓" : "✕" }}</span>
      <span class="typed-text"><small>{{ field.label }}</small>{{ typedText(field.id) || "No answer" }}</span>
      <strong v-if="resultOf(field.id)">+{{ resultOf(field.id) }}</strong>
    </li>
  </ul>
  <div v-else class="typed-form">
    <PartyAnswerField
      v-for="(field, index) in fields"
      :key="field.id"
      ref="boxes"
      v-model="draft[field.id]"
      :field="field.id"
      :label="field.label"
      :points="field.points"
      @enter="onEnter(index)"
    />
    <p class="typed-status" role="status">
      <template v-if="status === 'saving'">Saving...</template>
      <template v-else-if="status === 'saved'">Saved. You can change it until the reveal.</template>
      <template v-else-if="status === 'retrying'">Couldn't save yet. Trying again...</template>
      <template v-else>Your answers save as you type.</template>
    </p>
  </div>
</template>

<style scoped>
.typed-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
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
