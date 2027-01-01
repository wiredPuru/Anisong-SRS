<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { buzzerHeld, buzzersUsed, buzzLine } from "~/utils/partyBuzzOrder";
import { markToggles } from "~/utils/partyMarks";
import { eventTitle, progressLabel, teamColor, teamEventStep, winnerHeading, type TeamEventTeam } from "~/utils/partyTeamEvent";

/** The scoreboard's place while a team event is open: from the draw to everyone's points going up. */
const props = defineProps<{ state: PartyHostState; event: NonNullable<PartyHostState["teamEvent"]> }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const busy = ref(false);
const error = ref<string | null>(null);
const confirmingEnd = ref(false);
watch(() => props.event.phase, () => (confirmingEnd.value = false));

async function run(op: "reshuffle" | "start") {
  busy.value = true;
  error.value = null;
  try {
    await $fetch("/api/party/host/team-event", { method: "POST", body: { op } });
  } catch (err) {
    error.value = extractErrorMessage(err, "That did not work. Try again.");
  } finally {
    busy.value = false;
  }
}

const player = (id: number) => props.state.scoreboard.players.find((p) => p.id === id);
const line = computed(() => buzzLine(props.state));
const answering = (team: TeamEventTeam) => team.members.some(({ id }) => id === props.state.buzz.playerId);
/** A team is scored through one of its members: whoever is answering, so that the buzz counts as right. */
const scorer = (team: TeamEventTeam) => team.members.find(({ id }) => id === props.state.buzz.playerId)?.id ?? team.members[0]?.id ?? null;
const step = computed(() => props.state.points.other.step);
const scoring = computed(() => props.event.phase === "playing" || props.event.phase === "winner");
const canMove = computed(() => props.event.phase === "intro" || props.event.phase === "playing");

function marksOf(team: TeamEventTeam) {
  const id = scorer(team);
  return id === null ? [] : markToggles({ ...props.state, marks: { [id]: props.event.marks[team.id] ?? {} } }, id);
}
function mark(team: TeamEventTeam, item: ReturnType<typeof marksOf>[number]) {
  if (item.mark !== "own") emit("command", { type: "score", op: "mark", id: scorer(team)!, mark: item.mark, on: !item.on });
}
function adjust(team: TeamEventTeam, delta: number) {
  emit("command", { type: "score", op: "adjust", id: scorer(team)!, delta });
}
function buzzNote(id: number): string | null {
  if (props.state.buzzLocks.includes(id)) return "locked";
  if (props.state.buzz.lockedOut.includes(id)) return "wrong";
  const place = line.value.indexOf(id);
  return place === 0 ? "answering" : place > 0 ? `buzzed #${place + 1}` : null;
}

function rename(team: TeamEventTeam, input: HTMLInputElement) {
  const name = input.value.trim();
  if (name && name !== team.name) emit("command", { type: "score", op: "teamRename", id: team.id, name });
  else input.value = team.name;
}
const taken = (team: TeamEventTeam, text: string) => props.event.teams.some((other) => other.id !== team.id && other.name.toLowerCase() === text.trim().toLowerCase());
const typedNames = reactive<Record<number, string>>({});
function finishName(team: TeamEventTeam, input: HTMLInputElement) {
  if (taken(team, input.value)) input.value = team.name;
  else rename(team, input);
  delete typedNames[team.id];
}

const newName = ref("");
function addPlayer() {
  const name = newName.value.trim();
  if (name) emit("command", { type: "score", op: "add", name });
  newName.value = "";
}

const status = computed(() => {
  const { phase, songs } = props.event;
  if (phase === "playing") return progressLabel(props.event);
  if (phase === "winner") return winnerHeading(props.event.teams);
  if (phase === "scores") return "Points added to everyone's score";
  return songs.ready ? "" : `Finding songs: ${songs.found} of ${songs.wanted}`;
});
</script>

