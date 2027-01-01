<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { markToggles, typedLines, answerReadiness } from "~/utils/partyMarks";
import { buzzerHeld, buzzersUsed, buzzLine, buzzedFirst } from "~/utils/partyBuzzOrder";
import { signedPoints } from "~/utils/partyRoundPoints";
import { parseScoreInput } from "~/utils/partyScoreInput";

const props = defineProps<{ state: PartyHostState }>();
/** The focused style keeps the rarer buttons in a player's own options. */
const { focused } = usePartyHostStyle();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const PLAYER_LIMIT = 20;

const managing = ref(false);
const newName = ref("");
/** The player whose name was clicked; their row shows rename, team, remove and ban. */
const openId = ref<number | null>(null);
const editName = ref("");
const confirming = ref<"reset" | "removeAll" | null>(null);
const kickingId = ref<number | null>(null);
const kickError = ref<string | null>(null);

async function kick(id: number) {
  kickError.value = null;
  try {
    await $fetch("/api/party/host/kick", { method: "POST", body: { id } });
  } catch {
    kickError.value = "Couldn't remove that player.";
  }
  kickingId.value = null;
}

async function removeEveryone() {
  confirming.value = null;
  kickError.value = null;
  try {
    await $fetch("/api/party/host/kick-all", { method: "POST" });
  } catch {
    kickError.value = "Couldn't remove everyone.";
  }
}

interface PartyBan {
  ip: string;
  name: string;
  bannedAt: number;
}
interface PlayerAddress {
  id: number;
  ip: string | null;
  sharedWith: number;
}

const bans = ref<PartyBan[]>([]);
const addresses = ref<PlayerAddress[]>([]);
const banningId = ref<number | null>(null);
const banError = ref<string | null>(null);

// Addresses never ride the party state, so the host asks for them separately.
async function loadModeration() {
  try {
    const result = await $fetch<{ bans: PartyBan[]; addresses: PlayerAddress[] }>("/api/party/host/moderation");
    bans.value = result.bans;
    addresses.value = result.addresses;
  } catch {
    // Without it Ban stays unavailable; kicking and the scoreboard still work.
  }
}

const addressOf = (id: number) => addresses.value.find((a) => a.id === id) ?? null;

const banningInfo = computed(() => (banningId.value === null ? null : addressOf(banningId.value)));

async function ban(id: number) {
  banError.value = null;
  try {
    await $fetch("/api/party/host/ban", { method: "POST", body: { id } });
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    banError.value = status === 409 ? "No address was recorded for that phone." : "Couldn't ban that player.";
  }
  banningId.value = null;
  await loadModeration();
}

async function unban(ip: string) {
  banError.value = null;
  try {
    await $fetch("/api/party/host/unban", { method: "POST", body: { ip } });
  } catch {
    banError.value = "Couldn't unban that address.";
  }
  await loadModeration();
}

