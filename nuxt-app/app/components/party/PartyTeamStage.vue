<script setup lang="ts">
import { eventTitle, shuffledSeats, teamColor, winnerHeading, type TeamEventTeam, type TeamEventView } from "~/utils/partyTeamEvent";

/** The team event on the big screen between songs: the draw, the winners, and everyone's points going up. */
const props = defineProps<{ event: TeamEventView }>();

const DRAW_MS = 4000;
const SEAT_MS = 160;
const shuffling = ref(false);
const seats = ref<TeamEventTeam[]>([]);
let ticker: ReturnType<typeof setInterval> | undefined;

function shuffle() {
  clearInterval(ticker);
  if (props.event.phase !== "intro" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const endsAt = performance.now() + DRAW_MS;
  shuffling.value = true;
  seats.value = shuffledSeats(props.event.teams);
  ticker = setInterval(() => {
    if (performance.now() < endsAt) {
      seats.value = shuffledSeats(props.event.teams);
      return;
    }
    clearInterval(ticker);
    shuffling.value = false;
  }, SEAT_MS);
}
onMounted(shuffle);
watch(() => props.event.drawUntil, shuffle);
onBeforeUnmount(() => clearInterval(ticker));

const shown = computed(() => (shuffling.value ? seats.value : props.event.teams));
const winners = computed(() => props.event.teams.filter(({ won }) => won));
const others = computed(() => props.event.teams.filter(({ won }) => !won).sort((a, b) => b.score - a.score));
const colorOf = (teamId: number) => teamColor(props.event.teams.find(({ id }) => id === teamId)?.color ?? 0);
</script>

<template>
  <section class="stage" aria-label="Team event">
    <template v-if="event.phase === 'intro'">
      <header>
        <p class="kicker">Team event</p>
        <h1 class="heading">{{ eventTitle(event) }}</h1>
      </header>
      <ul class="teams" :class="{ shuffling }" :style="{ '--columns': event.teams.length > 5 ? Math.ceil(event.teams.length / 2) : event.teams.length }">
        <li v-for="team in shown" :key="team.id" :style="{ '--team': teamColor(team.color) }">
          <h2>{{ shuffling ? "?" : team.name }}</h2>
          <p v-for="(member, seat) in team.members" :key="seat">{{ member.name }}</p>
          <p v-if="team.captain && !shuffling" class="quiet">{{ team.captain }} is picking the name</p>
        </li>
      </ul>
    </template>

    <template v-else-if="event.phase === 'winner'">
      <p class="kicker">{{ winnerHeading(event.teams) }}</p>
      <div class="winners" :class="{ many: winners.length > 1 }">
        <div v-for="team in winners" :key="team.id" :style="{ '--team': teamColor(team.color) }">
          <h1 class="winner">{{ team.name }}</h1>
          <p class="winner-members">{{ team.members.map(({ name }) => name).join(", ") }}</p>
          <p class="winner-score">{{ team.score }}</p>
        </div>
      </div>
      <ol v-if="others.length" class="others">
        <li v-for="team in others" :key="team.id" :style="{ '--team': teamColor(team.color) }"><span>{{ team.name }}</span><span>{{ team.score }}</span></li>
      </ol>
    </template>

    <template v-else>
      <h1 class="heading">Everyone's points go up</h1>
      <ol class="results" :class="{ many: (event.results?.length ?? 0) > 8 }" :style="{ '--rows': Math.ceil((event.results?.length ?? 0) / 2) }">
        <li v-for="(row, at) in event.results" :key="row.id" :style="{ '--team': colorOf(row.teamId), '--at': at }">
          <span class="who">{{ row.name }}</span>
          <span class="sum">{{ row.before }} <span class="earned">{{ row.earned < 0 ? "−" : "+" }} {{ Math.abs(row.earned) }}</span> <strong>= {{ row.after }}</strong></span>
        </li>
      </ol>
    </template>
  </section>
</template>

<style scoped>
/* Its own plain colours: a display theme's are made for its own cards. */
.stage {
  --line: rgba(255, 255, 255, 0.2);
  position: absolute;
  inset: 0;
  z-index: var(--z-chrome);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5vh;
  padding: 6vh 7vw;
  overflow: hidden;
  background: #191c25;
  color: #f4f1ea;
  font-family: var(--font-sans);
}

.stage :is(h1, h2, p, ul, ol) {
  margin: 0;
  padding: 0;
  list-style: none;
}

.kicker {
  color: #c3c6d2;
  font-size: 3.4vh;
}

.heading {
  font-size: 7.5vh;
  line-height: 1.15;
}

.teams {
  display: grid;
  grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
  gap: 5vh 0;
}

.teams li {
  min-width: 0;
  padding: 0 1.6vw;
  border-left: 1px solid var(--line);
}

.teams h2 {
  margin-bottom: 1.6vh;
  color: var(--team);
  font-size: 3.8vh;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.teams p {
  overflow: hidden;
  font-size: 3.4vh;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.teams .quiet {
  margin-top: 1vh;
  color: #c3c6d2;
  font-size: 2.2vh;
  white-space: normal;
}

.shuffling p {
  color: #c3c6d2;
}

.winners {
  display: grid;
  gap: 4vh;
}

.winners.many {
  grid-template-columns: repeat(auto-fit, minmax(24vw, 1fr));
}

.winner {
  color: var(--team);
  font-size: 13vh;
  line-height: 1.05;
  overflow-wrap: anywhere;
}

.many .winner {
  font-size: 8vh;
}

.winner-members {
  margin-top: 1.5vh !important;
  font-size: 3.6vh;
}

.winner-score {
  font-size: 9vh;
  font-weight: 700;
}

.others {
  max-width: 50vw;
}

.others li {
  display: flex;
  justify-content: space-between;
  padding: 1vh 0;
  border-top: 1px solid var(--line);
  color: var(--team);
  font-size: 3vh;
}

.results {
  display: grid;
  column-gap: 5vw;
}

.results.many {
  grid-template-rows: repeat(var(--rows), auto);
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
}

.results li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 2vw;
  padding: 1.1vh 0;
  border-top: 1px solid var(--line);
  font-size: 4.4vh;
  font-variant-numeric: tabular-nums;
}

.results.many li {
  font-size: 3.4vh;
}

.who {
  min-width: 0;
  overflow-wrap: anywhere;
}

.sum {
  white-space: nowrap;
}

.earned {
  color: var(--team);
}

/* The old score first, then what was earned, then the total, one row after another. */
.earned,
.sum strong {
  animation: arrive 400ms ease-out backwards;
  animation-delay: calc(900ms + var(--at) * 160ms);
}

.sum strong {
  animation-delay: calc(1900ms + var(--at) * 160ms);
}

@keyframes arrive {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .earned,
  .sum strong {
    animation: none;
  }
}
</style>
