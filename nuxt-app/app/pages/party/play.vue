<script setup lang="ts">
import { revealFactLine } from "~/utils/partyRevealFacts";
import { otherUseLabels } from "~/utils/partyThemeHistory";
import { signedPoints } from "~/utils/partyRoundPoints";
definePageMeta({ layout: "party" });
useHead({ title: "GAQ Party - Join" });

const { view, state, connected, notice, savedName, join, joinAgain, rename, buzz, buzzing, pickChoice, picking, saveNumber, saveTyped, voteSkip, voting } = usePartyPlayer();

const name = ref("");
const joinError = ref<string | null>(null);
const joining = ref(false);

watch(savedName, (value) => {
  if (!name.value) name.value = value;
}, { immediate: true });

async function submitJoin() {
  joining.value = true;
  joinError.value = await join(name.value);
  joining.value = false;
}

const renaming = ref(false);
const newName = ref("");
const renameError = ref<string | null>(null);

function startRename() {
  newName.value = state.value?.me?.name ?? "";
  renameError.value = null;
  renaming.value = true;
}

async function submitRename() {
  renameError.value = await rename(newName.value);
  if (!renameError.value) renaming.value = false;
}

type Stage = "waiting" | "revealed" | "mine" | "queued" | "other" | "locked" | "ready" | "listen";

const stage = computed<Stage>(() => {
  const current = state.value;
  if (!current?.song) return "waiting";
  if (current.phase === "revealed") return "revealed";
  const { buzzer } = current;
  if (buzzer.answeringIsMe) return "mine";
  if (buzzer.place !== null) return "queued";
  if (buzzer.canBuzz) return "ready";
  if (buzzer.answering) return "other";
  if (buzzer.lockedOut) return "locked";
  return "listen";
});

const choiceResult = computed(() => {
  const choices = state.value?.choices;
  if (!choices || choices.picked === null || choices.correct === null) return null;
  if (!choices.guess) return choices.right ? "Your pick was right!" : `Not that one. It was ${choices.options[choices.correct]}.`;
  const said = choices.picked === choices.correct ? `It was ${choices.correct}.` : `You said ${choices.picked}, it was ${choices.correct}.`;
  const verdict = choices.result ? { exact: "Right on!", closest: "You were the closest!", near: "Close enough!" }[choices.result] : "Not quite.";
  return `${verdict} ${said}`;
});

const alsoUsed = computed(() => otherUseLabels(state.value?.themeHistory ?? []));

