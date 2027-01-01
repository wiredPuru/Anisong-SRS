import { renameSavedSession } from "../../../../utils/partySavedSessions.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) ?? {};
  if (!Number.isSafeInteger(body.id)) throw createError({ statusCode: 400, statusMessage: "id must be an integer" });
  if (!renameSavedSession(body.id, body.name)) throw createError({ statusCode: 404, statusMessage: "That session is no longer saved." });
  return { ok: true };
});
