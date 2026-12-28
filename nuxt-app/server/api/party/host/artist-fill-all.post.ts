import { ProviderUnavailableError } from "../../../lib/graphql.ts";
import { fillAllArtists } from "../../../utils/artistFillAll.ts";
import { assertOnline } from "../../../utils/networkMode.ts";
import { applyPartyCardEdit } from "../../../utils/partyStore.ts";

export default defineEventHandler(async () => {
  assertOnline();
  try {
    const { filled, left } = await fillAllArtists();
    for (const edit of filled) applyPartyCardEdit(edit);
    return { filled: filled.length, left };
  } catch (error) {
    if (error instanceof ProviderUnavailableError) throw createError({ statusCode: 503, statusMessage: "AniList or AnisongDB is unreachable right now" });
    throw createError({ statusCode: 502, statusMessage: "Couldn't look up the artists" });
  }
});