// Space is the buzzer on a keyboard.
function onKey(event: KeyboardEvent) {
  if (event.code !== "Space" || event.repeat || stage.value !== "ready" || buzzing.value) return;
  const target = event.target as HTMLElement | null;
  if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName))) return;
  event.preventDefault();
  void buzz();
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <main class="play">
    <section v-if="view === 'checking'" class="play-card">
      <p class="play-note">Connecting...</p>
    </section>

    <section v-else-if="view === 'kicked'" class="play-card">
      <header class="play-header">
        <MascotKai pose="slump" size="companion" />
        <div>
          <h1 class="play-title">You were removed</h1>
          <p class="play-note">The host removed you from the game.</p>
        </div>
      </header>
      <button type="button" class="play-btn play-btn-secondary" @click="joinAgain">Join again</button>
    </section>

    <section v-else-if="view === 'banned'" class="play-card">
      <header class="play-header">
        <MascotKai pose="slump" size="companion" />
        <div>
          <h1 class="play-title">You can't join this game</h1>
          <p class="play-note">The host has blocked this connection. If that's a mistake, ask the host.</p>
        </div>
      </header>
    </section>

    <section v-else-if="view === 'join'" class="play-card">
      <header class="play-header">
        <MascotKai pose="wave" size="companion" />
        <div>
          <h1 class="play-title">Join the party</h1>
          <p class="play-note">Enter your name to join.</p>
        </div>
      </header>
      <p v-if="notice" class="play-notice" role="status">{{ notice }}</p>
      <form class="play-form" @submit.prevent="submitJoin">
        <label class="play-field">
          <span>Your name</span>
          <input v-model="name" maxlength="24" autocomplete="nickname" required />
        </label>
        <p v-if="joinError" class="play-error" role="alert">{{ joinError }}</p>
        <button type="submit" class="play-btn" :disabled="joining || !name.trim()">
          {{ joining ? "Joining..." : "Join" }}
        </button>
      </form>
    </section>

    <section v-else class="play-card in-game">
      <p v-if="!connected" class="play-pill" role="status">Reconnecting...</p>
      <div class="play-main">
        <header class="play-header">
          <MascotKai pose="clap" size="companion" />
          <div class="me">
            <p class="play-note">You're in!</p>
            <h1 class="play-title">{{ state?.me?.name ?? savedName }}</h1>
          </div>
          <div class="score">
            <strong>{{ state?.me?.score ?? 0 }}</strong>
            <span>points</span>
          </div>
        </header>

        <div class="progress">
          <p v-if="state?.song" class="song">{{ state.song.video ?? `Song ${state.song.number} of ${state.song.total}` }}</p>
          <p v-if="stage === 'waiting'" class="play-note">Waiting for the host to start the game.</p>
          <p v-else-if="stage === 'listen'" class="play-note">
            <template v-if="state?.song?.video">{{ state.buzzer.enabled ? "Watch the screen and guess!" : "Watch the screen and call out your guess!" }}</template>
            <template v-else>{{ state?.typing ? "Listen and type your answers!" : state?.buzzer.enabled && !state?.choices ? "Listen and guess!" : "Listen and guess! Buzzers are off for now." }}</template>
          </p>
          <p v-else-if="stage === 'other'" class="play-note"><strong>{{ state?.buzzer.answering }}</strong> is answering...</p>
          <p v-else-if="stage === 'ready' && state?.buzzer.answering" class="play-note">
            <strong>{{ state.buzzer.answering }}</strong> is answering. Buzz to get in line!
          </p>
          <p v-else-if="stage === 'locked'" class="play-note">Not this one. Wait for the next {{ state?.song?.video ? "question" : "song" }}.</p>
        </div>

        <div v-if="state?.choices && state.phase === 'guessing'" class="choice-list" role="group" aria-labelledby="choice-question">
          <h2 id="choice-question" class="choice-question">{{ state.choices.question }}</h2>
          <PartyNumberAnswer
            v-if="state.choices.guess"
            :key="`${state.song?.number} ${state.choices.question}`"
            :guess="state.choices.guess"
            :picked="state.choices.picked"
            :scoring="state.choices.scoring"
            :save="saveNumber"
          />
          <button
            v-for="(option, index) in state.choices.options"
            :key="option"
            type="button"
            class="choice-btn"
            :class="{ picked: state.choices.picked === index }"
            :disabled="picking || state.choices.picked !== null"
            @click="pickChoice(index)"
          >
            <span class="choice-letter">{{ "ABCDEF"[index] }}</span>
            {{ option }}
          </button>
          <p v-if="!state.choices.guess && state.choices.picked !== null" class="play-note">Locked in. Wait for the reveal!</p>
        </div>
        <p v-else-if="choiceResult" class="choice-result" role="status">
          {{ choiceResult }}
        </p>

        <PartyTypedAnswers v-if="state?.typing && state.song" :key="state.song.number" :typing="state.typing" :song="state.song.number" :save="saveTyped" />

        <button
          v-if="stage === 'ready'"
          type="button"
          class="buzz-btn"
          :disabled="buzzing"
          @click="buzz"
        >
          Buzz! <span class="buzz-key">Space</span>
        </button>
        <div v-else-if="stage === 'mine'" class="buzz-mine" role="status">
          <strong>You buzzed!</strong>
          <span>Say your answer out loud.</span>
        </div>
        <div v-else-if="stage === 'queued'" class="buzz-mine" role="status">
          <strong>{{ state?.buzzer.place === 1 ? "You're next!" : `You're number ${state?.buzzer.place} in line` }}</strong>
          <span>{{ state?.buzzer.answering }} is answering now.</span>
        </div>
        <div v-else-if="stage === 'revealed' && state?.answer" class="reveal" role="status">
          <p class="reveal-anime">{{ state.answer.anime }}</p>
          <p v-if="state.answer.animeRomaji !== state.answer.anime" class="reveal-extra">{{ state.answer.animeRomaji }}</p>
          <p class="reveal-song">
            {{ [state.answer.slot && formatThemeSlotLabel(state.answer.slot), state.answer.song, state.answer.artist].filter(Boolean).join(" - ") }}
          </p>
          <p v-if="alsoUsed.length" class="reveal-same">Also {{ alsoUsed.join(", ") }}</p>
          <p v-if="revealFactLine(state.answer.facts)" class="reveal-extra">{{ revealFactLine(state.answer.facts) }}</p>
          <p class="reveal-winner">
            {{ state.buzzer.winner ? (state.buzzer.winner === state.me?.name ? "You got it!" : `${state.buzzer.winner} got it!`) : "Check the screen!" }}
          </p>
        </div>

        <button
          v-if="state?.skipVote"
          type="button"
          class="play-btn"
          :class="{ 'play-btn-secondary': !state.skipVote.voted }"
          :aria-pressed="state.skipVote.voted"
          :disabled="voting"
          @click="voteSkip"
        >
          &gt;&gt; {{ state.skipVote.voted ? "Voted to skip" : "Vote to skip" }} ({{ state.skipVote.votes }} of {{ state.skipVote.needed }})
        </button>
      </div>

      <div class="play-side">
        <div class="play-scores">
          <section v-if="state && (state.roundPoints.length || stage === 'revealed')" class="round-points" aria-labelledby="round-points-title">
            <h2 id="round-points-title" class="log-title">Points this round</h2>
            <ul v-if="state.roundPoints.length">
              <li v-for="row in state.roundPoints" :key="row.id" :class="{ mine: row.id === state.me?.id }">
                <span>{{ row.id === state.me?.id ? "You" : row.name }}</span>
                <span class="round-gain"><PartyMarkTags :marks="row.marks" /><strong>{{ signedPoints(row.points) }}</strong></span>
              </li>
            </ul>
            <p v-else class="play-note">Nobody has scored yet.</p>
          </section>

          <form v-if="renaming" class="play-form" @submit.prevent="submitRename">
            <label class="play-field">
              <span>New name</span>
              <input v-model="newName" maxlength="24" autocomplete="nickname" required />
            </label>
            <p v-if="renameError" class="play-error" role="alert">{{ renameError }}</p>
            <div class="play-actions">
              <button type="submit" class="play-btn" :disabled="!newName.trim()">Save</button>
              <button type="button" class="play-btn play-btn-secondary" @click="renaming = false">Cancel</button>
            </div>
          </form>
          <button v-else type="button" class="link-btn" @click="startRename">Change name</button>

          <ol v-if="state && state.players.length > 1" class="standings" aria-label="Standings">
            <li v-for="player in state.players" :key="player.name" :class="{ mine: player.name === state.me?.name }">
              <span>{{ player.name }} <span v-if="player.skip" class="skip-tag" role="img" aria-label="Voted to skip">&gt;&gt;</span></span>
              <strong>{{ player.score }}</strong>
            </li>
          </ol>
        </div>
        <div class="play-songs">
          <PartyThemeHistory v-if="stage === 'revealed' && state?.themeHistory" :shows="state.themeHistory" />

          <PartySongLog v-if="state" :entries="state.log" />
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.play {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.play-card {
  position: relative;
  width: min(440px, 100%);
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 22px;
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow-soft);
}

