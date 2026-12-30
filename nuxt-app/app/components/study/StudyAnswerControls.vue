<script setup lang="ts">
const props = defineProps<{
  disabled: boolean;
  awaitingReveal: boolean;
  // Named when the card is graded on several things, one after the other.
  part?: string | null;
}>();
const emit = defineEmits<{ pass: []; fail: []; reveal: [] }>();

const { isTypingTarget } = useHotkeyGuard();
const { actionFor, claimSpace, hint } = useHotkeys();

function onKeydown(event: KeyboardEvent) {
  if (props.disabled || isTypingTarget(event)) return;
  // Nothing to grade yet while the answer is still hidden - only Enter
  // (Reveal) does anything.
  if (props.awaitingReveal) {
    if (event.key === "Enter") {
      event.preventDefault();
      emit("reveal");
    }
    return;
  }
  const action = actionFor("study", event);
  if (action === "fail" || action === "pass") {
    event.preventDefault();
    claimSpace(event);
    emit(action);
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div class="answer-bar">
    <button
      v-if="awaitingReveal"
      type="button"
      class="grade-btn reveal"
      :disabled="disabled"
      @click="emit('reveal')"
    >
      Reveal <kbd>Enter</kbd>
    </button>
    <template v-else>
      <button type="button" class="grade-btn fail" :disabled="disabled" :aria-label="part ? `Missed ${part}` : undefined" @click="emit('fail')">
        Missed <kbd v-if="hint('fail')">{{ hint("fail") }}</kbd>
      </button>
      <button type="button" class="grade-btn pass" :disabled="disabled" :aria-label="part ? `Got ${part}` : undefined" @click="emit('pass')">
        Got it <kbd v-if="hint('pass')">{{ hint("pass") }}</kbd>
      </button>
    </template>
  </div>
</template>

<style scoped>
.answer-bar {
  display: flex;
  gap: 12px;
}

.grade-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: 48px;
  padding: 0 24px;
  border-radius: var(--radius-pill);
  font: 700 15px var(--font-sans);
  white-space: nowrap;
  cursor: pointer;
}

.grade-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.grade-btn kbd {
  padding: 1px 6px;
  border-radius: 6px;
  border: 1px solid currentColor;
  font: 700 11px var(--font-sans);
  opacity: 0.6;
}

.fail {
  border: 1px solid color-mix(in srgb, var(--fail) 30%, transparent);
  background: color-mix(in srgb, var(--fail) 8%, transparent);
  color: var(--fail);
}

.fail:hover:not(:disabled) {
  background: color-mix(in srgb, var(--fail) 16%, transparent);
}

.pass,
.reveal {
  border: 0;
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
}

.pass:hover:not(:disabled),
.reveal:hover:not(:disabled) {
  background: color-mix(in srgb, var(--accent-fill, var(--accent)) 91%, #000);
}

/* Phones: the buttons split the bar's width between them, so each is a large
   target under the thumb rather than a pill tucked into one corner. */
@media (max-width: 820px) {
  .answer-bar {
    flex: 1;
  }

  .grade-btn {
    flex: 1;
    height: 52px;
    padding: 0 16px;
  }
}
</style>
