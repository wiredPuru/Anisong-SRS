import { getSessionPlayer } from "../../../utils/partySession.ts";
import { pickPartyChoice } from "../../../utils/partyStore.ts";

export default defineEventHandler(async (event) => {
  const player = getSessionPlayer(event)!;
  const body = (await readBody(event).catch(() => null)) as { pick?: unknown } | null;
  if (!Number.isInteger(body?.pick)) throw createError({ statusCode: 400, statusMessage: "pick must be a whole number" });
  return { accepted: pickPartyChoice(player.id, body!.pick as number) };
});
