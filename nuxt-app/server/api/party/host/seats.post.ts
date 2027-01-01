import { partyPlayers } from "../../../utils/partyStore.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null);
  const result = partyPlayers.joinSeat(body?.name);
  if (!result.ok) throw createError({ statusCode: result.status, statusMessage: result.message });
  return { id: result.player.id, seats: partyPlayers.seats() };
});
