<script setup lang="ts">
const props = defineProps<{ hour: number }>();
const emit = defineEmits<{ saved: [] }>();

const { set: setSharedHour } = useDayStartHour();

const HOURS = Array.from({ length: 24 }, (_, hour) => ({
  hour,
  label: `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}${hour === 0 ? " (midnight)" : ""}`,
}));

const value = ref(props.hour);
const isSaving = ref(false);
const error = ref<string | null>(null);

watch(
  () => props.hour,
  (hour) => {
    value.value = hour;
  },
);

async function save() {
  error.value = null;
  isSaving.value = true;
  try {
    const { dayStartHour } = await $fetch<{ dayStartHour: number }>("/api/media-library/day-start-hour", {
      method: "POST",
      body: { hour: value.value },
    });
    setSharedHour(dayStartHour);
    emit("saved");
  } catch (err) {
    value.value = props.hour;
    error.value = extractErrorMessage(err, "Failed to change when a new day starts.");
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <div class="day-start-picker">
    <label for="day-start-select" class="day-start-label">A new day starts at</label>
    <select id="day-start-select" v-model="value" class="day-start-select" :disabled="isSaving" @change="save">
      <option v-for="option in HOURS" :key="option.hour" :value="option.hour">{{ option.label }}</option>
    </select>
    <p class="day-start-hint">
      Everything due that day is ready from this time, whatever time you studied it before. New cards and your stats start
      a new day then too, so studying late at night still counts for the day before.
    </p>
    <p v-if="error" class="control-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.day-start-picker {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.day-start-label {
  color: var(--text);
  font-size: 15px;
  font-weight: 700;
}

.day-start-select {
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 15px;
}

.day-start-select:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.day-start-hint {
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
