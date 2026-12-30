<script setup lang="ts">
import type { PartyAnswer } from "~/composables/usePartyDisplay";
import { otherTitles } from "~/utils/answerReveal";
import { revealFactLine } from "~/utils/partyRevealFacts";

// The answer card on a phone: the picture is too small to cover, so the same
// facts take the space under it, inside the Now playing bar.
const props = defineProps<{ answer: PartyAnswer; result?: "pass" | "fail" | null }>();
const emit = defineEmits<{ details: [] }>();

const titles = computed(() => otherTitles(props.answer));
const factLine = computed(() => revealFactLine(props.answer.facts));
const coverFailed = ref(false);
watch(() => props.answer.coverImageUrl, () => (coverFailed.value = false));
</script>

<template>
  <div class="answer-panel">
    <div class="answer-top">
      <div v-if="answer.coverImageUrl && !coverFailed" class="answer-cover">
        <NetworkImage :src="answer.coverImageUrl" alt="" @error="coverFailed = true" />
      </div>
      <div class="answer-text">
        <div class="answer-labels">
          <span class="answer-slot">{{ formatThemeSlotLabel(answer.themeSlot) }}</span>
          <span v-if="result" class="answer-result" :class="result">{{ result === "pass" ? "✓ Got it" : "✕ Missed" }}</span>
        </div>
        <p class="answer-title">{{ answer.animeTitleEnglish }}</p>
        <p v-if="titles.romaji" class="answer-sub">{{ titles.romaji }}</p>
        <p v-if="titles.native" class="answer-sub" lang="ja">{{ titles.native }}</p>
        <p class="answer-song"><strong>{{ answer.songTitle }}</strong> {{ answer.artistName }}</p>
      </div>
    </div>
    <p v-if="factLine || answer.facts.tags.length" class="answer-facts">
      <span v-if="factLine">{{ factLine }}</span>
      <span v-for="tag in answer.facts.tags" :key="tag" class="answer-tag">{{ tag }}</span>
    </p>
    <button type="button" class="answer-more" @click="emit('details')">All details</button>
  </div>
</template>

<style scoped>
.answer-panel {
  display: grid;
  gap: 10px;
  min-width: 0;
  animation: panel-in 320ms ease-out;
}

.answer-panel p {
  margin: 0;
}

.answer-top {
  display: flex;
  gap: 14px;
}

.answer-cover {
  flex: none;
  width: 84px;
  height: 120px;
  overflow: hidden;
  border: 2px solid var(--outline);
  border-radius: 12px;
}

.answer-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.answer-text {
  display: grid;
  align-content: start;
  gap: 4px;
  min-width: 0;
}

.answer-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
}

.answer-slot,
.answer-result {
  padding: 2px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
}

.answer-result {
  border-color: currentColor;
}

.answer-result.pass {
  color: var(--pass);
}

.answer-result.fail {
  color: var(--fail);
}

.answer-title {
  font: 700 21px/1.15 var(--font-display);
  overflow-wrap: anywhere;
}

.answer-sub {
  color: var(--muted);
  font-size: 14px;
}

.answer-song {
  margin-top: 2px;
  font-size: 15px;
}

.answer-song strong {
  color: var(--accent);
}

.answer-facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 7px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
}

.answer-tag {
  padding: 1px 9px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  font-weight: 400;
}

.answer-more {
  justify-self: start;
  min-height: 36px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: rgba(var(--lift-rgb), 0.06);
  color: var(--text);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}

@keyframes panel-in {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .answer-panel {
    animation: none;
  }
}
</style>
