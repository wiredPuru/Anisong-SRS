import { randomBytes } from "node:crypto";
import { planJoin, planRename, type PartyInternalCommand, type PartyPlayer } from "./partyGame.ts";
import { normalizeIp } from "./partyIp.ts";

export type PlayerJoinResult =
  | { ok: true; token: string; player: PartyPlayer }
  | { ok: false; status: 400 | 403 | 409; message: string };

/** `name` is the player's name when banned, so the host can tell who a row was. */
export interface PartyBan {
  ip: string;
  name: string;
  bannedAt: number;
}

export type BanResult = { ok: true; ip: string; removed: number } | { ok: false; reason: "unknown" | "noAddress" };

type RenameCommand = { type: "score"; op: "rename"; id: number; name: string };

/** How long after its last request a polling phone still counts as connected. */
export const POLL_PRESENCE_MS = 8000;

interface RegistryDeps {
  getPlayers: () => readonly PartyPlayer[];
  apply: (command: PartyInternalCommand | RenameCommand) => void;
}

const JOIN_ERRORS = {
  invalid: { status: 400, message: "Names are 1-24 characters." },
  taken: { status: 409, message: "Someone is already using that name." },
  full: { status: 409, message: "The game is full." },
  banned: { status: 403, message: "You can't join this game." },
} as const;

/**
 * Who is signed in from which phone. Sessions live in memory, like the host's:
 * a token is only good while its player is still on the scoreboard, so a
 * removal or a party restart signs that phone out.
 */
