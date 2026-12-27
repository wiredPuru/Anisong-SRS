import { getSessionPlayer } from "../../../utils/partySession.ts";
import { typePartyAnswer } from "../../../utils/partyStore.ts";
import { parseTypedAnswer } from "../../../utils/partyTyping.ts";

export default defineEventHandler(async (event) => {
  const player = getSessionPlayer(event)!;
  const body = (await readBody(event).catch(() => null)) as { song?: unknown; answer?: unknown; ready?: unknown } | null;
  const answer = parseTypedAnswer(body?.answer);
  if (!answer || !Number.isInteger(body?.song)) throw createError({ statusCode: 400, statusMessage: "song and answer are required" });
  return { accepted: typePartyAnswer(player.id, body!.song as number, answer, body!.ready === true) };
});
