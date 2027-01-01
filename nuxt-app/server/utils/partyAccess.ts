export type PartyDoor = "display" | "control" | "player";

export const PARTY_DOOR_HEADER = "x-gaq-party-door";
export const PARTY_CLIENT_IP_HEADER = "x-gaq-party-client-ip";
export const PARTY_SESSION_COOKIE = "gaq_party_session";
export const PARTY_PLAYER_COOKIE = "gaq_party_player";

const CONTROL_PUBLIC_API = new Set([
  "/api/party/status",
  "/api/party/login",
  "/api/party/logout",
  "/api/party/password",
]);

/**
 * What a request to the app may do under party mode: `pass` for a non-party
 * path, `notFound` when the route must stay hidden, `public` to serve it,
 * `session` when a host login is required, and `player` when a joined player's
 * session is required. `seat` is a player the host plays from the host panel,
 * which needs both.
 */
export type PartyAccess = "pass" | "notFound" | "public" | "session" | "player" | "seat";

export function parsePartyDoor(value: string | null | undefined): PartyDoor | null {
  return value === "display" || value === "control" || value === "player" ? value : null;
}

export function partyRouteAccess(rawPath: string, door: PartyDoor | null, partyEnabled: boolean): PartyAccess {
  const path = rawPath.split("?")[0]!.replace(/\/+$/, "") || "/";
  const isPage = path === "/party" || path.startsWith("/party/");
  const isApi = path === "/api/party" || path.startsWith("/api/party/");
  if (!isPage && !isApi) return "pass";
  if (!partyEnabled || !door) return "notFound";

  if (door === "display") {
    const allowed = path === "/party/display" || path.startsWith("/api/party/display/");
    return allowed ? "public" : "notFound";
  }

  if (door === "player") {
    if (path === "/party/play" || path === "/api/party/player/join") return "public";
    return path.startsWith("/api/party/player/") ? "player" : "notFound";
  }

  if (path === "/party/host" || path === "/party/phone" || CONTROL_PUBLIC_API.has(path)) return "public";
  if (path.startsWith("/api/party/host/")) return "session";
  if (path.startsWith("/api/party/player/") && path !== "/api/party/player/join") return "seat";
  return "notFound";
}

/** A banned address is refused every player-door API call, join included. */
export function isBannedPlayerRequest(rawPath: string, door: PartyDoor | null, banned: boolean): boolean {
  if (!banned || door !== "player") return false;
  const path = rawPath.split("?")[0]!.replace(/\/+$/, "");
  return path.startsWith("/api/party/player/");
}