<template>
  <section class="event" aria-labelledby="team-event-title">
    <header class="head">
      <h2 id="team-event-title" class="title">{{ eventTitle(event) }}</h2>
      <span class="status" role="status">{{ status }}</span>
    </header>
    <p v-if="event.error" class="problem" role="alert">{{ event.error }}</p>
    <p v-else-if="event.phase === 'intro' && event.songs.ready && event.songs.found < event.songs.wanted" class="note">Only {{ event.songs.found }} of the {{ event.songs.wanted }} songs were found.</p>
    <p v-if="error" class="problem" role="alert">{{ error }}</p>

    <div class="actions">
      <template v-if="event.phase === 'intro'">
        <button type="button" class="btn main" :disabled="busy || !event.songs.ready || !event.songs.found" @click="run('start')">Start</button>
        <button type="button" class="btn" :disabled="busy" @click="run('reshuffle')">Reshuffle</button>
        <button type="button" class="btn" @click="emit('command', { type: 'teamEvent', op: 'end' })">Cancel</button>
      </template>
      <template v-else-if="event.phase === 'playing'">
        <template v-if="confirmingEnd">
          <span>End it now? The points earned still count.</span>
          <button type="button" class="btn main" @click="emit('command', { type: 'teamEvent', op: 'end' })">End event</button>
          <button type="button" class="btn" @click="confirmingEnd = false">Keep playing</button>
        </template>
        <button v-else type="button" class="btn" @click="confirmingEnd = true">End early</button>
        <button type="button" class="btn" :disabled="!buzzersUsed(state)" @click="emit('command', { type: 'buzzReset' })">Reset buzzers</button>
      </template>
      <button v-else type="button" class="btn main" @click="emit('command', { type: 'teamEvent', op: 'continue' })">{{ teamEventStep(event)?.label }}</button>
    </div>

    <ol v-if="event.phase === 'scores'" class="results">
      <li v-for="row in event.results" :key="row.id"><span>{{ row.name }}</span><span>{{ row.before }} + {{ row.earned }} = <strong>{{ row.after }}</strong></span></li>
    </ol>
    <ul v-else class="teams">
      <li v-for="team in event.teams" :key="team.id" class="team" :class="{ answering: answering(team) }" :style="{ '--team': teamColor(team.color) }">
        <div class="team-head">
          <input
            class="team-name"
            :value="typedNames[team.id] ?? team.name"
            maxlength="24"
            :aria-label="`Name of team ${team.name}`"
            title="Click to rename"
            @input="typedNames[team.id] = ($event.target as HTMLInputElement).value"
            @keydown.stop
            @keydown.enter="($event.target as HTMLInputElement).blur()"
            @blur="finishName(team, $event.target as HTMLInputElement)"
          />
          <span v-if="team.captain" class="note">{{ team.captain }} is naming it</span>
          <span v-if="event.phase !== 'intro'" class="team-score">{{ team.score }}</span>
        </div>
        <div v-if="scoring && scorer(team) !== null" class="marks" role="group" :aria-label="`What ${team.name} got right`">
          <button v-for="item in marksOf(team)" :key="item.mark" type="button" class="mark" :aria-pressed="item.on" @click="mark(team, item)">{{ item.label }} +{{ item.points }}</button>
          <button type="button" class="mark" :aria-label="`Take ${step} from ${team.name}`" @click="adjust(team, -step)">−{{ step }}</button>
          <button type="button" class="mark" :aria-label="`Give ${team.name} ${step}`" @click="adjust(team, step)">+{{ step }}</button>
        </div>
        <ul class="members">
          <li v-for="member in team.members" :key="member.id" class="member">
            <span class="member-name">{{ member.name }}</span>
            <span v-if="buzzNote(member.id)" class="buzz-note" :class="{ wrong: buzzNote(member.id) === 'wrong' }">{{ buzzNote(member.id) }}</span>
            <button v-if="buzzerHeld(state, member.id)" type="button" class="link" @click="emit('command', { type: 'buzzReset', id: member.id })">Reset buzzer</button>
            <span class="note member-score">{{ player(member.id)?.phone && !player(member.id)?.connected ? "phone offline" : `${player(member.id)?.score ?? 0} pts` }}</span>
            <select v-if="canMove" class="move" :value="team.id" :aria-label="`Team for ${member.name}`" @change="emit('command', { type: 'score', op: 'assign', id: member.id, teamId: Number(($event.target as HTMLSelectElement).value) })">
              <option v-for="other in event.teams" :key="other.id" :value="other.id">{{ other.name }}</option>
            </select>
          </li>
          <li v-if="!team.members.length" class="note">Nobody</li>
        </ul>
      </li>
    </ul>

    <form v-if="canMove" class="add" @submit.prevent="addPlayer">
      <input v-model="newName" maxlength="24" placeholder="Add a player" aria-label="Add a player" @keydown.stop />
      <button type="submit" class="btn" :disabled="!newName.trim()">Add</button>
    </form>
  </section>
</template>

<style scoped>
.event {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 16px;
}

.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.status {
  font-variant-numeric: tabular-nums;
}

.note,
.problem {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.problem {
  color: var(--fail);
}

.actions,
.marks,
.add {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.btn,
.mark {
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}

.btn:hover:not(:disabled, .main),
.mark:hover {
  background: var(--surface-raised);
}

.btn.main {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 700;
}

.btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.teams,
.members,
.results {
  margin: 0;
  padding: 0;
  list-style: none;
}

.team {
  display: grid;
  gap: 8px;
  padding: 12px 0 12px 12px;
  border-top: 1px solid var(--border);
  box-shadow: inset 4px 0 0 var(--team);
}

.team.answering {
  background: color-mix(in srgb, var(--team) 16%, transparent);
}

.team-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.team-name {
  flex: 1;
  min-width: 0;
  padding: 2px 0;
  border: none;
  border-bottom: 1px solid transparent;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 20px;
  font-weight: 700;
}

.team-name:hover,
.team-name:focus {
  border-color: var(--border);
}

.team-score {
  padding-right: 8px;
  font-size: 26px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.mark[aria-pressed="true"] {
  border-color: var(--team);
  background: var(--team);
  color: #14161c;
  font-weight: 700;
}

.member {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 3px 8px 3px 0;
}

.member-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.member-score {
  margin-left: auto;
  white-space: nowrap;
}

.buzz-note {
  color: var(--star);
  font-size: 14px;
  font-weight: 700;
}

.buzz-note.wrong {
  color: var(--fail);
}

.link {
  padding: 0;
  border: none;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 13px;
  text-decoration: underline;
  cursor: pointer;
}

.move,
.add input {
  max-width: 140px;
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
  font-size: 13px;
}

.add input {
  max-width: none;
  padding: 6px 10px;
}

.results li {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 0;
  border-top: 1px solid var(--border);
  font-variant-numeric: tabular-nums;
}
</style>
