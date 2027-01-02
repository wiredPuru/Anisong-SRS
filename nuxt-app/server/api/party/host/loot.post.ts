import { closeLoot, finishLoot, openLoot, startLoot, startLootQuiz } from "../../../utils/partyLoot.ts";
import { parseLootSetup, parseQuizSize } from "../../../utils/partyLootSetup.ts";

/** Runs a looting round. `open` takes the setup to use, or repeats the last one; `quiz` can take a size of its own. */
export default defineEventHandler(async (event) => {
  const { op, setup, size } = ((await readBody(event)) ?? {}) as { op?: unknown; setup?: unknown; size?: unknown };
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
    case "quiz": {
      const quiz = size === undefined ? undefined : parseQuizSize(size);
      if (quiz === null) throw createError({ statusCode: 400, statusMessage: "size must be a number" });
      if (!startLootQuiz(quiz)) throw createError({ statusCode: 409, statusMessage: "Nobody has collected a song to play yet." });
      break;
    }
    case "end":
      closeLoot();
      break;
    default:
      throw createError({ statusCode: 400, statusMessage: "op must be open, start, finish, quiz or end" });
  }
  return { ok: true };
});
