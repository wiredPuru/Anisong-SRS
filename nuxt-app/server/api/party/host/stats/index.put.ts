import { partyStats, setPlayerStat, setSongPlays } from "../../../../utils/partyStats.ts";

const MAX = 1_000_000;
const PLAYER_FIELDS = ["sessions", "points", "songs", "average"] as const;

/** Types over one number (`value: null` goes back to the counted one) and answers with the new sheet. */
export default defineEventHandler(async (event) => {
  const { kind, key, field, value } = (await readBody(event).catch(() => null)) ?? {};
  const isPlayer = kind === "player" && PLAYER_FIELDS.includes(field);
  if (typeof key !== "string" || !(isPlayer || (kind === "song" && field === "plays"))) throw createError({ statusCode: 400, statusMessage: "That cell can't be changed." });
  const decimals = field === "points" || field === "average";
  // Points can go below zero; a count cannot.
  const fits = typeof value === "number" && Math.abs(value) <= MAX && (decimals ? Number.isFinite(value) : Number.isInteger(value) && value >= 0);
  if (value !== null && !fits) throw createError({ statusCode: 400, statusMessage: decimals ? "Type a number." : "Type a whole number, 0 or more." });
  const outcome = isPlayer ? setPlayerStat(key, field, value) : setSongPlays(key, value);
  if (outcome === "missing") throw createError({ statusCode: 404, statusMessage: "That row is no longer there." });
  if (outcome === "noSessions") throw createError({ statusCode: 400, statusMessage: "Type how many sessions first." });
  return partyStats();
});
