import { walkLoot } from "../../../utils/partyLoot.ts";
import { parseLootPoint } from "../../../utils/partyLootWorld.ts";
import { getSessionPlayer } from "../../../utils/partySession.ts";

/** A phone in the looting box says where it has walked to, and gets back what is around it. */
export default defineEventHandler(async (event) => {
  const target = parseLootPoint(await readBody(event));
  return { box: walkLoot(getSessionPlayer(event)!.id, target) };
});
