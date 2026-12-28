import { assertOnline } from "../../../../utils/networkMode.ts";
import { startPartyVideoRead } from "../../../../utils/partyVideoReads.ts";

/** Starts making a set list from a saved video; the panel follows its progress. */
export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as { id?: unknown } | null;
  assertOnline();
  const read = startPartyVideoRead(typeof body?.id === "string" ? body.id : "", true);
  if ("error" in read) throw createError({ statusCode: read.status, statusMessage: read.error });
  return read;
});
