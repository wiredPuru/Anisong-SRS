import { lookLoot } from "../../../utils/partyLoot.ts";

/** The looting box as one player sees it, for the host's Phone view. Moves nobody. */
export default defineEventHandler((event) => {
  const playerId = Number(getQuery(event).player);
  if (!Number.isInteger(playerId) || playerId < 0) throw createError({ statusCode: 400, statusMessage: "player must be a player id" });
  return { box: lookLoot(playerId) };
});
