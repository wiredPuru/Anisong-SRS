import { pickCatalogShows, pickLibraryShows } from "./partyLootPick.ts";
import type { LootSetup } from "./partyLootSetup.ts";
import type { PartyQueueItem } from "./partyGame.ts";
import { listEndlessCandidates } from "./partySources.ts";
import { fetchCatalogBatch, popularSongsLoader, resolveQueue } from "./partyStore.ts";
import { assertOnline } from "./networkMode.ts";
import { popularityCutoffs } from "./popularityCutoffs.ts";

/** The songs for a box, one per show. `onFound` hears how many there are so far, and answers whether they are still wanted. */
export async function findLootSongs({ titles, songs }: Pick<LootSetup, "titles" | "songs">, onFound: (total: number) => boolean): Promise<PartyQueueItem[]> {
  const { difficulties, filters, outsideLibrary, downloadedOnly, deckId, popularity } = songs;
  if (outsideLibrary) assertOnline();
  const popular = popularity === "any" ? null : await popularSongsLoader.load(popularity);
  if (popularity !== "any" && !popular) throw new Error("The popular songs could not be looked up. Try again in a minute, or choose Any.");

  if (outsideLibrary) {
    const unknownLabels = new Set<string>();
    return pickCatalogShows(
      titles,
      async (seen, count) => {
        const { result, note } = await fetchCatalogBatch(count, { difficulties, filters, popular, queued: () => seen, unknownLabels });
        return result === "noMatch" ? { songs: [], done: true } : { songs: result, done: note.usedUp === true };
      },
      onFound,
    );
  }
  const candidates = listEndlessCandidates(deckId === null ? { type: "all" } : { type: "created", id: deckId }, filters);
  return pickLibraryShows({
    candidates: popular ? candidates.filter(({ song }) => song && popular.has(song)) : candidates,
    difficulties,
    cutoffs: popularityCutoffs(),
    downloadedOnly,
    mix: filters?.themeMix ?? null,
    count: titles,
    resolve: (cardIds) => resolveQueue(cardIds, downloadedOnly).items,
  });
}
