import { parseYoutubeId } from "../../../lib/youtube.ts";
import { assertOnline } from "../../../utils/networkMode.ts";
import { listPartyVideoJobs, listPartyVideos, savePartyVideo } from "../../../utils/partyVideos.ts";

// Answers at once: a long video takes minutes, and the panel follows its progress.
export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as { url?: unknown } | null;
  const id = typeof body?.url === "string" ? parseYoutubeId(body.url) : null;
  if (!id) throw createError({ statusCode: 400, statusMessage: "That isn't a link to a YouTube video." });
  assertOnline();
  savePartyVideo(id);
  return { id, videos: listPartyVideos(), jobs: listPartyVideoJobs() };
});