/** Who buzzed, first to last. They stay on top until the next song, question or buzz, so no row moves between two clicks. */
const buzzed = ref<number[]>(buzzLine(props.state));
/** Still guessing with no buzz at all to show for it: a new song, or the buzzers were reset. */
const wasReset = computed(() => props.state.phase === "guessing" && props.state.buzz.winnerId === null && !buzzersUsed(props.state));
const listEl = useTemplateRef<HTMLElement>("listEl");
watch(
  () => [buzzLine(props.state).join(","), props.state.index, props.state.round, wasReset.value] as const,
  async ([line, ...now], [heldLine, ...was]) => {
    if (line) buzzed.value = buzzLine(props.state);
    else if (now.some((value, i) => value !== was[i])) buzzed.value = [];
    else if (heldLine) buzzed.value = buzzed.value.filter((id) => !props.state.buzzLocks.includes(id));
    if (line && !heldLine) {
      await nextTick();
      listEl.value?.scrollTo({ top: 0 });
    }
  },
);
const players = computed(() => buzzedFirst(props.state.scoreboard.players, buzzed.value));
function buzzBadge(id: number): string | null {
  if (props.state.buzz.lockedOut.includes(id)) return "Wrong";
  const place = buzzed.value.indexOf(id);
  return place > 0 ? `Buzzed #${place + 1}` : place === 0 ? "Buzzed" : null;
}
function buzzerLocked(id: number) {
  const { buzzLocks, buzz, buzzedRight, coolingDown, options } = props.state;
  if (buzzedRight.includes(id) && options.buzzLock.mode === "song") return true;
  return buzzLocks.includes(id) || coolingDown.includes(id) || (buzz.lockedOut.includes(id) && (buzz.playerId !== null || (!isVideo.value && options.buzzLock.mode === "song")));
}
/** A lock held until unlocked works at any time; the others belong to the song being guessed. */
const buzzerHeldByHost = (id: number) => props.state.buzzHolds.includes(id);
const showsLocks = (player: { id: number; phone: boolean }) => player.phone && props.state.buzzerEnabled;
const canGrantSkip = (player: { phone: boolean }) => player.phone && props.state.currentToken !== null && !isVideo.value && !props.state.summaryVisible && !props.state.loot;
const lockable = computed(() => props.state.phase === "guessing" && props.state.currentToken !== null);
const isLocked = (id: number) => buzzerHeldByHost(id) || (lockable.value && buzzerLocked(id));
function resetBuzzer(id: number) {
  buzzed.value = buzzed.value.filter((other) => other !== id);
  emit("command", { type: "buzzReset", id });
}
const isVideo = computed(() => props.state.queue[props.state.index]?.video === true);

const FLASH_MS = 700;
const flashed = ref<{ id: number; sign: 1 | -1 } | null>(null);
let flashHandle: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(flashHandle));
function giveStep(id: number, sign: 1 | -1) {
  emit("command", { type: "score", op: "adjust", id, delta: sign * step.value });
  flashed.value = { id, sign };
  clearTimeout(flashHandle);
  flashHandle = setTimeout(() => (flashed.value = null), FLASH_MS);
}

onMounted(loadModeration);
watch(() => props.state.scoreboard.players.map((p) => p.id).join(","), loadModeration);
const teams = computed(() => props.state.scoreboard.teams);
const newTeam = ref("");

function addTeam() {
  const name = newTeam.value.trim();
  if (!name) return;
  emit("command", { type: "score", op: "teamAdd", name });
  newTeam.value = "";
}

function assign(playerId: number, value: string) {
  emit("command", { type: "score", op: "assign", id: playerId, teamId: value === "" ? null : Number(value) });
}
const full = computed(() => players.value.length >= PLAYER_LIMIT);

function addPlayer() {
  const name = newName.value.trim();
  if (!name || full.value) return;
  emit("command", { type: "score", op: "add", name });
  newName.value = "";
}

function toggleOptions(id: number, name: string) {
  openId.value = openId.value === id ? null : id;
  editName.value = name;
  kickingId.value = null;
  banningId.value = null;
}

function saveRename() {
  const name = editName.value.trim();
  if (openId.value !== null && name) emit("command", { type: "score", op: "rename", id: openId.value, name });
  openId.value = null;
}

const scoringId = ref<number | null>(null);
const scoreText = ref("");
const scoreInputs = useTemplateRef<HTMLInputElement[]>("scoreInputs");

async function editScore(id: number, score: number) {
  scoringId.value = id;
  scoreText.value = String(score);
  await nextTick();
  scoreInputs.value?.[0]?.select();
}

/** Also runs as the field loses focus, where anything that is not a number is dropped. */
function saveScore() {
  const id = scoringId.value;
  if (id === null) return;
  scoringId.value = null;
  const score = parseScoreInput(scoreText.value);
  if (score !== null && score !== players.value.find((p) => p.id === id)?.score) emit("command", { type: "score", op: "set", id, score });
}

