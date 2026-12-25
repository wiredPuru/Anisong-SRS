import { parseLyricsOffsetBody, setLyricsOffset } from "../../utils/songLyrics.ts";

export default defineEventHandler(async (event) => {
  const parsed = parseLyricsOffsetBody(await readBody(event));
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }
  const reply = await setLyricsOffset(parsed.songId, parsed.offsetMs);
  if (!reply) throw createError({ statusCode: 404, statusMessage: "This song has no lyrics to shift yet." });
  return reply;
});
