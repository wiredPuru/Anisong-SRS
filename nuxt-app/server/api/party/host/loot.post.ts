import { closeLoot, finishLoot, openLoot, setLootMusicOnly, startLoot, startLootQuiz } from "../../../utils/partyLoot.ts";
import { parseLootSetup } from "../../../utils/partyLootSetup.ts";

/** Runs a looting round. `open` takes the setup to use, or repeats the last one. */
export default defineEventHandler(async (event) => {
  const { op, setup, musicOnly } = ((await readBody(event)) ?? {}) as { op?: unknown; setup?: unknown; musicOnly?: unknown };
  switch (op) {
    case "open": {
      const parsed = setup === undefined ? undefined : parseLootSetup(setup);
      if (parsed && "error" in parsed) throw createError({ statusCode: 400, statusMessage: parsed.error });
      openLoot(parsed);
      break;
    }
    case "start":
      if (!startLoot()) throw createError({ statusCode: 409, statusMessage: "There are no songs in the box yet." });
      break;
    case "finish":
      finishLoot();
      break;
    case "musicOnly":
      if (typeof musicOnly !== "boolean") throw createError({ statusCode: 400, statusMessage: "musicOnly must be true or false" });
      setLootMusicOnly(musicOnly);
      break;
    case "quiz":
      if (!startLootQuiz()) throw createError({ statusCode: 409, statusMessage: "Nobody has collected a song to play yet." });
      break;
    case "end":
      closeLoot();
      break;
    default:
      throw createError({ statusCode: 400, statusMessage: "op must be open, start, finish, musicOnly, quiz or end" });
  }
  return { ok: true };
});
