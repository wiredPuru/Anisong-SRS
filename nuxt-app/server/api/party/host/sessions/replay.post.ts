import { savedSessionData } from "../../../../utils/partySavedSessions.ts";
import { queueSavedSession } from "../../../../utils/partyStore.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) ?? {};
  if (!["now", "next", "end"].includes(body.when)) throw createError({ statusCode: 400, statusMessage: "when must be now, next or end" });
  const data = Number.isSafeInteger(body.id) ? savedSessionData(body.id) : null;
  if (!data) throw createError({ statusCode: 404, statusMessage: "That session is no longer saved." });
  const result = queueSavedSession(data, body.when);
  if (!result.loaded && !result.moved) throw createError({ statusCode: 409, statusMessage: "None of its songs can be added right now." });
  return result;
});
