import { parseGradingCriterion } from "../utils/gradingCriterion.ts";
import { addMyDeck, parseDeckRef } from "../utils/myDecks.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const ref = parseDeckRef(body);
  if ("error" in ref) throw createError({ statusCode: 400, statusMessage: ref.error });
  // Without one the deck joins with the grading it starts on.
  const criterion = body.criterion === undefined ? undefined : parseGradingCriterion(body.criterion);
  if (criterion === null) throw createError({ statusCode: 400, statusMessage: "criterion must be a valid grading criterion" });
  if (!addMyDeck(ref, criterion)) throw createError({ statusCode: 404, statusMessage: "Deck not found" });
  return { success: true };
});
