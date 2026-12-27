import { dropPartyVideoRead } from "../../../../utils/partyVideoReads.ts";

/** Stops making a set list from a video, or clears how it ended. */
export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) as { id?: unknown } | null;
  return { dropped: typeof body?.id === "string" && dropPartyVideoRead(body.id) };
});
