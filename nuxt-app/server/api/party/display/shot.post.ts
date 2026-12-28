import { SHOT_MAX_BYTES, shotDesk } from "../../../utils/partyShot.ts";

/** The display's answer to the host's request; an empty body means it could not take one. */
export default defineEventHandler(async (event) => {
  if (Number(getHeader(event, "content-length") ?? 0) > SHOT_MAX_BYTES) throw createError({ statusCode: 413, statusMessage: "That picture is too large" });
  const png = await readRawBody(event, false);
  return { taken: shotDesk.deliver(Number(getQuery(event).seq), png ?? null) };
});
