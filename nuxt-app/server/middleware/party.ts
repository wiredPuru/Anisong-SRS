import { isBannedPlayerRequest, partyRouteAccess } from "../utils/partyAccess.ts";
import { getPartyClientIp, getPartyDoor, getPlayerToken, hasPartySession, hasPlayerSession, isPartyEnabled } from "../utils/partySession.ts";
import { partyPlayers } from "../utils/partyStore.ts";

export default defineEventHandler((event) => {
  const door = getPartyDoor(event);
  const access = partyRouteAccess(event.path, door, isPartyEnabled());
  if (access === "notFound") {
    throw createError({ statusCode: 404, statusMessage: "Not Found" });
  }
  if (isBannedPlayerRequest(event.path, door, partyPlayers.isBanned(getPartyClientIp(event)))) {
    throw createError({ statusCode: 403, statusMessage: "You can't join this game." });
  }
  if ((access === "session" || access === "seat") && !hasPartySession(event)) {
    throw createError({ statusCode: 401, statusMessage: "Host login required" });
  }
  if ((access === "player" || access === "seat") && !hasPlayerSession(event)) {
    if (partyPlayers.wasTokenKicked(getPlayerToken(event))) {
      throw createError({ statusCode: 410, statusMessage: "The host removed you from the game." });
    }
    throw createError({ statusCode: 401, statusMessage: "Join the game first" });
  }
});
