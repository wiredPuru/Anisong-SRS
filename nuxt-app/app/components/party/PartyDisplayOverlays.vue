<script setup lang="ts">
import type { RuleColor } from "#shared/partyRules";
import type { PartyBanner, PartyJoinInfo, PartyRoundPoint, PartyScoreRow, PartySkipVote } from "~/composables/usePartyDisplay";
import type { TeamEventView } from "~/utils/partyTeamEvent";
import { roundPointsByRow, signedPoints } from "~/utils/partyRoundPoints";

const props = defineProps<{
  scoreboard: PartyScoreRow[] | null;
  roundPoints: PartyRoundPoint[];
  skipVote: PartySkipVote | null;
  rules: string | null;
  ruleColors: RuleColor[];
  rulesSize: number;
  banner: PartyBanner | null;
  join: PartyJoinInfo | null;
  answering: string | null;
  waiting: string[];
  teamEvent?: TeamEventView | null;
  // Layout mode: empty pieces show samples so they can be placed.
  arranging?: boolean;
}>();

const board = computed(() => props.scoreboard ?? (props.arranging ? SAMPLE_PLAYERS : null));
const round = computed(() => roundPointsByRow(board.value ?? [], props.scoreboard ? props.roundPoints : SAMPLE_ROUND));
const marks = computed(() => new Map((props.scoreboard ? props.roundPoints : SAMPLE_ROUND).map((row) => [row.id, row.marks])));
const votedSkip = (id: number) => props.skipVote?.votes.includes(id) ?? false;
const rulesShown = computed(() => props.rules?.trim() || (props.arranging ? SAMPLE_RULES : null));
const joinShown = computed(() => props.join ?? (props.arranging ? SAMPLE_JOIN : null));
const joinAddress = computed(() => joinShown.value?.urls[0]?.replace(/^https?:\/\//, "") ?? null);

const BANNER_MS = 4000;
const TICK_MS = 250;

const now = ref(Date.now());
let ticker: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  ticker = setInterval(() => {
    now.value = Date.now();
  }, TICK_MS);
});
onBeforeUnmount(() => {
  if (ticker) clearInterval(ticker);
});

const { isHidden } = usePartyLayout();
const buzzName = computed(() => props.answering ?? (props.arranging ? SAMPLE_BUZZER : null));
const bannerText = computed(() => (showBanner.value && props.banner ? props.banner.text : props.arranging ? SAMPLE_BANNER : null));
const showBanner = computed(() => Boolean(props.banner && now.value - props.banner.shownAt < BANNER_MS));
</script>

<template>
  <div class="overlays">
    <PartyLayoutFrame v-if="teamEvent || board || rulesShown" piece="scoreboard">
      <aside class="scoreboard" aria-label="Scoreboard">
        <template v-if="teamEvent">
          <PartyTeamScores :event="teamEvent" />
          <p v-if="skipVote?.votes.length" class="skip-count" role="status">&gt;&gt; Skip: {{ skipVote.votes.length }} of {{ skipVote.needed }} votes</p>
        </template>
        <PartyRulesCard v-else-if="rulesShown" :text="rulesShown" :colors="ruleColors" :size="rulesSize" :divided="Boolean(board)" />
        <template v-if="board && !teamEvent">
          <ol class="scoreboard-list">
            <li v-for="(player, index) in board" :key="player.id" class="scoreboard-item" :class="{ team: player.memberRows }">
              <div class="scoreboard-row" :class="{ leader: index === 0 && player.score > 0, 'team-row': player.memberRows }">
                <span class="scoreboard-rank">{{ index + 1 }}</span>
                <span class="scoreboard-who">
                  <span class="scoreboard-name">{{ player.name }}<span v-if="votedSkip(player.id)" class="skip-tag" role="img" aria-label="Voted to skip">&gt;&gt;</span></span>
                  <span v-if="round.get(player.id) || marks.get(player.id)?.length" class="scoreboard-gain">
                    <span v-if="round.get(player.id)" class="scoreboard-round" :class="{ minus: round.get(player.id)! < 0 }" title="Points this round">{{ signedPoints(round.get(player.id)!) }}</span>
                    <PartyMarkTags :marks="marks.get(player.id) ?? []" />
                  </span>
                </span>
                <span class="scoreboard-score">{{ player.score }}</span>
              </div>
              <ol v-if="player.memberRows?.length" class="team-members">
                <li v-for="member in player.memberRows" :key="member.id" class="team-member">
                  <span class="scoreboard-who">
                  <span class="scoreboard-name">{{ member.name }}<span v-if="votedSkip(member.id)" class="skip-tag" role="img" aria-label="Voted to skip">&gt;&gt;</span></span>
                  <span v-if="round.get(member.id) || marks.get(member.id)?.length" class="scoreboard-gain">
                    <span v-if="round.get(member.id)" class="scoreboard-round" :class="{ minus: round.get(member.id)! < 0 }" title="Points this round">{{ signedPoints(round.get(member.id)!) }}</span>
                    <PartyMarkTags :marks="marks.get(member.id) ?? []" />
                  </span>
                </span>
                  <span class="scoreboard-score">{{ member.score }}</span>
                </li>
              </ol>
            </li>
            <li v-if="!board.length" class="scoreboard-empty">No players yet</li>
          </ol>
          <p v-if="skipVote?.votes.length" class="skip-count" role="status">&gt;&gt; Skip: {{ skipVote.votes.length }} of {{ skipVote.needed }} votes</p>
        </template>
      </aside>
    </PartyLayoutFrame>

    <div v-if="answering && !isHidden('buzz')" class="buzz-layer" aria-hidden="true" />
    <PartyLayoutFrame v-if="buzzName" piece="buzz">
      <div class="buzz-card" role="status">
        <p class="kai-banner kai-banner-pass buzz-name">{{ buzzName }}</p>
        <p class="buzz-label">buzzed in!</p>
        <p v-if="waiting.length" class="buzz-waiting">Next: {{ waiting.join(", ") }}</p>
      </div>
    </PartyLayoutFrame>

    <PartyLayoutFrame v-if="joinShown" piece="join">
      <p class="join-chip">
        Join<template v-if="joinAddress"> at <strong>{{ joinAddress }}</strong></template>
      </p>
    </PartyLayoutFrame>

    <div v-if="showBanner && !isHidden('banner')" :key="banner?.shownAt" class="banner-layer" aria-hidden="true" />
    <PartyLayoutFrame v-if="bannerText" :key="`b${banner?.shownAt}`" piece="banner">
      <p class="kai-banner kai-banner-pass banner-text">{{ bannerText }}</p>
    </PartyLayoutFrame>
  </div>