const round = computed(() => new Map(props.state.roundPoints.map((row) => [row.id, row.points])));
const readiness = computed(() => answerReadiness(props.state));
const everyoneReady = computed(() => readiness.value !== null && readiness.value.total > 0 && readiness.value.ready.length === readiness.value.total);
const answerNote = computed(() => {
  const { choices, choicesLoading, typingEnabled, phase, currentToken } = props.state;
  if (!currentToken || (!choices && !typingEnabled) || choicesLoading) return null;
  if (phase === "revealed") return "Right answers are marked below.";
  if (!readiness.value) return null;
  const { ready, total } = readiness.value;
  if (everyoneReady.value) return `Everyone is ${choices ? "locked in" : "ready"} (${total} of ${total}).`;
  return choices ? `${ready.length} of ${total} locked in.` : `${ready.length} of ${total} ready. Whatever is typed counts when you reveal.`;
});
const isReady = (id: number) => readiness.value?.ready.includes(id) ?? false;
const step = computed(() => props.state.points.other.step);

function readyLabel(id: number): string {
  if (props.state.choices) return isReady(id) ? "✓ Locked in" : "Waiting";
  if (isReady(id)) return "✓ Ready";
  return props.state.typed[id] ? "Typing" : "Waiting";
}
const teamName = (id: number | null) => props.state.scoreboard.teams.find((team) => team.id === id)?.name;

function resetScores() {
  confirming.value = null;
  emit("command", { type: "score", op: "reset" });
}
</script>

