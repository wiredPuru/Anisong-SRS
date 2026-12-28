export type NetworkMode = boolean | null;

export const NETWORK_MODE_EVENT = "gaqSrs:networkModeChanged";

export function networkModeEndpoint(path: string): string {
  if (path === "/party/display") return "/api/party/display/network-mode";
  if (path === "/party/host" || path === "/party/phone") return "/api/party/host/network-mode";
  if (path === "/party/play") return "/api/party/player/network-mode";
  return "/api/network-mode";
}

export function parseNetworkMode(value: unknown): NetworkMode {
  if (typeof value !== "object" || value === null) return null;
  const offlineMode = (value as { offlineMode?: unknown }).offlineMode;
  return typeof offlineMode === "boolean" ? offlineMode : null;
}

/** A check that failed says nothing new, so what was last confirmed still holds. */
export function latestNetworkMode(previous: NetworkMode, next: NetworkMode): NetworkMode {
  return next ?? previous;
}

export function networkModeChanged(previous: NetworkMode, next: NetworkMode): boolean {
  return previous !== null && next !== null && previous !== next;
}

/** The build the server now serves, when it is not the one this page came from. Party pages stay open across restarts. */
export function newerBuild(own: string, reply: unknown): string | null {
  if (typeof reply !== "object" || reply === null) return null;
  const served = (reply as { buildId?: unknown }).buildId;
  return typeof served === "string" && served !== "" && own !== "" && served !== own ? served : null;
}

function hasOfflineCode(value: unknown): boolean {
  return typeof value === "object" && value !== null && (value as { code?: unknown }).code === "OFFLINE_MODE";
}

// An H3 error carries the code on `data`; $fetch wraps the response body, so it sits one level deeper there.
export function isOfflineModeError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const data = (err as { data?: unknown }).data;
  if (hasOfflineCode(data)) return true;
  return typeof data === "object" && data !== null && hasOfflineCode((data as { data?: unknown }).data);
}
