<script setup lang="ts">
import type { PartyPlayerState } from "~/composables/usePartyPlayer";
import { eventTitle, progressLabel, teamColor, winnerHeading } from "~/utils/partyTeamEvent";

/** A player's team: a slim strip while songs play, and the whole screen before and after them. */
const props = defineProps<{ event: NonNullable<PartyPlayerState["teamEvent"]>; me: number | null; name: (name: string) => Promise<string | null> }>();

const team = computed(() => props.event.teams.find(({ id }) => id === props.event.teamId) ?? null);
const mates = computed(() => team.value?.members.filter(({ id }) => id !== props.me).map(({ name }) => name) ?? []);
const winners = computed(() => props.event.teams.filter(({ won }) => won).map(({ name }) => name).join(" and "));
const mine = computed(() => props.event.results?.find(({ id }) => id === props.me) ?? null);

// Counted from when the state arrived, since a phone's clock can be off.
const now = ref(0);
const arrived = ref(0);
let ticker: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  now.value = performance.now();
  ticker = setInterval(() => (now.value = performance.now()), 200);
});
onBeforeUnmount(() => clearInterval(ticker));
watch(() => props.event, () => (arrived.value = now.value = typeof performance === "undefined" ? 0 : performance.now()), { immediate: true });
const waited = computed(() => now.value - arrived.value);
const drawing = computed(() => props.event.phase === "intro" && props.event.drawMs > waited.value);
const secondsToName = computed(() => (props.event.namingMs === null || drawing.value ? 0 : Math.max(0, Math.ceil((props.event.namingMs - waited.value) / 1000))));

const text = ref("");
const saving = ref(false);
const error = ref<string | null>(null);
async function submit() {
  saving.value = true;
  error.value = await props.name(text.value.trim());
  saving.value = false;
}
</script>

<template>
  <div class="team" :class="event.phase" :style="{ '--team': team ? teamColor(team.color) : 'transparent' }">
    <p v-if="drawing" class="big" role="status">Drawing the teams...</p>
    <template v-else>
      <template v-if="event.phase === 'scores'">
        <p v-if="mine" class="big sum">{{ mine.before }} {{ mine.earned < 0 ? "−" : "+" }} {{ Math.abs(mine.earned) }} = {{ mine.after }}</p>
        <p class="quiet">Your team's points are now in your own score.</p>
      </template>
      <template v-else-if="event.phase === 'winner'">
        <p class="quiet">{{ winnerHeading(event.teams) }}</p>
        <p class="big">{{ team?.won ? "You won!" : winners }}</p>
      </template>
      <template v-else-if="team">
        <p class="line"><strong>{{ team.name }}</strong><span v-if="event.phase === 'playing'">{{ team.score }}</span></p>
        <p class="quiet line"><span>{{ mates.length ? `With ${mates.join(", ")}` : "On your own for now" }}</span><span>{{ event.phase === "playing" ? progressLabel(event) : "" }}</span></p>
      </template>

      <form v-if="secondsToName > 0" class="naming" @submit.prevent="submit">
        <label for="team-name">Name your team ({{ secondsToName }})</label>
        <input id="team-name" v-model="text" maxlength="24" autocomplete="off" :placeholder="team?.name" />
        <button type="submit" :disabled="saving || !text.trim()">Save</button>
        <p v-if="error" class="problem" role="alert">{{ error }}</p>
      </form>
      <p v-else-if="event.phase === 'intro'" class="quiet">{{ eventTitle(event) }}. Starting soon.</p>
    </template>
  </div>
</template>

<style scoped>
.team {
  padding: 4px 0 4px 14px;
  box-shadow: inset 5px 0 0 var(--team);
}

.team:not(.playing) {
  display: grid;
  gap: 14px;
  padding-block: 24px;
}

.team p {
  margin: 0;
}

.line {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  overflow-wrap: anywhere;
}

.line strong,
.line strong + span {
  font-size: 20px;
  font-weight: 700;
}

.line span:last-child {
  flex: none;
}

.intro .line strong {
  color: var(--team);
  font-size: 34px;
  line-height: 1.15;
}

.big {
  font-size: 34px;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.sum {
  font-variant-numeric: tabular-nums;
}

.quiet {
  color: var(--muted);
}

.naming {
  display: grid;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.naming input {
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
  font-size: 18px;
}

.naming button {
  padding: 12px;
  border: none;
  border-radius: 6px;
  background: var(--team);
  color: #14161c;
  font: inherit;
  font-size: 17px;
  font-weight: 700;
}

.naming button:disabled {
  opacity: 0.5;
}

.problem {
  color: var(--fail);
}
</style>
