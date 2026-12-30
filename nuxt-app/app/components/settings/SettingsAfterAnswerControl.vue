<script setup lang="ts">
import type { AfterAnswer, AnswerCardTheme } from "~/utils/answerReveal";
import { PARTY_THEMES } from "~/utils/partyThemes";

defineProps<{ value: AfterAnswer; look: AnswerCardTheme }>();
const emit = defineEmits<{ saved: [] }>();

const OPTIONS: { value: AfterAnswer; label: string; hint: string }[] = [
  { value: "details", label: "Full details", hint: "Turns the video over to everything about the song." },
  { value: "card", label: "Answer card", hint: "Cover, show, song and artist, with the video still in view. Drag a top corner to resize it. Under the video on a phone." },
  { value: "bar", label: "Just the bar", hint: "Stays on the video. The answer is in the bar below it." },
];
const LOOKS: { value: AnswerCardTheme; label: string }[] = [
  { value: "match", label: "Match the app" },
  ...PARTY_THEMES.map((theme) => ({ value: theme.id, label: theme.label })),
];

const isSaving = ref(false);
const error = ref<string | null>(null);

async function save(route: "/api/media-library/after-answer" | "/api/media-library/answer-card-theme", value: string) {
  error.value = null;
  isSaving.value = true;
  try {
    await $fetch(route, { method: "POST", body: { value } });
    emit("saved");
  } catch (err) {
    error.value = extractErrorMessage(err, "Couldn't save this setting. Try again.");
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <div class="after-answer">
    <fieldset class="group" :disabled="isSaving">
      <legend class="title">After each answer, show</legend>
      <label v-for="option in OPTIONS" :key="option.value" class="option">
        <input
          type="radio"
          name="after-answer"
          :value="option.value"
          :checked="value === option.value"
          @change="save('/api/media-library/after-answer', option.value)"
        />
        <span><strong>{{ option.label }}</strong><small>{{ option.hint }}</small></span>
      </label>
    </fieldset>
    <fieldset v-if="value === 'card'" class="group looks" :disabled="isSaving">
      <legend class="subtitle">Card look over the video, from party mode's themes</legend>
      <label v-for="entry in LOOKS" :key="entry.value" class="look">
        <input
          type="radio"
          name="answer-card-look"
          :value="entry.value"
          :checked="look === entry.value"
          @change="save('/api/media-library/answer-card-theme', entry.value)"
        />
        {{ entry.label }}
      </label>
    </fieldset>
    <p class="hint">Applies on every device. The Details button always opens the rest.</p>
    <p v-if="error" role="alert" class="control-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.after-answer {
  display: grid;
  gap: 14px;
  padding: 16px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.group {
  display: grid;
  gap: 12px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.looks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
}

.title,
.subtitle {
  padding: 0 0 10px;
  font-size: 15px;
  font-weight: 700;
}

.option,
.look {
  display: flex;
  gap: 10px;
  cursor: pointer;
}

.look {
  align-items: center;
  min-height: 32px;
}

.option input,
.look input {
  flex: none;
  width: 18px;
  height: 18px;
  margin: 2px 0 0;
  cursor: pointer;
}

.look input {
  margin: 0;
}

.option small {
  display: block;
  color: var(--muted);
  font-size: 14px;
}

.hint,
.control-error {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.control-error {
  color: var(--fail);
}
</style>