.play-header {
  display: flex;
  align-items: center;
  gap: 14px;
}

.me {
  flex: 1;
  min-width: 0;
}

.play-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 24px;
  color: var(--accent);
  overflow-wrap: anywhere;
}

.play-note {
  margin: 0;
  color: var(--muted);
}

.play-notice {
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--accent-secondary);
  color: var(--text);
}

.reveal .reveal-same {
  margin: 0;
  color: var(--pass);
  font-weight: 700;
}

.reveal .reveal-extra {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.play-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.play-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-weight: 700;
  font-size: 14px;
}

.play-field input {
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 18px;
}

.play-error {
  margin: 0;
  color: var(--fail);
  font-weight: 700;
}

.play-actions {
  display: flex;
  gap: 10px;
}

.play-btn {
  padding: 12px 24px;
  border: 2px solid var(--accent);
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--font-sans);
  font-size: 17px;
  font-weight: 700;
  cursor: pointer;
}

.play-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.play-btn-secondary {
  border-color: var(--accent-secondary);
  background: transparent;
  color: var(--accent-secondary);
}

.link-btn {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: none;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.score {
  display: flex;
  flex-direction: column;
  align-items: center;
  color: var(--muted);
  font-size: 12px;
}

.score strong {
  font-family: var(--font-display);
  font-size: 34px;
  color: var(--text);
}

.progress {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
}

.song {
  margin: 0;
  font-weight: 700;
}

.choice-list {
  display: grid;
  gap: 10px;
}

.choice-question {
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 400;
  text-align: center;
}

.choice-btn {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 3px solid var(--outline);
  border-radius: var(--radius);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-size: 17px;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
}

.choice-btn.picked {
  background: var(--accent);
  color: var(--accent-ink);
}

.choice-btn:disabled:not(.picked) {
  opacity: 0.55;
}

.choice-letter {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 2em;
  height: 2em;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-ink);
}

