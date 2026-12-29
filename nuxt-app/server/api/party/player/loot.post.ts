import { walkLoot } from "../../../utils/partyLoot.ts";
import { parseCardId, parseLootPoint } from "../../../utils/partyLootWorld.ts";
import { getSessionPlayer } from "../../../utils/partySession.ts";

/** A phone in the looting box says where it has walked to and what it picks up, and gets back what is around it. */
export default defineEventHandler(async (event) => {
  const body = ((await readBody(event)) ?? {}) as { take?: unknown; drop?: unknown; map?: unknown };
  const step = { target: parseLootPoint(body), take: parseCardId(body.take), drop: parseCardId(body.drop), map: parseCardId(body.map) };
  return { box: walkLoot(getSessionPlayer(event)!.id, step) };
});
