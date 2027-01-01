import { getSessionPlayer } from "../../../utils/partySession.ts";
import { votePartySkip } from "../../../utils/partyStore.ts";

export default defineEventHandler(async (event) => {
  const player = getSessionPlayer(event)!;
  const body = (await readBody(event).catch(() => null)) as { song?: unknown; on?: unknown; direct?: unknown } | null;
  if (!Number.isInteger(body?.song) || typeof body?.on !== "boolean") throw createError({ statusCode: 400, statusMessage: "song and on are required" });
  votePartySkip(player.id, body.song as number, body.on, body.direct === true);
  return { ok: true };
});
