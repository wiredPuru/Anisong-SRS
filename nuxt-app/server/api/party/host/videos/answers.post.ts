import { assertOnline } from "../../../../utils/networkMode.ts";
import { startPartyVideoRead } from "../../../../utils/partyVideoReads.ts";

/** Starts reading a saved video for the host's answer key. */
export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as { id?: unknown } | null;
  assertOnline();
  const read = startPartyVideoRead(typeof body?.id === "string" ? body.id : "", false);
  if ("error" in read) throw createError({ statusCode: read.status, statusMessage: read.error });
  return read;
});
