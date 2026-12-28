import { parseYoutubeId } from "../../../lib/youtube.ts";
import { assertOnline } from "../../../utils/networkMode.ts";
import { readSavedVideo, startPartyVideoRead } from "../../../utils/partyVideoReads.ts";
import { getPartyVideo, savePartyVideo } from "../../../utils/partyVideos.ts";

// Answers at once: a long video takes minutes, and the panel follows its progress.
// Once saved it is read for the answer key too.
export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as { url?: unknown; setList?: unknown } | null;
  const id = typeof body?.url === "string" ? parseYoutubeId(body.url) : null;
  if (!id) throw createError({ statusCode: 400, statusMessage: "That isn't a link to a YouTube video." });
  assertOnline();
  const alreadySaved = getPartyVideo(id) !== null;
  const makeSetList = body?.setList === true;
  if (!alreadySaved) savePartyVideo(id, makeSetList, (job) => readSavedVideo(id, job.setList));
  else if (makeSetList) {
    const read = startPartyVideoRead(id, true);
    if ("error" in read) throw createError({ statusCode: read.status, statusMessage: read.error });
  }
  return { id, alreadySaved };
});