.choice-btn.picked .choice-letter {
  background: var(--accent-ink);
  color: var(--accent);
}

.round-points {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border: 2px solid var(--pass);
  border-radius: var(--radius-sm);
}

.round-points ul {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.round-points li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  overflow-wrap: anywhere;
}

.round-gain {
  display: flex;
  align-items: center;
  flex: none;
  gap: 8px;
}

.round-points .mine,
.round-points strong {
  color: var(--pass);
  font-weight: 700;
}

.choice-result {
  margin: 0;
  text-align: center;
  font-weight: 700;
}

.buzz-btn {
  align-self: center;
  width: min(240px, 70vw);
  aspect-ratio: 1;
  border: 6px solid var(--outline);
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--font-display);
  font-size: 40px;
  box-shadow: 0 10px 0 var(--outline);
  cursor: pointer;
  touch-action: manipulation;
}

.buzz-btn:active:not(:disabled) {
  transform: translateY(6px);
  box-shadow: 0 4px 0 var(--outline);
}

.buzz-key {
  display: block;
  margin-top: 4px;
  font-size: 13px;
  font-weight: 600;
  opacity: 0.7;
}

.buzz-btn:disabled {
  opacity: 0.7;
}

.buzz-mine,
.reveal {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px;
  border: 3px solid var(--accent);
  border-radius: var(--radius);
  text-align: center;
}

.buzz-mine strong {
  font-family: var(--font-display);
  font-size: 30px;
  color: var(--accent);
}

.reveal p {
  margin: 0;
}

.reveal-anime {
  font-family: var(--font-display);
  font-size: 22px;
}

.reveal-song {
  color: var(--muted);
}

.reveal-winner {
  font-weight: 700;
  color: var(--accent);
}

@media (prefers-reduced-motion: reduce) {
  .buzz-btn:active:not(:disabled) {
    transform: none;
  }
}

.play-pill {
  position: absolute;
  top: -12px;
  right: 16px;
  margin: 0;
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  background: var(--fail);
  color: var(--bg);
  font-size: 12px;
  font-weight: 700;
}

.skip-tag {
  color: var(--pass);
  font-family: var(--font-display);
  letter-spacing: -0.08em;
}

.standings {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.standings li > :first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}

.standings li {
  display: flex;
  justify-content: space-between;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
}

.standings li.mine {
  background: var(--surface-sunken);
  font-weight: 700;
}

.log-title {
  margin: 0;
  font-size: 1rem;
}

.play-main,
.play-side,
.play-scores,
.play-songs {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* A computer or a tablet on its side: the game on the left, scores and songs beside it, each scrolling on its own. */
@media (min-width: 860px) {
  .play-card.in-game {
    width: min(1500px, 100%);
    height: calc(100dvh - 32px);
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(300px, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 28px;
  }

  .in-game .play-main,
  .in-game .play-side {
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .in-game .play-side {
    padding-left: 24px;
    border-left: 2px solid var(--border);
  }

  .in-game .choice-list {
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  }

  .in-game .choice-list > :not(.choice-btn) {
    grid-column: 1 / -1;
  }

  .in-game .buzz-btn {
    width: min(380px, 48vh, 100%);
    margin: auto;
  }

  .in-game .reveal {
    padding: 32px 24px;
  }

  .in-game .reveal-anime {
    font-size: 34px;
  }

  .in-game .reveal-song {
    font-size: 20px;
  }
}

@media (min-width: 1240px) {
  .play-card.in-game {
    grid-template-columns: minmax(0, 1.25fr) minmax(230px, 0.6fr) minmax(340px, 1fr);
  }

  .in-game .play-side {
    display: contents;
  }

  .in-game .play-scores,
  .in-game .play-songs {
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding-left: 24px;
    border-left: 2px solid var(--border);
  }
}
</style>
