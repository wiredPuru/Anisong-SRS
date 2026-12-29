import { openTeamEvent, reshuffleTeams, startTeamEvent } from "../../../utils/partyTeamEventRun.ts";
import { parseTeamEventSetup } from "../../../utils/partyTeamSongs.ts";

/** Opens a team event, redraws its teams, or starts its songs. Ending it is an ordinary command. */
export default defineEventHandler(async (event) => {
  const { op, setup } = ((await readBody(event)) ?? {}) as { op?: unknown; setup?: unknown };
  if (op === "open") {
    const parsed = parseTeamEventSetup(setup);
    if ("error" in parsed) throw createError({ statusCode: 400, statusMessage: parsed.error });
    const problem = openTeamEvent(parsed);
    if (problem) throw createError({ statusCode: 409, statusMessage: problem.error });
  } else if (op === "reshuffle") {
    if (!reshuffleTeams()) throw createError({ statusCode: 409, statusMessage: "There is no other way to split these players." });
  } else if (op === "start") {
    if (!startTeamEvent()) throw createError({ statusCode: 409, statusMessage: "There are no songs to play yet." });
  } else {
    throw createError({ statusCode: 400, statusMessage: "op must be open, reshuffle or start" });
  }
  return { ok: true };
});
