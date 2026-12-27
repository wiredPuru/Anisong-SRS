import { isVideoInGame } from "../../../utils/partyStore.ts";
import { dropPartyVideoRead } from "../../../utils/partyVideoReads.ts";
import { dismissPartyVideoJob, removePartyVideo } from "../../../utils/partyVideos.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== "string") throw createError({ statusCode: 400, statusMessage: "id must be a video id" });
  if (isVideoInGame(body.id)) throw createError({ statusCode: 409, statusMessage: "That video is playing or in the queue. Remove it there first." });
  if (!dismissPartyVideoJob(body.id) && !removePartyVideo(body.id)) throw createError({ statusCode: 404, statusMessage: "Video not found" });
  dropPartyVideoRead(body.id);
  return { removed: true };
});
