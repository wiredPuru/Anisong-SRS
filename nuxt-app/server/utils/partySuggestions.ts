import { db } from "../db/client.ts";
import { anime, artist, song } from "../db/schema.ts";
import type { PartyQueueItem } from "./partyGame.ts";
import { suggestNames, type SuggestionSource, type SuggestField } from "./partyTyping.ts";

type Sources = Record<SuggestField, SuggestionSource[]>;

// Every phone asks on nearly every letter, so the library is read once a minute.
const REFRESH_MS = 60_000;
let cached: { at: number; sources: Sources } | null = null;

function librarySources(): Sources {
  if (cached && Date.now() - cached.at < REFRESH_MS) return cached.sources;
  const sources: Sources = {
    anime: db
      .select({ english: anime.titleEnglish, romaji: anime.titleRomaji, native: anime.titleNative })
      .from(anime)
      .all()
      .map(({ english, romaji, native }) => ({ names: [english, romaji, native] })),
    song: db.select({ title: song.title }).from(song).all().map(({ title }) => ({ names: [title] })),
    artist: db.select({ name: artist.name }).from(artist).all().filter(({ name }) => name !== "Unknown Artist").map(({ name }) => ({ names: [name] })),
  };
  cached = { at: Date.now(), sources };
  return sources;
}

function queueNames(field: SuggestField, { answer }: PartyQueueItem): string[] {
  if (field === "song") return [answer.songTitle];
  if (field === "artist") return [answer.artistName];
  return [answer.animeTitleEnglish, answer.animeTitleRomaji, answer.animeTitleNative];
}

/** The queue joins the library, or a song from outside it would be the one name never suggested. */
export function partySuggestions(field: SuggestField, query: string, queue: readonly PartyQueueItem[]): string[] {
  return suggestNames([...librarySources()[field], ...queue.map((item) => ({ names: queueNames(field, item) }))], query);
}
