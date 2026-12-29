import { parsePlayerName, PLAYER_NAME_MAX } from "../../../utils/partyGame.ts";
import { getSessionPlayer } from "../../../utils/partySession.ts";
import { nameOwnTeam } from "../../../utils/partyTeamEventRun.ts";

export default defineEventHandler(async (event) => {
  const player = getSessionPlayer(event)!;
  const name = parsePlayerName((await readBody(event).catch(() => null))?.name);
  if (!name) throw createError({ statusCode: 400, statusMessage: `Use 1-${PLAYER_NAME_MAX} characters.` });
  if (!nameOwnTeam(player.id, name)) throw createError({ statusCode: 409, statusMessage: "That name is taken, or the time is up." });
  return { ok: true };
});
