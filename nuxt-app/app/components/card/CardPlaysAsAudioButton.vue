<script setup lang="ts">
import { stopKeepingAsAudio } from "~/utils/audioCards";

const props = defineProps<{
  card: {
    id: number;
    localVideoPath: string | null;
    localAudioPath: string | null;
    animethemesVideoUrl: string | null;
    animethemesAudioUrl: string | null;
    playsAsAudio?: boolean;
  };
  disabled?: boolean;
}>();
const emit = defineEmits<{ changed: [playsAsAudio: boolean] }>();

const saving = ref(false);
const error = ref<string | null>(null);

const hasBothKinds = computed(() =>
  Boolean(props.card.localVideoPath || props.card.animethemesVideoUrl)
  && Boolean(props.card.localAudioPath || props.card.animethemesAudioUrl));

async function toggle() {
  const { id } = props.card;
  const playsAsAudio = !props.card.playsAsAudio;
  error.value = null;
  saving.value = true;
  try {
    await $fetch("/api/cards/plays-as-audio", { method: "POST", body: { ids: [id], playsAsAudio } });
    if (!playsAsAudio) stopKeepingAsAudio(id);
    emit("changed", playsAsAudio);
  } catch (err) {
    error.value = extractErrorMessage(err, "Failed to update the card.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <button
    v-if="hasBothKinds || card.playsAsAudio"
    type="button"
    class="plays-as-audio-btn"
    title="Takes effect the next time this song comes up"
    :disabled="disabled || saving"
    @click="toggle"
  >
    {{ card.playsAsAudio ? "Play as video again" : "Always play as audio" }}
  </button>
  <p v-if="error" class="plays-as-audio-error" role="alert">{{ error }}</p>
</template>

<style scoped>
.plays-as-audio-btn {
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent-secondary);
  background: transparent;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.plays-as-audio-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.plays-as-audio-error {
  flex-basis: 100%;
  margin: 0;
  color: var(--fail);
  font-size: 13px;
}
</style>
