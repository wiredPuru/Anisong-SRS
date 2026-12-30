<script setup lang="ts">
const props = defineProps<{ enabled: boolean }>();
const emit = defineEmits<{ saved: [] }>();

const isSaving = ref(false);
const error = ref<string | null>(null);

async function setEnabled(next: boolean) {
  error.value = null;
  isSaving.value = true;
  try {
    await $fetch("/api/media-library/show-details-on-reveal", { method: "POST", body: { enabled: next } });
    emit("saved");
  } catch (err) {
    error.value = extractErrorMessage(err, "Couldn't save this setting. Try again.");
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <div class="show-details-control">
    <label class="show-details-label">
      <input
        type="checkbox"
        :checked="props.enabled"
        :disabled="isSaving"
        @change="setEnabled(($event.target as HTMLInputElement).checked)"
      />
      Open details after each answer
    </label>
    <p class="show-details-hint">
      Study turns to the song's details by itself when you reveal or answer. Turn this off to stay on the video: the
      answer still shows in the bar below it, and the Details button opens the rest. Applies on every device.
    </p>
    <p v-if="error" role="alert" class="control-error">{{ error }}</p>
  </div>
</template>

<style scoped>
.show-details-control {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.show-details-label {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.show-details-label input[type="checkbox"] {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

.show-details-hint {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.control-error {
  margin: 0;
  color: var(--fail);
  font-size: 14px;
}
</style>
