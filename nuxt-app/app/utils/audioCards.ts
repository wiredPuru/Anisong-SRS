import { shallowReactive } from "vue";

// Cards the user switched to audio since the page was loaded. Kept in memory
// only, so a refresh lets them try their video again. Written by clicks alone,
// never while rendering on the server.
const keptAsAudio = shallowReactive(new Set<number>());

export function keepAsAudio(cardId: number) {
  keptAsAudio.add(cardId);
}

export function stopKeepingAsAudio(cardId: number) {
  keptAsAudio.delete(cardId);
}

/** Whether a card plays its audio: marked that way for good, or switched to it since the last refresh. */
export function playsAsAudio(card: { id: number; playsAsAudio?: boolean }): boolean {
  return card.playsAsAudio === true || keptAsAudio.has(card.id);
}
