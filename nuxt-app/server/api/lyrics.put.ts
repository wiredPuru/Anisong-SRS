import { chooseKaraokeVersion, chooseLyricsVersion, parseLyricsVersionBody } from "../utils/songLyrics.ts";

export default defineEventHandler(async (event) => {
  const parsed = parseLyricsVersionBody(await readBody(event));
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }
  const karaoke = "karamoeKid" in parsed;
  const provider = karaoke ? "kara.moe" : "LRCLIB";
  const outcome = karaoke
    ? await chooseKaraokeVersion(parsed.songId, parsed.karamoeKid)
    : await chooseLyricsVersion(parsed.songId, parsed.lrclibId);
  switch (outcome.kind) {
    case "ok":
      return outcome.reply;
    case "songNotFound":
      throw createError({ statusCode: 404, statusMessage: "Song not found." });
    case "versionNotFound":
      throw createError({ statusCode: 404, statusMessage: `${provider} has no usable version with that id.` });
    case "offline":
      throw createError({ statusCode: 409, statusMessage: "Choosing a lyrics version needs online mode." });
    case "unavailable":
      throw createError({ statusCode: 503, statusMessage: `Couldn't reach ${provider}.` });
  }
});
