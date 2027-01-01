import { lookLoot } from "../../../utils/partyLoot.ts";
import { parseCardId } from "../../../utils/partyLootWorld.ts";

/** The looting box as one player sees it, for the host's Phone view. Moves nobody. */
export default defineEventHandler((event) => {
  const { player, map } = getQuery(event);
  const playerId = Number(player);
  if (!Number.isInteger(playerId) || playerId < 0) throw createError({ statusCode: 400, statusMessage: "player must be a player id" });
  return { box: lookLoot(playerId, map === undefined ? null : parseCardId(Number(map))) };
});
