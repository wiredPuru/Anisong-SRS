import { storeDiscoverPlay } from "../../../utils/discoverHistory.ts";
import { parseDiscoverSong } from "../../../utils/discoverRules.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody<{ song?: unknown }>(event).catch(() => null);
  const song = parseDiscoverSong(body?.song);
  if (!song) {
    throw createError({ statusCode: 400, statusMessage: "Invalid song" });
  }
  storeDiscoverPlay(song);
  return { ok: true };
});
