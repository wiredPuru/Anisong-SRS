import { NO_DECK_TARGET, type DeckTarget } from "./deckTarget";
import type { StudyScope } from "../composables/useStudySession";
import { ENDLESS_TIERS, parseAmount, tickedTiers, TIER_LABELS, tierShare, type PartyDifficulties, type PartyEndlessTier } from "./endlessDifficulties";
import type { ListenCatalogSong, ListenQueueEntry } from "./listenRequests";

/** What Listen can play: a deck, or new songs from outside the library. */
export type ListenScope = StudyScope | { type: "discover" };

/** Mirrors the server's DiscoverSong. */
export interface DiscoverSong extends ListenCatalogSong {
  annSongId: number;
  tier: PartyEndlessTier | null;
}

/** Songs to keep waiting; fewer than this asks for more. */
export const DISCOVER_AHEAD = 4;
/** The server takes at most this many waiting songs. */
export const DISCOVER_MAX_UPCOMING = 20;

/** A song Discover itself lined up; null for a deck song or a request. */
export function discoverSongOf(entry: ListenQueueEntry | null): DiscoverSong | null {
  if (!entry || entry.origin !== "deck" || entry.track.kind !== "catalog") return null;
  return "annSongId" in entry.track.song ? (entry.track.song as DiscoverSong) : null;
}

/** The saved mix; anything unreadable is Random. */
export function readStoredDifficulties(stored: string | null): PartyDifficulties {
  try {
    const value: unknown = JSON.parse(stored ?? "null");
    if (typeof value !== "object" || value === null) return null;
    const amounts = value as Record<string, unknown>;
    const kept = Object.fromEntries(
      ENDLESS_TIERS.flatMap((tier) => {
        const amount = parseAmount(String(amounts[tier] ?? ""));
        return amount === null ? [] : [[tier, amount]];
      }),
    ) as Exclude<PartyDifficulties, null>;
    return tickedTiers(kept).length ? kept : null;
  } catch {
    return null;
  }
}

/** "Random", "Easy", or "Easy 75%, Hard 25%". */
export function difficultyLabel(difficulties: PartyDifficulties): string {
  const ticked = tickedTiers(difficulties);
  if (!ticked.length) return "Random";
  if (ticked.length === 1) return TIER_LABELS[ticked[0]!];
  return ticked.map((tier) => `${TIER_LABELS[tier]} ${tierShare(difficulties, tier)}%`).join(", ");
}

/** Mirrors the server's DiscoverHistorySong. */
export interface DiscoverHistorySong {
  song: DiscoverSong;
  inLibrary: boolean;
  dismissed: boolean;
}

/** The current song when Discover found it, one played again from the history included. */
export function discoveredSong(entry: ListenQueueEntry | null): DiscoverSong | null {
  return entry?.track.kind === "catalog" && "annSongId" in entry.track.song ? (entry.track.song as DiscoverSong) : null;
}

/** The remembered deck; anything unreadable is No deck. */
export function readStoredDeck(stored: string | null): DeckTarget {
  const deckId = Number(stored);
  return Number.isSafeInteger(deckId) && deckId > 0 ? { mode: "existing", deckId } : NO_DECK_TARGET;
}
