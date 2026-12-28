<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { BUZZ_LOCK_MAX_S } from "~/utils/partyOptions";
import { parsePointsInput } from "~/utils/partyMarks";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const { draft, update } = usePartyOptions(() => props.state, (command) => emit("command", command));
const lock = computed(() => draft.value.buzzLock);

function setSeconds(input: HTMLInputElement) {
  const seconds = parsePointsInput(input.value, 1);
  if (seconds === null) input.value = String(lock.value.seconds);
  else update({ buzzLock: { mode: "time", seconds } });
}
</script>

<template>
  <section class="buzzer" aria-labelledby="buzzer-title">
    <h2 id="buzzer-title" class="buzzer-title">Buzzer</h2>
    <fieldset class="buzzer-options">
      <legend>After a wrong buzz</legend>
      <label>
        <input type="radio" name="buzz-lock" :checked="lock.mode === 'song'" @change="update({ buzzLock: { ...lock, mode: 'song' } })" />
        Locked out until the next song
      </label>
      <label>
        <input type="radio" name="buzz-lock" :checked="lock.mode === 'time'" @change="update({ buzzLock: { ...lock, mode: 'time' } })" />
        Wait, then buzz again
      </label>
      <label class="buzzer-seconds">
        <input
          type="number"
          inputmode="numeric"
          min="1"
          :max="BUZZ_LOCK_MAX_S"
          :value="lock.seconds"
          :disabled="lock.mode !== 'time'"
          @change="setSeconds($event.target as HTMLInputElement)"
          @keydown.stop
        />
        seconds
      </label>
    </fieldset>
    <p class="buzzer-hint">The wait starts when the song plays on, and phones count it down. YouTube videos have their own wait, under Points.</p>
  </section>
</template>

<style scoped>
.buzzer {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.buzzer-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.buzzer-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 14px;
  font-weight: 700;
}

.buzzer-options legend {
  margin-bottom: 8px;
  padding: 0;
}

.buzzer-options label {
  display: flex;
  align-items: center;
  gap: 8px;
}

.buzzer-seconds {
  margin-left: 24px;
}

.buzzer-seconds input {
  width: 72px;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
}

.buzzer-seconds input:disabled {
  opacity: 0.5;
}

.buzzer-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
