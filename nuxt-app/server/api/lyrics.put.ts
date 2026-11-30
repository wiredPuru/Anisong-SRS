import { chooseLyricsVersion, parseLyricsVersionBody } from "../utils/songLyrics.ts";

const FAILURES = {
  songNotFound: { statusCode: 404, statusMessage: "Song not found." },
  versionNotFound: { statusCode: 404, statusMessage: "LRCLIB has no version with that id." },
  offline: { statusCode: 409, statusMessage: "Choosing a lyrics version needs online mode." },
  unavailable: { statusCode: 503, statusMessage: "Couldn't reach LRCLIB." },
} as const;

export default defineEventHandler(async (event) => {
  const parsed = parseLyricsVersionBody(await readBody(event));
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }
  const outcome = await chooseLyricsVersion(parsed.songId, parsed.lrclibId);
  if (outcome.kind !== "ok") throw createError(FAILURES[outcome.kind]);
  return outcome.reply;
});
