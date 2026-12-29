<script setup lang="ts">
import type { StudyDay } from "~/utils/studyDay";

const props = defineProps<{ day: StudyDay }>();
const status = computed(() => describeStudyDay(props.day));
</script>

<template>
  <span class="day-status" :class="{ done: status.done }">
    <strong><span v-if="status.done" aria-hidden="true">✓ </span>{{ status.title }}</strong>
    <small v-if="status.detail">{{ status.detail }}</small>
  </span>
</template>

<style scoped>
.day-status {
  display: grid;
  gap: 2px;
  color: var(--muted);
  text-align: center;
}

.done strong {
  color: var(--pass);
}
</style>
