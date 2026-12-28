import { partyClock } from "../../../utils/partyClock.ts";
import { toPhonePreview } from "../../../utils/partyGame.ts";
import { streamPartyView } from "../../../utils/partyStream.ts";

export default defineEventHandler((event) => {
  const playerId = Number(getQuery(event).player);
  if (!Number.isInteger(playerId) || playerId < 0) {
    throw createError({ statusCode: 400, statusMessage: "player must be a player id" });
  }
  return streamPartyView(event, (state) => toPhonePreview(state, playerId), { clock: partyClock });
});
