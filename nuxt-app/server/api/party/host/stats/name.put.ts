import { partyStats, renameStatPlayer } from "../../../../utils/partyStats.ts";

/** Renames a player in the sheet, or combines them with the one who has that name. */
export default defineEventHandler(async (event) => {
  const { key, name } = (await readBody(event).catch(() => null)) ?? {};
  if (typeof key !== "string" || typeof name !== "string" || !name.trim()) throw createError({ statusCode: 400, statusMessage: "Type a name." });
  if (renameStatPlayer(key, name) !== "ok") throw createError({ statusCode: 404, statusMessage: "That player is no longer there." });
  return partyStats();
});