<template>
  <section class="scores" aria-labelledby="scores-title">
    <div class="scores-head">
      <h2 id="scores-title" class="scores-title">Scoreboard</h2>
      <label v-if="!focused" class="check">
        <input
          type="checkbox"
          :checked="state.scoreboard.visible"
          @change="emit('command', { type: 'score', op: 'show', visible: ($event.target as HTMLInputElement).checked })"
        />
        Show on screen
      </label>
      <button
        v-if="state.buzzerEnabled"
        type="button"
        class="buzz-reset"
        :disabled="!buzzersUsed(state)"
        title="Clears everyone's buzz on this song, so they can all buzz again. Scores stay, and so do buzzers you locked until you unlock them."
        @click="emit('command', { type: 'buzzReset' })"
      >
        Reset buzzers
      </button>
    </div>

    <p v-if="answerNote" class="typed-count" :class="{ all: everyoneReady }" role="status">
      {{ answerNote }}
    </p>

    <p v-if="state.skipVote" class="typed-count" role="status">{{ state.skipVote.votes.length }} of {{ state.skipVote.needed }} votes to skip.</p>

    <ul ref="listEl" class="players" :class="{ video: isVideo }">
      <li v-for="player in players" :key="player.id" class="player" :class="{ open: openId === player.id, buzzed: buzzed.includes(player.id) && !state.buzz.lockedOut.includes(player.id), answering: state.buzz.playerId === player.id }">
        <div class="player-row">
          <input
            v-if="scoringId === player.id"
            ref="scoreInputs"
            v-model="scoreText"
            class="score score-input"
            type="text"
            autocomplete="off"
            maxlength="20"
            title="Enter saves, Esc cancels. 8+4 adds up."
            :aria-label="`Score for ${player.name}`"
            @keydown.enter.prevent="saveScore"
            @keydown.esc.stop.prevent="scoringId = null"
            @blur="saveScore"
          />
          <button v-else type="button" class="score" title="Change this score" :aria-label="`Change ${player.name}'s score, now ${player.score}`" @click="editScore(player.id, player.score)">{{ player.score }}</button>
          <button
            type="button"
            class="name"
            :title="player.name + ' · Adjust score, reset buzzer, rename, team, remove or ban'"
            :aria-expanded="openId === player.id"
            @click="toggleOptions(player.id, player.name)"
          >
            {{ player.name }}
            <span v-if="round.get(player.id)" class="round-badge" :class="{ minus: round.get(player.id)! < 0 }" title="Points this round">{{ signedPoints(round.get(player.id)!) }}</span>
            <span v-if="teamName(player.teamId)" class="name-team">{{ teamName(player.teamId) }}</span>
          </button>
          <span v-if="buzzBadge(player.id)" class="ready-badge" :class="{ on: !state.buzz.lockedOut.includes(player.id) }">{{ buzzBadge(player.id) }}</span>
          <span v-if="state.skipVote?.votes.includes(player.id)" class="ready-badge on" title="Voted to skip" aria-label="Voted to skip" role="img">&gt;&gt;</span>
          <span v-if="readiness && player.phone && (player.connected || isReady(player.id))" class="ready-badge" :class="{ on: isReady(player.id) }">{{ readyLabel(player.id) }}</span>
          <span
            v-if="player.phone"
            class="dot"
            :class="{ online: player.connected }"
            role="img"
            :aria-label="player.connected ? 'Phone connected' : 'Phone offline'"
            :title="player.connected ? 'Phone connected' : 'Phone offline'"
          />
          <button v-if="showsLocks(player) && isLocked(player.id)" type="button" class="mark permission lock on" aria-pressed="true"
            :title="buzzerHeldByHost(player.id) ? `${player.name}'s buzzer is locked until you unlock it. Click to unlock.` : `Unlock ${player.name}'s buzzer`"
            :aria-label="`Unlock ${player.name}'s buzzer`"
            @click="resetBuzzer(player.id)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>
            <span v-if="buzzerHeldByHost(player.id)" aria-hidden="true">∞</span>
          </button>
          <template v-else-if="showsLocks(player)">
            <button v-if="lockable" type="button" class="mark permission lock" :title="`Lock ${player.name}'s buzzer for this song`" :aria-label="`Lock ${player.name}'s buzzer for this song`"
              @click="emit('command', { type: 'buzzLock', id: player.id })">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0"/></svg>
              <span v-if="!focused" aria-hidden="true">1</span>
            </button>
            <button v-if="!focused" type="button" class="mark permission lock" :title="`Lock ${player.name}'s buzzer until you unlock it`" :aria-label="`Lock ${player.name}'s buzzer until you unlock it`"
              @click="emit('command', { type: 'buzzLock', id: player.id, hold: true })">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0"/></svg>
              <span aria-hidden="true">∞</span>
            </button>
          </template>
          <button v-if="canGrantSkip(player) && (!focused || state.skipGrants.includes(player.id))" type="button" class="mark permission"
            :class="{ on: state.skipGrants.includes(player.id) }" :aria-pressed="state.skipGrants.includes(player.id)"
            :title="(state.skipGrants.includes(player.id) ? 'Revoke skip for ' : 'Allow skipping this song for ') + player.name"
            @click="emit('command', { type: 'skipGrant', id: player.id, enabled: !state.skipGrants.includes(player.id) })">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l11 7-11 7zM19 5v14"/></svg>
          </button>
          <div v-if="state.currentToken" class="marks" role="group" :aria-label="`What ${player.name} got right`">
            <button
              v-for="item in markToggles(state, player.id)"
              :key="item.mark"
              type="button"
              class="mark"
              :class="{ on: item.on }"
              :aria-pressed="item.on"
              :title="item.label + ' +' + item.points"
              @click="emit('command', { type: 'score', op: 'mark', id: player.id, mark: item.mark, on: !item.on })"
            >
              {{ item.mark === 'choice' ? 'Choice' : item.label }}
            </button>
            <button type="button" class="mark" :class="{ 'flash-minus': flashed?.id === player.id && flashed.sign < 0 }" :aria-label="`Take ${step} from ${player.name}`" title="Each click takes more" @click="giveStep(player.id, -1)">−{{ step }}</button>
            <button type="button" class="mark" :class="{ flash: flashed?.id === player.id && flashed.sign > 0 }" :aria-label="`Give ${player.name} ${step}`" title="Each click adds more" @click="giveStep(player.id, 1)">+{{ step }}</button>
          </div>
        </div>

        <p v-if="typedLines(state.typed[player.id]).length" class="typed">
          <span v-for="line in typedLines(state.typed[player.id])" :key="line.label"><small>{{ line.label }}</small> {{ line.text }}</span>
        </p>
        <p v-if="state.buzz.playerId === player.id" class="buzz-hint">Right? Give points. Wrong? Press play.</p>

        <div v-if="openId === player.id" class="options">
          <div class="adjust" role="group" :aria-label="`Adjust ${player.name}'s score`">
            <button type="button" class="step" :aria-label="`Take ${step} from ${player.name}`" @click="emit('command', { type: 'score', op: 'adjust', id: player.id, delta: -step })">−{{ step }}</button>
            <button type="button" class="step plus" :aria-label="`Give ${player.name} ${step}`" @click="emit('command', { type: 'score', op: 'adjust', id: player.id, delta: step })">+{{ step }}</button>
          </div>
          <button
            v-if="state.buzzerEnabled"
            type="button"
            class="buzz-reset"
            :disabled="!buzzerHeld(state, player.id)"
            :title="`Lets ${player.name} buzz again. Nobody else's buzz changes, and scores stay.`"
            @click="resetBuzzer(player.id)"
          >
            {{ buzzerHeldByHost(player.id) ? "Unlock buzzer" : "Reset buzzer" }}
          </button>
          <template v-if="focused">
            <button v-if="showsLocks(player) && !buzzerHeldByHost(player.id)" type="button" class="buzz-reset"
              :title="`${player.name} cannot buzz, in any song, until you unlock them`"
              @click="emit('command', { type: 'buzzLock', id: player.id, hold: true })">Lock until I unlock it</button>
            <button v-if="canGrantSkip(player) && !state.skipGrants.includes(player.id)" type="button" class="buzz-reset"
              @click="emit('command', { type: 'skipGrant', id: player.id, enabled: true })">Let them skip this song</button>
          </template>
          <form class="rename" @submit.prevent="saveRename">
            <input v-model="editName" class="text" type="text" maxlength="24" aria-label="Player name" />
            <button type="submit" class="mini" :disabled="!editName.trim()">Rename</button>
          </form>
          <select
            v-if="teams.length"
            class="team-select"
            :value="player.teamId ?? ''"
            :aria-label="`Team for ${player.name}`"
            @change="assign(player.id, ($event.target as HTMLSelectElement).value)"
          >
            <option value="">No team</option>
            <option v-for="team in teams" :key="team.id" :value="team.id">{{ team.name }}</option>
          </select>
          <div class="tools">
            <template v-if="kickingId === player.id">
              <button type="button" class="tool danger" @click="kick(player.id)">Remove {{ player.name }}?</button>
              <button type="button" class="tool" @click="kickingId = null">Cancel</button>
            </template>
            <template v-else-if="banningId === player.id">
              <button type="button" class="tool danger" @click="ban(player.id)">Ban {{ addressOf(player.id)?.ip }}?</button>
              <button type="button" class="tool" @click="banningId = null">Cancel</button>
            </template>
            <template v-else>
              <button type="button" class="tool" :title="player.phone ? 'Signs their phone out. They can join again.' : undefined" @click="kickingId = player.id">Remove</button>
              <button
                v-if="player.phone"
                type="button"
                class="tool"
                :disabled="!addressOf(player.id)?.ip"
                :title="addressOf(player.id)?.ip ? 'Block this connection from rejoining' : 'No address was recorded for this phone'"
                @click="banningId = player.id"
              >Ban</button>
            </template>
          </div>
          <p v-if="banningId === player.id && banningInfo?.ip" class="ban-warning" role="alert">
            Banning {{ banningInfo.ip }} blocks everyone on that connection
            <template v-if="banningInfo.sharedWith">
              ({{ banningInfo.sharedWith }} other {{ banningInfo.sharedWith === 1 ? "player is" : "players are" }} on it and will be removed too)
            </template>
            until you unban it or the party restarts.
          </p>
        </div>
      </li>
      <li v-if="!players.length" class="empty">No players yet.</li>
    </ul>
    <button class="manage" type="button" :aria-expanded="managing" @click="managing = !managing; confirming = null">
      {{ managing ? '▾' : '▸' }} Players &amp; teams
    </button>
    <form v-if="managing" class="add" @submit.prevent="addPlayer">
      <input v-model="newName" class="text" type="text" maxlength="24" :placeholder="full ? 'Scoreboard is full' : 'Player or team name'" :disabled="full" />
      <button type="submit" class="mini" :disabled="!newName.trim() || full">Add</button>
    </form>
    <p v-if="kickError" class="empty" role="alert">{{ kickError }}</p>
    <p v-if="banError" class="empty" role="alert">{{ banError }}</p>

    <div v-if="managing && bans.length" class="banned">
      <p class="teams-label">Banned, until the party restarts:</p>
      <ul class="ban-list">
        <li v-for="entry in bans" :key="entry.ip" class="ban-row">
          <span class="ban-ip">{{ entry.ip }}</span>
          <span class="ban-name">{{ entry.name }}</span>
          <button type="button" class="link" :aria-label="`Unban ${entry.ip}`" @click="unban(entry.ip)">Unban</button>
        </li>
      </ul>
    </div>

    <div v-if="managing" class="teams">
      <p class="teams-label">Teams: members keep their own scores, and the screen shows each team's total.</p>
      <ul v-if="teams.length" class="team-list">
        <li v-for="team in teams" :key="team.id" class="team-chip">
          {{ team.name }}
          <button type="button" class="remove" :aria-label="`Remove team ${team.name}`" @click="emit('command', { type: 'score', op: 'teamRemove', id: team.id })">✕</button>
        </li>
      </ul>
      <form class="add" @submit.prevent="addTeam">
        <input v-model="newTeam" class="text" type="text" maxlength="24" placeholder="New team name" />
        <button type="submit" class="mini" :disabled="!newTeam.trim()">Add team</button>
      </form>
    </div>

    <div v-if="managing && players.length" class="reset">
      <template v-if="confirming === 'reset'">
        <span>Set every score to 0?</span>
        <button type="button" class="link danger" @click="resetScores">Reset scores</button>
        <button type="button" class="link" @click="confirming = null">Cancel</button>
      </template>
      <template v-else-if="confirming === 'removeAll'">
        <span>Take all {{ players.length }} off and clear their scores? Phones have to join again.</span>
        <button type="button" class="link danger" @click="removeEveryone">Remove everyone</button>
        <button type="button" class="link" @click="confirming = null">Cancel</button>
      </template>
      <template v-else>
        <button type="button" class="link" @click="confirming = 'reset'">Reset scores</button>
        <button type="button" class="link" @click="confirming = 'removeAll'">Remove everyone</button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.scores {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.scores-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.scores-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}

