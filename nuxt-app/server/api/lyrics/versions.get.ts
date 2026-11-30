import { listLyricsVersions, parseLyricsQuery } from "../../utils/songLyrics.ts";

export default defineEventHandler(async (event) => {
  const parsed = parseLyricsQuery(getQuery(event));
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }
  const reply = await listLyricsVersions(parsed.songId, parsed.clipDurationSec);
  if (!reply) throw createError({ statusCode: 404, statusMessage: "Song not found." });
  return reply;
});
