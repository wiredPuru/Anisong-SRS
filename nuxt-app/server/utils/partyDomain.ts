import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolveDbPath } from "../db/dataDir.ts";

/** The host's own web address for the online link, and the Cloudflare tunnel it leads to. */
export interface PartyDomain {
  hostname: string;
  tunnel: string;
}

export function parsePartyDomain(text: string): PartyDomain | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const { hostname, tunnel } = (value ?? {}) as Record<string, unknown>;
  if (typeof hostname !== "string" || !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(hostname)) return null;
  // Goes to cloudflared as an argument, so it must not read as an option.
  if (typeof tunnel !== "string" || !/^[a-z0-9][a-z0-9-]*$/i.test(tunnel)) return null;
  return { hostname, tunnel };
}

/** Read from `party-domain.json` beside the database; null means a new address each time. */
export function loadPartyDomain(): PartyDomain | null {
  try {
    return parsePartyDomain(readFileSync(join(dirname(resolveDbPath(process.env, process.cwd())), "party-domain.json"), "utf8"));
  } catch {
    return null;
  }
}