.buzz-reset {
  padding: 3px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.buzz-reset:disabled {
  opacity: 0.5;
  cursor: default;
}

.players {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 1px;
  max-height: var(--scores-max, clamp(220px, 45vh, 460px));
  overflow-y: auto;
  scrollbar-gutter: stable;
}

/* The name is what the host scans for, so it takes all the room left and is
   never cut short. Sizes follow the panel's width, not the window's. */
.player {
  flex: none;
  border-bottom: 1px solid var(--border);
}

.player.open {
  background: color-mix(in srgb, var(--accent) 8%, transparent);
}

.player.buzzed {
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--star) 14%, transparent);
  box-shadow: inset 4px 0 0 var(--star);
}

.player.answering {
  background: color-mix(in srgb, var(--star) 26%, transparent);
}

.buzz-hint {
  margin: 0;
  padding: 0 8px 8px;
  font-size: 13px;
}

.player-row {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 2px;
  flex-wrap: wrap;
}

.name {
  flex: 1 1 64px;
  min-width: 0;
  padding: 3px 0;
  overflow-wrap: anywhere;
  border: none;
  background: none;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.15;
  text-align: left;
  cursor: pointer;
}

.name:hover {
  color: var(--accent);
}

.round-badge {
  margin-right: 4px;
  padding: 1px 7px;
  border: 1px solid currentColor;
  border-radius: var(--radius-pill);
  color: var(--pass);
  font-size: 13px;
  white-space: nowrap;
}

