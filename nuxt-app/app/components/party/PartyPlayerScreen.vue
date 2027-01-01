<script setup lang="ts">
import { revealFactLine } from "~/utils/partyRevealFacts";
import { otherUseLabels } from "~/utils/partyThemeHistory";
import { ordinal, slotWithOverall, versionCountLabel } from "~/utils/partyOptions";
import { downloadSongLog } from "~/utils/partySongExport";
import { signedPoints } from "~/utils/partyRoundPoints";

/** `preview` is the host looking at a player's phone: nothing in it can be pressed. */
const props = defineProps<{ player: ReturnType<typeof usePartyPlayer>; preview?: boolean }>();
const { view, state, clock, connected, notice, savedName, join, joinAgain, rename, buzz, buzzing, pickChoice, saveNumber, saveTyped, voteSkip, voting, nameTeam, lootSync, watching } = props.player;

/** A vote before the reveal waits for it. */
function skipLabel(voted: boolean, revealed: boolean): string {
  if (revealed) return voted ? "Voted to skip" : "Vote to skip";
  return voted ? "Skipping after the reveal" : "Skip after the reveal";
}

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

const settingsOpen = ref(false);
const newName = ref("");
const renameError = ref<string | null>(null);

function toggleSettings() {
  settingsOpen.value = !settingsOpen.value;
  newName.value = state.value?.me?.name ?? "";
  renameError.value = null;
}

async function submitRename() {
  renameError.value = await rename(newName.value);
  if (!renameError.value) settingsOpen.value = false;
}

const teamEvent = computed(() => state.value?.teamEvent ?? null);
/** Before and after its songs, a team event has the screen to itself. */
const eventScreen = computed(() => teamEvent.value !== null && teamEvent.value.phase !== "playing");

type Stage = "waiting" | "revealed" | "mine" | "queued" | "other" | "locked" | "cooling" | "ready" | "listen";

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
  if (buzzer.cooldownMs > 0) return "cooling";
  return "listen";
});

// Counted from when the state arrived, since a phone's clock can be off.
const cooldownLeft = ref(0);
watch(state, (current, _before, onCleanup) => {
  const wait = current?.buzzer.cooldownMs ?? 0;
  cooldownLeft.value = Math.ceil(wait / 1000);
  if (!wait) return;
  const endsAt = performance.now() + wait;
  const ticker = setInterval(() => (cooldownLeft.value = Math.max(1, Math.ceil((endsAt - performance.now()) / 1000))), 200);
  onCleanup(() => clearInterval(ticker));
}, { immediate: true });

const roundWord = computed(() => (state.value?.song?.video ? "question" : "song"));

const buzzerShown = computed(() => {
  const current = state.value;
  return Boolean(current?.song && current.buzzer.enabled && !current.choices && !current.typing && stage.value !== "revealed");
});

// These boxes keep their own text once shown, so the host's copy starts them over on every saved change.
const answerKey = computed(() => {
  const { song, choices, typing } = state.value ?? {};
  return JSON.stringify([song?.number, choices?.question, props.preview && [choices?.picked, typing?.saved, typing?.ready]]);
});

const buzzerText = computed(() => {
  const { answering, place, lockReason } = state.value!.buzzer;
  switch (stage.value) {
    case "mine":
      return { title: "You buzzed!", note: "Say your answer out loud." };
    case "queued":
      return { title: place === 1 ? "You're next!" : `Number ${place} in line`, note: `${answering} is answering now.` };
    case "other":
      return { title: "Hang on", note: `${answering} is answering.` };
    case "locked":
      if (lockReason === "host") return { title: "Buzzer locked", note: "The host locked your buzzer." };
      if (lockReason === "right") return { title: "Nice!", note: `You already got this ${roundWord.value}.` };
      return { title: "Not this one", note: `Wait for the next ${roundWord.value}.` };
    case "cooling":
      return { title: `Wait ${cooldownLeft.value}`, note: "You just answered. You can buzz again in a moment." };
    case "ready":
      return { title: "Buzz!", note: answering ? `${answering} is answering. Buzz to get in line!` : "Tap anywhere here" };
    default:
      return { title: "Get ready", note: "Buzzing opens in a moment." };
  }
});

const choiceResult = computed(() => {
  const choices = state.value?.choices;
  if (!choices || choices.picked === null || choices.correct === null) return null;
  if (!choices.guess) return choices.right ? "Your pick was right!" : `Not that one. It was ${choices.options[choices.correct]}.`;
  const said = choices.picked === choices.correct ? `It was ${choices.correct}.` : `You said ${choices.picked}, it was ${choices.correct}.`;
  const verdict = choices.result ? { exact: "Right on!", closest: "You were the closest!", near: "Close enough!" }[choices.result] : "Not quite.";
  return `${verdict} ${said}`;
});

