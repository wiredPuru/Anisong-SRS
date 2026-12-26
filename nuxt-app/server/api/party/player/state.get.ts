import { toPlayerState } from "../../../utils/partyGame.ts";
import { getSessionPlayer } from "../../../utils/partySession.ts";
import { getPartyState, partyPlayers } from "../../../utils/partyStore.ts";

// For phones the stream cannot reach: Cloudflare's free quick tunnels never
// deliver server-sent events, so those phones ask for the game instead.
export default defineEventHandler((event) => {
  const playerId = getSessionPlayer(event)!.id;
  partyPlayers.polled(playerId);
  setHeader(event, "Cache-Control", "no-store");
  return toPlayerState(getPartyState(), playerId);
});
