import type { PartyHostState } from "~/composables/usePartyHost";
import type { PartyPlayerState } from "~/composables/usePartyPlayer";

const HIDDEN = "Hidden";

type QueueItem = PartyHostState["queue"][number];

function hideItem(item: QueueItem): QueueItem {
  if (item.video) return item;
  const answer = { ...item.answer, animeTitleEnglish: HIDDEN, animeTitleRomaji: HIDDEN, animeTitleNative: HIDDEN, songTitle: HIDDEN, artistName: HIDDEN, themeSlot: "", coverImageUrl: null };
  return { ...item, answer, aniListId: null, lootOwner: null };
}

/** The game with nothing in it that would help a host who is also playing: songs not revealed yet, and what the others typed. */
export function hideAnswers(state: PartyHostState): PartyHostState {
  const revealed = state.phase === "revealed";
  const open = (index: number) => index < state.index || (index === state.index && revealed);
  return {
    ...state,
    queue: state.queue.map((item, index) => (open(index) ? item : hideItem(item))),
    typed: revealed ? state.typed : {},
  };
}

/** Someone else's phone without what they answered, until the reveal. */
export function hidePhoneAnswers(state: PartyPlayerState): PartyPlayerState {
  if (state.phase === "revealed") return state;
  return {
    ...state,
    typing: state.typing && { ...state.typing, saved: null },
    choices: state.choices && { ...state.choices, picked: null },
  };
}
