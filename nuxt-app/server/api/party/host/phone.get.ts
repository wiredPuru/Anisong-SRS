import { partyClock } from "../../../utils/partyClock.ts";
import { toPhonePreview } from "../../../utils/partyGame.ts";
import { getPartyState } from "../../../utils/partyStore.ts";
import { streamPartyView } from "../../../utils/partyStream.ts";

export default defineEventHandler((event) => {
  const playerId = Number(getQuery(event).player);
  if (!Number.isInteger(playerId) || playerId < 0) {
    throw createError({ statusCode: 400, statusMessage: "player must be a player id" });
  }
  // The grid asks instead of streaming: a browser keeps only six connections open to one address.
  if (getQuery(event).once === "1") {
    setHeader(event, "Cache-Control", "no-store");
    const state = getPartyState();
    return { ...toPhonePreview(state, playerId), clock: partyClock(state) };
  }
  return streamPartyView(event, (state) => toPhonePreview(state, playerId), { clock: partyClock });
});
