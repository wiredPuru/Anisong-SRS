import { listDiscoverPlays, listDismissed, listOwnedSongs } from "../../../utils/discoverHistory.ts";
import { parseDiscoverRequest } from "../../../utils/discoverRules.ts";
import { pickDiscoverSongs } from "../../../utils/discover.ts";
import { getIncludeInsertSongs } from "../../../utils/mediaLibrary.ts";
import { assertOnline } from "../../../utils/networkMode.ts";

export default defineEventHandler(async (event) => {
  assertOnline();
  const request = parseDiscoverRequest(await readBody(event).catch(() => null));
  if ("error" in request) {
    throw createError({ statusCode: 400, statusMessage: request.error });
  }
  const songs = await pickDiscoverSongs({ ...request, plays: listDiscoverPlays(), owned: listOwnedSongs(), dismissed: listDismissed(), includeInserts: getIncludeInsertSongs() });
  return { songs };
});
