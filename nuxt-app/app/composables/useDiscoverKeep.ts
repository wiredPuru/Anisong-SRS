import { reactive, ref, watch, type Ref } from "vue";
import { extractErrorMessage } from "./useApiError";
import { addCatalogSong } from "./useListenSongDownload";
import { deckTargetProblem, resolveDeckTarget, type DeckTarget } from "../utils/deckTarget";
import { readStoredDeck, type DiscoverSong } from "../utils/discover";

const DECK_STORAGE_KEY = "gaqSrs:discoverDeck";

interface SongState {
  /** Set once this page added the song. */
  cardId: number | null;
  decks: number[];
  inLibrary: boolean;
  dismissed: boolean;
  busy: boolean;
  message: { text: string; failed: boolean } | null;
}

/** Keeping, or never hearing again, the songs Discover finds. */
export function useDiscoverKeep(options: {
  current: Ref<DiscoverSong | null>;
  /** Moves on from the song playing. */
  next: () => void;
}) {
  const target = ref<DeckTarget>(readDeck());
  const states = reactive<Record<number, SongState>>({});
  /** The song just moved on from, for Undo while the next one plays. */
  const undoable = ref<DiscoverSong | null>(null);

  const stateOf = (song: DiscoverSong): SongState => {
    states[song.annSongId] ??= { cardId: null, decks: [], inLibrary: false, dismissed: false, busy: false, message: null };
    return states[song.annSongId]!;
  };

  function readDeck(): DeckTarget {
    try {
      return readStoredDeck(import.meta.server ? null : localStorage.getItem(DECK_STORAGE_KEY));
    } catch {
      return readStoredDeck(null);
    }
  }
  watch(target, (deck) => {
    if (deck.mode === "new") return;
    try {
      localStorage.setItem(DECK_STORAGE_KEY, deck.mode === "existing" ? String(deck.deckId) : "");
    } catch {
      // The deck stays picked for this visit.
    }
  });

  /** What Add would still do for a song; null once there is nothing left to do. */
  function addLabel(song: DiscoverSong): "Add to library" | "Add to deck" | null {
    const state = states[song.annSongId];
    if (!state?.inLibrary) return "Add to library";
    if (state.cardId === null || target.value.mode === "none") return null;
    return target.value.mode === "existing" && state.decks.includes(target.value.deckId) ? null : "Add to deck";
  }

  async function add(song: DiscoverSong) {
    const state = stateOf(song);
    if (state.busy || !addLabel(song)) return;
    const picked = target.value;
    const problem = deckTargetProblem(picked);
    if (problem) {
      state.message = { text: problem, failed: true };
      return;
    }
    state.busy = true;
    state.message = null;
    try {
      // The card comes first, so a song that can't be added leaves no empty deck.
      state.cardId ??= (await addCatalogSong(song, true)).id;
      state.inLibrary = true;
      state.message = { text: "Added to your library.", failed: false };
    } catch (error) {
      state.message = { text: extractErrorMessage(error, "Couldn't add the song to your library."), failed: true };
      state.busy = false;
      return;
    }
    try {
      const deckId = await resolveDeckTarget(picked, createDeck, (deck) => { target.value = deck; });
      if (deckId !== null) {
        await $fetch("/api/decks/cards", { method: "POST", body: { deckId, cardId: state.cardId } });
        state.decks.push(deckId);
        state.message = { text: "Added to your library and the deck.", failed: false };
      }
    } catch (error) {
      state.message = { text: `It's in your library, but not in the deck: ${extractErrorMessage(error, "the deck couldn't be changed.")}`, failed: true };
    } finally {
      state.busy = false;
    }
  }

  async function createDeck(name: string): Promise<number> {
    return (await $fetch<{ deck: { id: number } }>("/api/decks", { method: "POST", body: { name } })).deck.id;
  }

  async function setDismissed(song: DiscoverSong, dismissed: boolean) {
    const state = stateOf(song);
    if (state.busy) return;
    state.busy = true;
    state.message = null;
    try {
      await $fetch("/api/listen/discover/dismiss", { method: "POST", body: { song, dismissed } });
      state.dismissed = dismissed;
      if (!dismissed) {
        if (undoable.value?.annSongId === song.annSongId) undoable.value = null;
      } else if (options.current.value?.annSongId === song.annSongId) {
        options.next();
        undoable.value = song;
      }
    } catch (error) {
      state.message = { text: extractErrorMessage(error, "Couldn't save that. Try again."), failed: true };
    } finally {
      state.busy = false;
    }
  }

  // Undo lasts for one song. The move itself runs before `undoable` is set.
  watch(options.current, () => { undoable.value = null; }, { flush: "sync" });

  /** Takes on what the server knows about a listed song. */
  function learn(song: DiscoverSong, known: { inLibrary: boolean; dismissed: boolean }) {
    const state = stateOf(song);
    state.inLibrary ||= known.inLibrary;
    state.dismissed = known.dismissed;
  }

  return { target, states, undoable, addLabel, add, setDismissed, learn };
}
