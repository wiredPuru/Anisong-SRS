import { queuePartyVideo } from "../../../../utils/partyStore.ts";
import { getPartyVideo } from "../../../../utils/partyVideos.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as { id?: unknown; when?: unknown } | null;
  const video = typeof body?.id === "string" ? getPartyVideo(body.id) : null;
  if (!video) throw createError({ statusCode: 404, statusMessage: "Video not found" });
  if (body?.when !== "now" && body?.when !== "end") throw createError({ statusCode: 400, statusMessage: "when must be now or end" });
  return { queued: queuePartyVideo(video, body.when) };
});
