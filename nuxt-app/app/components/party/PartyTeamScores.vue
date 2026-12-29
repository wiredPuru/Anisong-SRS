<script setup lang="ts">
import { signedPoints } from "~/utils/partyRoundPoints";
import { progressLabel, teamColor, type TeamEventView } from "~/utils/partyTeamEvent";

/** The teams' scores beside the song: nobody's own score shows while an event runs. */
const props = defineProps<{ event: TeamEventView }>();

const GAIN_MS = 3500;
const teams = computed(() => [...props.event.teams].sort((a, b) => b.score - a.score));
const gains = ref<Record<number, number>>({});
let timer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => new Map(props.event.teams.map(({ id, score }) => [id, score])),
  (now, before) => {
    const changed = [...now].filter(([id, score]) => before.has(id) && before.get(id) !== score);
    if (!changed.length) return;
    // Points given one after another add up to a single number.
    gains.value = { ...gains.value, ...Object.fromEntries(changed.map(([id, score]) => [id, (gains.value[id] ?? 0) + score - before.get(id)!])) };
    clearTimeout(timer);
    timer = setTimeout(() => (gains.value = {}), GAIN_MS);
  },
);
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div class="team-scores">
    <p class="title"><span>{{ event.label }}</span><span>{{ progressLabel(event) }}</span></p>
    <ol>
      <li v-for="team in teams" :key="team.id" :style="{ '--team': teamColor(team.color) }">
        <span class="who">
          <strong>{{ team.name }}</strong>
          <span class="members">{{ team.members.map(({ name }) => name).join(", ") }}</span>
        </span>
        <span v-if="gains[team.id]" class="gain" role="status">{{ signedPoints(gains[team.id]!) }}</span>
        <span class="score">{{ team.score }}</span>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.team-scores {
  font-size: clamp(16px, 1.6vw, 2.59vh);
}

.title {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 1em;
  margin: 0 0 0.5em;
  font-size: 0.85em;
}

ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 0.6em;
  padding: 0.45em 0 0.45em 0.7em;
  border-top: 1px solid var(--border);
  box-shadow: inset 0.25em 0 0 var(--team);
}

.who {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.who strong {
  display: block;
  line-height: 1.15;
}

.members {
  color: var(--muted);
  font-size: 0.7em;
}

.score {
  font-size: 1.5em;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.gain {
  padding: 0 0.4em;
  background: var(--team);
  color: #14161c;
  font-weight: 700;
}
</style>
