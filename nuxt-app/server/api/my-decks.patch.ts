import { parseMyDeckChange, parseMyDeckRef, setMyDeckCriterion, setMyDeckNewCards } from "../utils/myDecks.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const ref = parseMyDeckRef(body);
  if ("error" in ref) throw createError({ statusCode: 400, statusMessage: ref.error });
  const change = parseMyDeckChange(body);
  if ("error" in change) throw createError({ statusCode: 400, statusMessage: change.error });

  const result =
    "newCriterion" in change
      ? setMyDeckCriterion(ref, change.newCriterion)
      : setMyDeckNewCards(ref, change.newCardsPerDay) ? "saved" : "missing";
  if (result === "missing") throw createError({ statusCode: 404, statusMessage: "This deck is not in My decks" });
  if (result === "taken") throw createError({ statusCode: 409, statusMessage: "This deck is already in My decks with that grading" });
  return { success: true };
});
