import { parseDeckRef, parseNewCardsPerDay, setMyDeckNewCards } from "../utils/myDecks.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const ref = parseDeckRef(body);
  if ("error" in ref) throw createError({ statusCode: 400, statusMessage: ref.error });
  const perDay = parseNewCardsPerDay(body.newCardsPerDay);
  if (typeof perDay !== "number") throw createError({ statusCode: 400, statusMessage: perDay.error });
  if (!setMyDeckNewCards(ref, perDay)) throw createError({ statusCode: 404, statusMessage: "This deck is not in My decks" });
  return { success: true };
});
