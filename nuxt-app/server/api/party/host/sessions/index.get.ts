import { getSavedSession, listSavedSessions } from "../../../../utils/partySavedSessions.ts";

/** Every saved game, or with `id` one of them in full. */
export default defineEventHandler((event) => {
  const { id } = getQuery(event);
  if (id === undefined) return { sessions: listSavedSessions() };
  const session = getSavedSession(Number(id));
  if (!session) throw createError({ statusCode: 404, statusMessage: "That session is no longer saved." });
  return session;
});
