<script setup lang="ts">
defineProps<{
  result: "pass" | "fail";
  // One per thing asked, shown only when there was more than one.
  parts: { label: string; result: "pass" | "fail" }[];
  busy: boolean;
  retry: boolean;
  canUndo: boolean;
}>();

const emit = defineEmits<{ continue: []; undo: [] }>();

const continueButton = ref<HTMLButtonElement | null>(null);
onMounted(() => continueButton.value?.focus({ preventScroll: true }));
</script>

<template>
  <section class="manual-result" :class="result" role="status" aria-live="polite" aria-atomic="true">
    <h2 class="sr-only">{{ result === "pass" ? "Got it" : "Missed" }}</h2>
    <template v-if="parts.length > 1">
      <span v-for="part in parts" :key="part.label" class="part-pill" :class="part.result">
        <span aria-hidden="true">{{ part.result === "pass" ? "✓" : "✕" }}</span> {{ part.label }}
        <span class="sr-only">{{ part.result === "pass" ? "got it" : "missed" }}</span>
      </span>
    </template>
    <span class="spacer" />
    <button type="button" class="btn ghost" :disabled="busy || !canUndo" @click="emit('undo')">Undo</button>
    <button ref="continueButton" type="button" class="btn primary" :disabled="busy" @click="emit('continue')">
      {{ retry ? "Retry" : "Next" }}
      <kbd>&#9166;</kbd>
    </button>
  </section>
</template>

<style scoped>
.manual-result {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 12px;
  min-width: 0;
  width: 100%;
}

.spacer { flex: 1; }

.part-pill {
  padding: 4px 12px;
  border: 1px solid currentColor;
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.part-pill.pass { color: var(--pass); }
.part-pill.fail { color: var(--fail); }

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 48px;
  padding: 0 22px;
  border-radius: var(--radius-pill);
  font: 700 15px var(--font-sans);
  white-space: nowrap;
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn.primary {
  border: 0;
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
}

.btn.ghost {
  border: 1px solid var(--border);
  background: rgba(var(--lift-rgb), 0.06);
  color: var(--text);
}

.btn kbd {
  padding: 1px 6px;
  border-radius: 6px;
  border: 1px solid currentColor;
  font: 700 11px var(--font-sans);
  opacity: 0.6;
}
</style>
