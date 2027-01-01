import { partyStats, splitStatName } from "../../../../utils/partyStats.ts";

/** Takes a combined name out again. */
export default defineEventHandler(async (event) => {
  const { key } = (await readBody(event).catch(() => null)) ?? {};
  if (typeof key !== "string" || splitStatName(key) !== "ok") throw createError({ statusCode: 404, statusMessage: "That name is no longer combined." });
  return partyStats();
});