const finishLine = computed(() => {
  const over = state.value?.over;
  if (!over || over.place === null) return null;
  const points = `${over.score} point${over.score === 1 ? "" : "s"}`;
  return `${over.team ? `Team ${over.team}` : "You"} finished ${ordinal(over.place)} of ${over.of} with ${points}.`;
});

const slotLabel = computed(() => {
  const { answer, themeNote } = state.value ?? {};
  if (!answer?.slot) return "";
  return [slotWithOverall(formatThemeSlotLabel(answer.slot), themeNote), versionCountLabel(themeNote)].filter(Boolean).join(", ");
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
  <main class="play" :inert="preview">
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

    <PartyLootScreen v-else-if="state?.loot" :me="state.me" :sync="lootSync" :watching="watching" />

    <section v-else class="play-card in-game">
      <p v-if="!connected" class="play-pill" role="status">Reconnecting...</p>
      <div class="play-main">
        <button
          v-if="state?.skipVote"
          type="button"
          class="skip-btn"
          :class="{ voted: state.skipVote.voted }"
          :aria-pressed="state.skipVote.voted"
          :disabled="voting"
          @click="voteSkip"
        >
          <template v-if="state.skipVote.direct">⏭ Skip song</template>
          <template v-else>&gt;&gt; {{ skipLabel(state.skipVote.voted, stage === "revealed") }} ({{ state.skipVote.votes }} of {{ state.skipVote.needed }})</template>
        </button>

        <PartySongProgress v-if="state?.song && !state.over && !eventScreen" :key="state.song.number" :clock="clock" />

        <header class="me-panel">
          <div class="me-row">
            <h1 class="me-name">{{ state?.me?.name ?? savedName }}</h1>
            <!-- Always there, so points arriving never move the buzzer. -->
            <p class="earned" role="status">
              <template v-if="state?.earned && !eventScreen">
                <strong :class="{ minus: state.earned.points < 0 }">{{ signedPoints(state.earned.points) }}</strong>
                <PartyMarkTags v-if="state.earned.marks.length" :marks="state.earned.marks" :labelled="state.earned.marks.length === 1" />
                <span v-else>this {{ roundWord }}</span>
              </template>
              <span v-else-if="stage === 'revealed' && !eventScreen">No points this time</span>
            </p>
            <!-- Their own score stands still until the event is over. -->
            <p v-if="!teamEvent || teamEvent.phase === 'scores'" class="score"><strong>{{ state?.me?.score ?? 0 }}</strong> pts</p>
            <button type="button" class="gear-btn" aria-label="Settings" title="Settings" :aria-expanded="settingsOpen" @click="toggleSettings">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
                <circle cx="15" cy="7" r="2.2" />
                <circle cx="9" cy="17" r="2.2" />
              </svg>
            </button>
          </div>
          <form v-if="settingsOpen" class="play-form" @submit.prevent="submitRename">
            <label class="play-field">
              <span>Your name</span>
              <input v-model="newName" maxlength="24" autocomplete="nickname" required />
            </label>
            <p v-if="renameError" class="play-error" role="alert">{{ renameError }}</p>
            <div class="play-actions">
              <button type="submit" class="play-btn" :disabled="!newName.trim()">Save</button>
              <button type="button" class="play-btn play-btn-secondary" @click="settingsOpen = false">Close</button>
            </div>
          </form>
        </header>

        <PartyTeamPhone v-if="teamEvent" :event="teamEvent" :me="state?.me?.id ?? null" :name="nameTeam" />

        <section v-if="state?.over" class="thanks" role="status">
          <MascotKai pose="cheer" size="companion" />
          <h2 class="thanks-title">Thanks for playing, {{ state.me?.name ?? savedName }}!</h2>
          <p v-if="finishLine" class="thanks-place">{{ finishLine }}</p>
          <template v-if="state.log.length">
            <p>Want to keep the songs? Save the list with every anime, song and artist.</p>
            <button type="button" class="play-btn" @click="downloadSongLog(state.log)">Save the song list</button>
          </template>
        </section>

        <template v-else-if="!eventScreen">
        <div v-if="state?.song?.video || stage === 'waiting' || (stage === 'listen' && !buzzerShown)" class="progress">
          <p v-if="state?.song?.video" class="song">{{ state.song.video }}</p>
          <p v-if="stage === 'waiting'" class="play-note">Waiting for the host to start the game.</p>
          <p v-else-if="stage === 'listen' && !buzzerShown" class="play-note">
            <template v-if="state?.song?.video">Watch the screen and call out your guess!</template>
            <template v-else>{{ state?.typing ? "Listen and type your answers!" : "Listen and guess! Buzzers are off for now." }}</template>
          </p>
        </div>

        <div v-if="state?.choices && state.phase === 'guessing'" class="choice-list" role="group" aria-labelledby="choice-question">
          <h2 id="choice-question" class="choice-question">{{ state.choices.question }}</h2>
          <PartyNumberAnswer
            v-if="state.choices.guess"
            :key="answerKey"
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
            :aria-pressed="state.choices.picked === index"
            @click="pickChoice(index)"
          >
            <span class="choice-letter">{{ "ABCDEF"[index] }}</span>
            {{ option }}
          </button>
          <p v-if="!state.choices.guess && state.choices.picked !== null" class="play-note">You can change your pick until the reveal.</p>
        </div>
        <p v-else-if="choiceResult" class="choice-result" role="status">
          {{ choiceResult }}
        </p>

        <PartyTypedAnswers v-if="state?.typing && state.song" :key="preview ? answerKey : state.song.number" :typing="state.typing" :song="state.song.number" :save="saveTyped" />

        <!-- One button for the whole song: it changes what it says, never where it is. -->
        <button v-if="buzzerShown" type="button" class="buzz-btn" :class="`is-${stage}`" :disabled="stage !== 'ready' || buzzing" @click="buzz">
          <strong>{{ buzzerText.title }}</strong>
          <span aria-live="polite">{{ buzzerText.note }}</span>
        </button>
        <div v-else-if="stage === 'revealed' && state?.answer" class="reveal" role="status">
          <p class="reveal-anime">{{ state.answer.anime }}</p>
          <p v-if="state.answer.animeRomaji !== state.answer.anime" class="reveal-extra">{{ state.answer.animeRomaji }}</p>
          <p class="reveal-song">
            {{ [slotLabel, state.answer.song, state.answer.artist].filter(Boolean).join(" - ") }}
          </p>
          <p v-if="state.lootOwner" class="reveal-owner">{{ state.lootOwner === state.me?.name ? "Your card!" : `${state.lootOwner}'s card` }}</p>
          <p v-if="alsoUsed.length" class="reveal-same">Also {{ alsoUsed.join(", ") }}</p>
          <p v-if="revealFactLine(state.answer.facts)" class="reveal-extra">{{ revealFactLine(state.answer.facts) }}</p>
          <p class="reveal-winner">
            {{ state.buzzer.winner ? (state.buzzer.winner === state.me?.name ? "You got it!" : `${state.buzzer.winner} got it!`) : "Check the screen!" }}
          </p>
        </div>
        </template>
      </div>

      <div class="play-songs">
        <PartyThemeHistory v-if="stage === 'revealed' && !state?.over && !eventScreen && state?.themeHistory" :shows="state.themeHistory" />

        <PartySongLog v-if="state" :entries="state.log" :my-id="state.me?.id ?? null" />
      </div>
    </section>
  </main>
</template>

<style scoped>
/* The host panel's lifted greys and toned panels, so each part stands out by colour. */
.play {
  --bg: #191c25;
  --surface: #232733;
  --surface-raised: #323747;
  --surface-sunken: #161922;
  --border: rgba(255, 255, 255, 0.22);
  --tone-me: #ff9ec4;
  --tone-status: #6cb2ff;
  --tone-answer: #b79bff;
  --tone-reveal: #7ee0a1;
  --tone-songs: #ffd166;
  --buzzer: #ff6f7f;
  --buzzer-edge: #c23b4d;
  --buzzer-ink: #2b070d;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: var(--bg);
}

/* Centred, a growing song log would push the buzzer up. */
.play:has(.in-game) {
  align-items: flex-start;
}

.me-panel,
.thanks,
.progress,
.choice-list,
.reveal,
.play-songs {
  padding: 14px 16px;
  border: 2px solid color-mix(in srgb, var(--tone) 50%, transparent);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--tone) 13%, var(--surface));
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

.play-card.in-game {
  padding: 0;
  gap: 14px;
  border: none;
  background: none;
  box-shadow: none;
}

.thanks {
  --tone: var(--tone-songs);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
}

.thanks p,
.thanks-title {
  margin: 0;
}

.thanks-title {
  font-family: var(--font-display);
  font-size: 24px;
  overflow-wrap: anywhere;
}

.thanks-place {
  color: var(--tone-songs);
  font-size: 18px;
  font-weight: 700;
}

.me-panel {
  --tone: var(--tone-me);
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-block: 4px;
}

.me-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.me-row p {
  margin: 0;
}

.me-name {
  /* A long name gives way to the points before they do. */
  flex: 0 1000 auto;
  min-width: 3em;
  max-width: 40%;
  margin: 0;
  overflow: hidden;
  color: var(--muted);
  font-size: 14px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.earned {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
  color: var(--muted);
  font-size: 13px;
  white-space: nowrap;
}

.earned strong {
  font-family: var(--font-display);
  font-size: 22px;
  line-height: 1;
  color: var(--pass);
}

.earned strong.minus {
  color: var(--fail);
}

.earned :deep(.mark-tags) {
  flex-wrap: nowrap;
  font-size: 12px;
}

.gear-btn {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  margin-right: -8px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: none;
  color: var(--muted);
  cursor: pointer;
}

.gear-btn svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}

.play-header {
  display: flex;
  align-items: center;
  gap: 14px;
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

.reveal .reveal-owner,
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

.me-panel .play-form {
  padding-bottom: 10px;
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

/* Stays in reach however far the page is scrolled. */
.skip-btn {
  position: sticky;
  top: 8px;
  z-index: 2;
  width: 100%;
  min-height: 60px;
  padding: 12px 16px;
  border: 3px solid var(--tone-songs);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--tone-songs) 22%, var(--surface));
  color: var(--tone-songs);
  font-family: var(--font-sans);
  font-size: 20px;
  font-weight: 700;
  cursor: pointer;
  touch-action: manipulation;
}

.skip-btn.voted {
  background: var(--tone-songs);
  color: var(--bg);
}

.skip-btn:disabled {
  cursor: default;
}

.score {
  flex-shrink: 0;
  color: var(--muted);
  font-size: 13px;
}

.score strong {
  font-family: var(--font-display);
  font-size: 20px;
  color: var(--text);
}

.progress {
  --tone: var(--tone-status);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.song {
  margin: 0;
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.choice-list {
  --tone: var(--tone-answer);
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

.choice-result {
  margin: 0;
  text-align: center;
  font-weight: 700;
}

/* The reveal takes the buzzer's place at the same size, so nothing below it jumps either. */
.buzz-btn,
.reveal {
  min-height: clamp(280px, 52dvh, 560px);
}

.buzz-btn {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px;
  border: 3px solid var(--buzzer-edge);
  border-radius: 24px;
  background: var(--buzzer);
  color: var(--buzzer-ink);
  font-family: var(--font-sans);
  font-size: 16px;
  font-weight: 700;
  box-shadow: inset 0 -12px 0 var(--buzzer-edge);
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.buzz-btn strong {
  font-family: var(--font-display);
  font-size: 34px;
}

.buzz-btn.is-ready strong {
  font-size: 64px;
}

.buzz-btn:active:not(:disabled) {
  filter: brightness(1.12);
  box-shadow: inset 0 -4px 0 var(--buzzer-edge);
}

.buzz-btn:not(.is-ready) {
  border-color: var(--border);
  background: var(--surface-raised);
  color: var(--text);
  box-shadow: none;
  cursor: default;
}

.buzz-btn.is-mine {
  border-color: var(--pass);
  background: color-mix(in srgb, var(--pass) 24%, var(--surface));
}

.buzz-btn.is-queued {
  border-color: var(--tone-songs);
  background: color-mix(in srgb, var(--tone-songs) 18%, var(--surface));
}

.reveal {
  --tone: var(--tone-reveal);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-align: center;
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

.play-pill {
  position: absolute;
  z-index: 3;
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

.play-main,
.play-songs {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.play-songs {
  --tone: var(--tone-songs);
}

/* On one column the show's long list would bury who got the points. */
@media (max-width: 859px) {
  .play-songs :deep(.song-log) {
    order: -1;
  }
}

/* A computer or a tablet on its side: the game on the left, songs beside it, each scrolling on its own. */
@media (min-width: 860px) {
  .play-card.in-game {
    width: min(1400px, 100%);
    height: calc(100dvh - 32px);
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(320px, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 18px;
  }

  .in-game .play-main,
  .in-game .play-songs {
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .in-game .play-main > * {
    flex: none;
  }

  .skip-btn {
    top: 0;
  }

  .in-game .choice-list {
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  }

  .in-game .choice-list > :not(.choice-btn) {
    grid-column: 1 / -1;
  }

  .in-game .reveal-anime {
    font-size: 34px;
  }

  .in-game .reveal-song {
    font-size: 20px;
  }
}
</style>
