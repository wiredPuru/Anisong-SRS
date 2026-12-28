import { eq } from "drizzle-orm";
import { db } from "../../../db/client.ts";
import { anime, artist, card, song } from "../../../db/schema.ts";
import { findArtist } from "../../../lib/artistFinder.ts";
import { ProviderUnavailableError } from "../../../lib/graphql.ts";
import { LocalToolError } from "../../../lib/localTools.ts";
import { UNKNOWN_ARTIST } from "../../../utils/artistFill.ts";
import { updateCard } from "../../../utils/cards.ts";
import { assertOnline } from "../../../utils/networkMode.ts";
import { applyPartyCardEdit } from "../../../utils/partyStore.ts";

// Looks up a card's missing artist. An exact AnisongDB match is saved here;
// anything Claude says is only returned, for the host to accept.
export default defineEventHandler(async (event) => {
  const body = ((await readBody(event).catch(() => null)) ?? {}) as { cardId?: unknown };
  const cardId = body.cardId;
  if (typeof cardId !== "number" || !Number.isInteger(cardId) || cardId <= 0) throw createError({ statusCode: 400, statusMessage: "cardId must be a positive integer" });
  assertOnline();
  const read = () =>
    db
      .select({ songTitle: song.title, themeSlot: song.themeSlot, artistName: artist.name, animeTitle: anime.titleRomaji, aniListId: anime.aniListId })
      .from(card)
      .innerJoin(song, eq(song.id, card.songId))
      .innerJoin(artist, eq(artist.id, song.artistId))
      .innerJoin(anime, eq(anime.id, song.animeId))
      .where(eq(card.id, cardId))
      .get();
  const row = read();
  if (!row) throw createError({ statusCode: 404, statusMessage: "That song is not a card in your library" });
  if (row.artistName !== UNKNOWN_ARTIST) throw createError({ statusCode: 409, statusMessage: "That song already has an artist" });

  let found;
  try {
    found = await findArtist(row);
  } catch (error) {
    if (error instanceof LocalToolError) throw createError({ statusCode: 502, statusMessage: "Claude could not be asked", message: error.message });
    if (error instanceof ProviderUnavailableError) throw createError({ statusCode: 503, statusMessage: "AniList or AnisongDB is unreachable right now" });
    throw createError({ statusCode: 502, statusMessage: "Couldn't look up this artist" });
  }
  if (found?.from !== "anisongdb") return { found, saved: false };

  // The host may have typed one in while this ran.
  if (read()?.artistName !== UNKNOWN_ARTIST) return { found, saved: false };
  const result = updateCard({ id: cardId, artistMode: "reassign", artistName: found.artist });
  if (!("card" in result)) throw createError({ statusCode: 500, statusMessage: "Couldn't save the artist" });
  applyPartyCardEdit({ cardId, songTitle: result.card.songTitle, themeSlot: result.card.themeSlot, artistName: result.card.artistName });
  return { found, saved: true };
});
