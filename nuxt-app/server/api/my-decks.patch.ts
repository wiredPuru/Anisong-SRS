import { setDeckSchedule } from "../utils/deckSchedule.ts";
import { parseMyDeckChange, parseMyDeckRef, setMyDeckCriterion, setMyDeckNewCards, setMyDeckOptions } from "../utils/myDecks.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const ref = parseMyDeckRef(body);
  if ("error" in ref) throw createError({ statusCode: 400, statusMessage: ref.error });
  const change = parseMyDeckChange(body);
  if ("error" in change) throw createError({ statusCode: 400, statusMessage: change.error });

  const save = () => {
    if ("newCriterion" in change) return setMyDeckCriterion(ref, change.newCriterion);
    if ("schedule" in change) return setDeckSchedule(ref, ref.criterion, change.schedule) ? "saved" : "missing";
    const found = "options" in change ? setMyDeckOptions(ref, change.options) : setMyDeckNewCards(ref, change.newCardsPerDay);
    return found ? "saved" : "missing";
  };
  const result = save();
  if (result === "missing") throw createError({ statusCode: 404, statusMessage: "This deck is not in My decks" });
  if (result === "taken") throw createError({ statusCode: 409, statusMessage: "This deck is already in My decks with that grading" });
  return { success: true };
});
