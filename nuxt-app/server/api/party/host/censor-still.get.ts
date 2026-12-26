import { clipStill } from "../../../lib/censorScanner.ts";
import { getPartyState, partyClipFile } from "../../../utils/partyStore.ts";

/** A still from the middle of one blur box's time, so the host can see what it covers. */
export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const { queue, censor } = getPartyState();
  const item = queue[Number(query.index)];
  const entry = item && censor[item.token];
  // The key guards against the queue having shifted since the panel drew.
  const box = entry?.key === query.key ? entry?.boxes[Number(query.box)] : undefined;
  const path = item && box ? partyClipFile(item) : null;
  if (!box || !path) {
    throw createError({ statusCode: 404, statusMessage: "Still not found" });
  }
  try {
    const still = await clipStill(path, (box.start + box.end) / 2);
    setResponseHeader(event, "content-type", "image/jpeg");
    setResponseHeader(event, "cache-control", "private, max-age=3600");
    return still;
  } catch {
    throw createError({ statusCode: 502, statusMessage: "The still could not be made" });
  }
});
