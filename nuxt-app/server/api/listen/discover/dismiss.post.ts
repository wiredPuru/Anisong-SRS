import { setDismissed } from "../../../utils/discoverHistory.ts";
import { parseDiscoverSong } from "../../../utils/discoverRules.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody<{ song?: unknown; dismissed?: unknown }>(event).catch(() => null);
  const song = parseDiscoverSong(body?.song);
  if (!song || typeof body?.dismissed !== "boolean") {
    throw createError({ statusCode: 400, statusMessage: "song and dismissed are required" });
  }
  setDismissed(song, body.dismissed);
  return { ok: true };
});
