import { servePartyItemClip } from "../../../utils/partyClip.ts";
import { getPartyState } from "../../../utils/partyStore.ts";

/** A queued song's clip, so the host can check its blur areas before it plays. */
export default defineEventHandler((event) => {
  const query = getQuery(event);
  const { queue, censor } = getPartyState();
  const item = queue[Number(query.index)];
  // The key guards against the queue having shifted since the panel drew.
  if (!item || !query.key || censor[item.token]?.key !== query.key) {
    throw createError({ statusCode: 404, statusMessage: "Clip not found" });
  }
  return servePartyItemClip(event, item);
});
