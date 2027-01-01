import { db } from "../db/client.ts";
import { anime } from "../db/schema.ts";
import { familyOfShow, loadLibrarySeries, loadSeries } from "./animeSeries.ts";
import { franchiseNames, type FranchiseShow } from "./franchises.ts";
import { pickCatalogShows, pickLibraryShows } from "./partyLootPick.ts";
import type { LootSetup } from "./partyLootSetup.ts";
import type { PartyQueueItem } from "./partyGame.ts";
import { listEndlessCandidates } from "./partySources.ts";
import { fetchCatalogBatch, popularSongsLoader, resolveQueue } from "./partyStore.ts";
import { assertOnline } from "./networkMode.ts";
import { popularityCutoffs } from "./popularityCutoffs.ts";
import { seriesTitle } from "./seriesName.ts";

export interface LootSongs {
  songs: PartyQueueItem[];
  /** What each song's card says: its series, never the season it is from. */
  titles: string[];
}

const libraryShows = (): FranchiseShow[] =>
  db.select().from(anime).all().map(({ aniListId, titleRomaji, titleEnglish }) => ({ aniListId, romaji: titleRomaji, english: titleEnglish }));

function cardTitles(songs: PartyQueueItem[], known: FranchiseShow[]): string[] {
  const shows = songs.flatMap(({ aniListId, answer }) => (aniListId === undefined ? [] : [{ aniListId, romaji: answer.animeTitleRomaji, english: answer.animeTitleEnglish }]));
  const names = franchiseNames([...shows, ...known], familyOfShow);
  return songs.map(({ aniListId, answer }) => names.get(aniListId ?? 0) ?? seriesTitle(answer.animeTitleEnglish || answer.animeTitleRomaji));
}

/** The songs for a box, one per series. `onFound` hears how many there are so far, and answers whether they are still wanted. */
export async function findLootSongs({ titles, songs }: Pick<LootSetup, "titles" | "songs">, onFound: (total: number) => boolean): Promise<LootSongs> {
  const { difficulties, filters, outsideLibrary, downloadedOnly, deckId, popularity } = songs;
  if (outsideLibrary) assertOnline();
  const popular = popularity === "any" ? null : await popularSongsLoader.load(popularity);
  if (popularity !== "any" && !popular) throw new Error("The popular songs could not be looked up. Try again in a minute, or choose Any.");
  const known = libraryShows();

  if (outsideLibrary) {
    const unknownLabels = new Set<string>();
    const found = await pickCatalogShows(
      titles,
      async (seen, count) => {
        const { result, note } = await fetchCatalogBatch(count, { difficulties, filters, popular, queued: () => seen, unknownLabels });
        if (result === "noMatch") return { songs: [], done: true };
        await loadSeries(result.flatMap(({ aniListId }) => aniListId ?? []));
        return { songs: result, done: note.usedUp === true };
      },
      (all) => cardTitles(all, known).map((name) => name.toLowerCase()),
      onFound,
    );
    return { songs: found, titles: cardTitles(found, known) };
  }
  // For the next box: shows AniList has not been asked about go by their names in this one.
  void loadLibrarySeries(known.map(({ aniListId }) => aniListId));
  const names = franchiseNames(known, familyOfShow);
  const candidates = listEndlessCandidates(deckId === null ? { type: "all" } : { type: "created", id: deckId }, filters).map((candidate) => ({
    ...candidate,
    series: names.get(candidate.song?.aniListId ?? 0),
  }));
  const found = pickLibraryShows({
    candidates: popular ? candidates.filter(({ song }) => song && popular.has(song)) : candidates,
    difficulties,
    cutoffs: popularityCutoffs(),
    downloadedOnly,
    mix: filters?.themeMix ?? null,
    count: titles,
    resolve: (cardIds) => resolveQueue(cardIds, downloadedOnly).items,
  });
  return { songs: found, titles: cardTitles(found, known) };
}