</template>

<style scoped>
.overlays {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.join-chip {
  margin: 0;
  padding: 6px 16px;
  border: 2px solid var(--outline);
  border-radius: var(--radius-pill);
  background: var(--glass-surface-panel);
  font-size: clamp(13px, 1.2vw, 1.85vh);
}

.join-chip strong {
  font-family: var(--font-display);
  color: var(--accent);
}

.scoreboard {
  width: calc(min(40vh, 34vw) * var(--piece-width, 1));
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: clamp(10px, 1.2vw, 1.6vh);
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--glass-surface-panel);
  box-shadow: var(--shadow-soft);
}

.scoreboard-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.scoreboard-row {
  display: grid;
  grid-template-columns: 1.1em 1fr auto;
  align-items: center;
  gap: 8px;
  font-size: clamp(16px, 1.6vw, 2.59vh);
}

.scoreboard-item.team {
  padding: 8px 10px;
  border: 2px solid var(--outline);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--accent) 10%, transparent);
}

.team-row {
  font-size: 1.25em;
}

.team-members {
  margin: 6px 0 0;
  padding: 6px 0 0 1.6em;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 3px;
  border-top: 1px dashed var(--border);
}

.team-member {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
  font-size: 0.85em;
}

.scoreboard-row.leader .scoreboard-name {
  color: var(--accent);
}

.scoreboard-score {
  color: var(--accent);
}

.scoreboard-rank {
  color: var(--muted);
}

.scoreboard-who {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.scoreboard-gain {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 0.2em;
}

.scoreboard-gain .scoreboard-round {
  padding: 0 0.4em;
  font-size: 0.65em;
}

.scoreboard-gain .mark-tags {
  font-size: 0.56em;
}

.scoreboard-name {
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.15;
  font-weight: 700;
}

.scoreboard-score {
  font-family: var(--font-display);
  font-variant-numeric: tabular-nums;
}

/* Points from the song on screen; they clear when the next one starts. */
.scoreboard-round {
  padding: 0 0.5em;
  border: 2px solid currentColor;
  border-radius: var(--radius-pill);
  color: var(--pass);
  font-family: var(--font-display);
  font-size: 0.75em;
  font-variant-numeric: tabular-nums;
}

.scoreboard-round.minus {
  color: var(--fail);
}

.skip-tag {
  margin-left: 0.35em;
  color: var(--pass);
  font-family: var(--font-display);
  letter-spacing: -0.08em;
  white-space: nowrap;
}

.skip-count {
  margin: 0.4em 0 0;
  color: var(--pass);
  font-size: 0.75em;
  font-weight: 700;
}

.scoreboard-empty {
  color: var(--muted);
}

.buzz-layer {
  position: absolute;
  inset: 0;
  background: var(--scrim);
  animation: banner-in 200ms ease-out;
}

.buzz-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.buzz-card p {
  margin: 0;
}

.buzz-name {
  max-width: 90vw;
  font-size: clamp(40px, 8vw, 12.96vh);
  text-align: center;
  overflow-wrap: anywhere;
}

.buzz-label {
  font-family: var(--font-display);
  font-size: clamp(22px, 3vw, 4.81vh);
  color: var(--text-on-scrim);
  text-shadow: var(--text-shadow-overlay);
}

.buzz-waiting {
  max-width: 80vw;
  font-size: clamp(16px, 2vw, 3.2vh);
  font-weight: 700;
  text-align: center;
  overflow-wrap: anywhere;
  color: var(--text-on-scrim);
  text-shadow: var(--text-shadow-overlay);
}

.banner-layer {
  position: absolute;
  inset: 0;
  background: var(--scrim);
  animation: banner-in 300ms ease-out;
}

.banner-text {
  max-width: 90vw;
  font-size: clamp(36px, 7vw, 11.11vh);
  text-align: center;
}

@keyframes banner-in {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .banner-layer,
  .buzz-layer {
    animation: none;
  }
}
</style>