.round-badge.minus {
  color: var(--fail);
}

.name-team {
  color: var(--muted);
  font-size: 13px;
}

.score {
  flex: none;
  min-width: 3ch;
  margin-right: 0;
  font-family: var(--font-display);
  font-size: 14px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

button.score {
  padding: 3px 2px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: none;
  color: inherit;
  cursor: pointer;
}

button.score:hover {
  border-color: var(--border);
  color: var(--accent);
}

.score-input {
  box-sizing: border-box;
  width: 84px;
  padding: 4px 6px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
}

.step {
  flex: none;
  width: 36px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--accent-secondary);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent-secondary);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.typed-count {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.typed-count.all {
  color: var(--pass);
  font-weight: 700;
}

.ready-badge {
  flex: none;
  padding: 2px 9px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  color: var(--muted);
  font-size: 13px;
  white-space: nowrap;
}

.ready-badge.on {
  border-color: var(--pass);
  color: var(--pass);
  font-weight: 700;
}

.typed {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
  margin: 0;
  padding: 0 4px 6px;
  font-size: 14px;
  overflow-wrap: anywhere;
}

.typed small {
  color: var(--muted);
}

.marks,
.adjust {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.marks {
  gap: 2px;
  margin-left: auto;
}

.mark {
  padding: 3px 5px;
  min-height: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.mark.on {
  border-color: var(--pass);
  background: var(--pass);
  color: var(--bg);
}

.video .mark {
  transition: background-color 900ms ease-out, border-color 900ms ease-out, color 900ms ease-out;
}

.video .mark.on,
.mark.flash,
.mark.flash-minus {
  transition-duration: 0ms;
}

.mark.flash {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

.mark.flash-minus {
  border-color: var(--fail);
  background: var(--fail);
  color: var(--bg);
}

.manage {
  align-self: flex-start;
  background: none;
  color: var(--muted);
  padding: 2px;
  border: 0;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.permission {
  display: grid;
  place-items: center;
  width: 24px;
  padding: 0;
}

.permission.lock {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
  width: auto;
  padding: 0 4px;
}

.permission svg {
  width: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.mark:hover, .manage:hover { border-color: var(--pass); }
@container (max-width: 440px) {
  .player-row { gap: 2px; }
  .name { flex-basis: 44px; font-size: 13px; }
  .score { min-width: 2ch; }
  .mark { font-size: 11px; padding-inline: 2px; }
  .ready-badge { padding: 2px 4px; font-size: 11px; }
}

.options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 4px 4px 10px;
}

.options .rename {
  flex: 1 1 200px;
}

.options .ban-warning {
  flex-basis: 100%;
}

.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tool {
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: none;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.tool.danger {
  border-color: var(--fail);
  color: var(--fail);
}

.tool:disabled {
  opacity: 0.45;
  cursor: default;
}

/* Fingers need more room than a mouse. */
@media (pointer: coarse) {
  .step {
    width: 44px;
    height: 40px;
  }

  .tool,
  .mark {
    padding: 10px 14px;
  }
}

.step.plus {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

.ban-warning {
  margin: 0;
  color: var(--fail);
  font-size: 13px;
}

.ban-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ban-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
}

.ban-ip {
  font-weight: 700;
}

.ban-name {
  flex: 1;
  color: var(--muted);
}

.remove {
  border: none;
  background: none;
  color: var(--faint);
  font-size: 14px;
  cursor: pointer;
}

.empty {
  color: var(--muted);
  font-size: 14px;
}

.add,
.rename {
  display: flex;
  gap: 8px;
}

.rename {
  min-width: 0;
}

.text {
  flex: 1;
  min-width: 0;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 15px;
}

.mini {
  padding: 6px 14px;
  border: 2px solid var(--accent);
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.mini:disabled {
  opacity: 0.5;
  cursor: default;
}

.reset {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 14px;
}

.link {
  border: none;
  background: none;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.link.danger {
  color: var(--fail);
}

.dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--faint);
}

.dot.online {
  background: var(--pass);
}

.teams {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.teams-label {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.team-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.team-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px 2px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  font-size: 13px;
  font-weight: 700;
}

.team-select {
  max-width: 110px;
  padding: 3px 6px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
  font-size: 13px;
}
</style>
