import { deleteSavedSession } from "../../../../utils/partySavedSessions.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) ?? {};
  if (!Number.isSafeInteger(body.id)) throw createError({ statusCode: 400, statusMessage: "id must be an integer" });
  return { deleted: deleteSavedSession(body.id) };
});
