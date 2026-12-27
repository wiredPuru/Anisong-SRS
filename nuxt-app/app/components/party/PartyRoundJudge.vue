<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const nameOf = (id: number | null) =>
  id === null ? null : props.state.scoreboard.players.find((p) => p.id === id)?.name ?? null;
const answering = computed(() => nameOf(props.state.buzz.playerId));
const waiting = computed(() => props.state.buzz.waiting.map(nameOf).filter((name) => name !== null));
const winner = computed(() => nameOf(props.state.buzz.winnerId));
const lockedOut = computed(() => props.state.buzz.lockedOut.map(nameOf).filter((name) => name !== null));
// A video has nothing to judge: the scoreboard row lights up instead, and a box here would shift it mid-click.
const isVideo = computed(() => props.state.queue[props.state.index]?.video === true);
const showLog = computed(() => props.state.buzzerEnabled && Boolean(winner.value || lockedOut.value.length));
</script>

<template>
  <div v-if="!isVideo && (answering || showLog)" class="round-judge">
    <div v-if="answering" class="rj-buzz" role="status">
      <p class="rj-buzz-name"><strong>{{ answering }}</strong> buzzed in</p>
      <p v-if="waiting.length" class="rj-buzz-waiting">Next in line: {{ waiting.join(", ") }}</p>
      <div class="rj-buzz-actions">
        <button type="button" class="judge-btn judge-correct" @click="emit('command', { type: 'buzzJudge', correct: true })">Correct</button>
        <button type="button" class="judge-btn judge-wrong" @click="emit('command', { type: 'buzzJudge', correct: false })">Wrong</button>
      </div>
    </div>
    <p v-if="showLog" class="rj-buzz-log">
      <span v-if="winner">Got it: <strong>{{ winner }}</strong></span>
      <span v-if="lockedOut.length">Wrong: {{ lockedOut.join(", ") }}</span>
    </p>
  </div>
</template>

<style scoped>
.round-judge {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 20px;
}

.rj-buzz {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border: 3px solid var(--accent);
  border-radius: var(--radius);
}

.rj-buzz-name {
  margin: 0;
  font-size: 18px;
}

.rj-buzz-name strong {
  font-family: var(--font-display);
  font-size: 24px;
  color: var(--accent);
}

.rj-buzz-actions {
  display: flex;
  gap: 10px;
}

.judge-btn {
  min-width: 110px;
  min-height: 52px;
  padding: 10px;
  border: 2px solid;
  border-radius: var(--radius-pill);
  background: transparent;
  font-family: var(--font-sans);
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}

.judge-correct {
  border-color: var(--pass);
  color: var(--pass);
}

.judge-wrong {
  border-color: var(--fail);
  color: var(--fail);
}

.rj-buzz-waiting {
  margin: 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}

.rj-buzz-log {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}
</style>