export function createPlayerRegistry({ getPlayers, apply }: RegistryDeps) {
  const sessions = new Map<string, number>();
  const openStreams = new Map<number, number>();
  const polling = new Map<number, ReturnType<typeof setTimeout>>();
  // Ids are never reused, so a kicked id stays a reliable "why" for its phone.
  const kicked = new Set<number>();
  const kickedTokens = new Set<string>();
  // Where each player last joined from, and the addresses the host has banned.
  const addressOf = new Map<number, string>();
  const banned = new Map<string, PartyBan>();
  // Players the host plays from the host panel, and the token each one uses.
  const seats = new Map<number, string>();

  const find = (id: number) => getPlayers().find((p) => p.id === id) ?? null;
  const playerFor = (token: string | undefined | null): PartyPlayer | null => {
    const id = token ? sessions.get(token) : undefined;
    return id === undefined ? null : find(id);
  };
  const isConnected = (playerId: number) => openStreams.has(playerId) || polling.has(playerId);
  const startSession = (playerId: number) => {
    const token = randomBytes(24).toString("hex");
    sessions.set(token, playerId);
    return token;
  };
  // A claimed player moves to the new phone; the old phone must not share it.
  const revokeFor = (playerId: number) => {
    for (const [token, id] of sessions) if (id === playerId) sessions.delete(token);
  };

  const kickPlayer = (playerId: number): boolean => {
    if (!find(playerId)) return false;
    for (const [token, id] of sessions) if (id === playerId) kickedTokens.add(token);
    revokeFor(playerId);
    kicked.add(playerId);
    clearTimeout(polling.get(playerId));
    polling.delete(playerId);
    addressOf.delete(playerId);
    apply({ type: "score", op: "remove", id: playerId });
    return true;
  };

  function join({ name, token, ip }: { name: unknown; token?: string | null; ip?: string | null }): PlayerJoinResult {
    const address = normalizeIp(ip);
    if (address && banned.has(address)) return { ok: false, ...JOIN_ERRORS.banned };
    const remember = (playerId: number) => {
      if (address) addressOf.set(playerId, address);
      else addressOf.delete(playerId);
    };

    const existing = playerFor(token);
    if (existing && token) {
      remember(existing.id);
      return { ok: true, token, player: existing };
    }

    const plan = planJoin(getPlayers(), name);
    if ("error" in plan) return { ok: false, ...JOIN_ERRORS[plan.error] };
    const trimmed = (name as string).trim();
    if ("claimId" in plan) revokeFor(plan.claimId);
    apply({ type: "playerJoin", name: trimmed, claimId: "claimId" in plan ? plan.claimId : null });

    const joined = "claimId" in plan
      ? find(plan.claimId)
      : getPlayers().find((p) => p.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase()) ?? null;
    if (!joined) return { ok: false, ...JOIN_ERRORS.full };
    remember(joined.id);
    return { ok: true, token: startSession(joined.id), player: joined };
  }

  return {
    playerFor,
    join,

    /** Joins a player the host plays themself. It has no address, so banning someone never touches it. */
    joinSeat(name: unknown): PlayerJoinResult {
      const joined = join({ name });
      if (joined.ok) seats.set(joined.player.id, joined.token);
      return joined;
    },

    /** Kept after a kick, so that phone can still be told why it stopped. */
    seatToken: (playerId: number): string | null => seats.get(playerId) ?? null,

    /** The players the host still holds; a phone that joined with the name has taken it over. */
    seats: (): number[] => [...seats].filter(([id, token]) => playerFor(token)?.id === id).map(([id]) => id),

    wasKicked: (playerId: number): boolean => kicked.has(playerId),

    /** For a phone with no open stream, whose only news of a kick is its refused token. */
    wasTokenKicked: (token: string | undefined | null): boolean => !!token && kickedTokens.has(token),

    /** Signs the phone out and drops the player; false when no such player. */
    kick: kickPlayer,

    /** Clears the scoreboard for a new group: the scores reset too, so what follows counts as a new game. */
    kickAll(): number {
      const ids = getPlayers().map((player) => player.id);
      if (ids.length) apply({ type: "score", op: "reset" });
      for (const id of ids) kickPlayer(id);
      return ids.length;
    },

    ipOf: (playerId: number): string | null => addressOf.get(playerId) ?? null,

    isBanned: (ip: string | null | undefined): boolean => {
      const address = normalizeIp(ip);
      return address !== null && banned.has(address);
    },

    bans: (): PartyBan[] => [...banned.values()].sort((a, b) => a.bannedAt - b.bannedAt),

    /** Each current player's address and how many other players share it. */
    addresses: (): { id: number; ip: string | null; sharedWith: number }[] =>
      getPlayers().map((player) => {
        const ip = addressOf.get(player.id) ?? null;
        const sharedWith = ip ? getPlayers().filter((p) => p.id !== player.id && addressOf.get(p.id) === ip).length : 0;
        return { id: player.id, ip, sharedWith };
      }),

    /**
     * Bans the player's address and kicks everyone recorded from it, so a phone
     * sharing that address cannot linger on the scoreboard. `removed` counts
     * every player taken off, the banned one included.
     */
    ban(playerId: number): BanResult {
      const player = find(playerId);
      if (!player) return { ok: false, reason: "unknown" };
      const ip = addressOf.get(playerId);
      if (!ip) return { ok: false, reason: "noAddress" };
      const sharing = getPlayers().filter((p) => addressOf.get(p.id) === ip);
      banned.set(ip, { ip, name: player.name, bannedAt: Date.now() });
      for (const other of sharing) kickPlayer(other.id);
      return { ok: true, ip, removed: sharing.length };
    },

    unban: (ip: string): boolean => banned.delete(normalizeIp(ip) ?? ""),

    rename(token: string | undefined | null, name: unknown): { ok: true; name: string } | { ok: false; status: 400 | 401 | 409; message: string } {
      const me = playerFor(token);
      if (!me) return { ok: false, status: 401, message: "Join the game first" };
      const plan = planRename(getPlayers(), me.id, name);
      if ("error" in plan) return { ok: false, ...JOIN_ERRORS[plan.error] };
      apply({ type: "score", op: "rename", id: me.id, name: plan.name });
      return { ok: true, name: plan.name };
    },

    // Counted, so a second tab closing does not mark a still-open phone offline.
    streamOpened(playerId: number): void {
      const wasConnected = isConnected(playerId);
      openStreams.set(playerId, (openStreams.get(playerId) ?? 0) + 1);
      if (!wasConnected) apply({ type: "playerConnection", id: playerId, connected: true });
    },
    streamClosed(playerId: number): void {
      const count = (openStreams.get(playerId) ?? 1) - 1;
      if (count > 0) {
        openStreams.set(playerId, count);
        return;
      }
      openStreams.delete(playerId);
      if (!isConnected(playerId)) apply({ type: "playerConnection", id: playerId, connected: false });
    },
    /** A phone without a stream asked for the game; it stays connected while it keeps asking. */
    polled(playerId: number): void {
      const wasConnected = isConnected(playerId);
      clearTimeout(polling.get(playerId));
      polling.set(playerId, setTimeout(() => {
        polling.delete(playerId);
        if (!isConnected(playerId)) apply({ type: "playerConnection", id: playerId, connected: false });
      }, POLL_PRESENCE_MS));
      if (!wasConnected) apply({ type: "playerConnection", id: playerId, connected: true });
    },
  };
}

export type PlayerRegistry = ReturnType<typeof createPlayerRegistry>;
