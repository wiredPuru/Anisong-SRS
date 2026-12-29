import { addMyDeck, parseDeckRef } from "../utils/myDecks.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const ref = parseDeckRef(body);
  if ("error" in ref) throw createError({ statusCode: 400, statusMessage: ref.error });
  if (!addMyDeck(ref)) throw createError({ statusCode: 404, statusMessage: "Deck not found" });
  return { success: true };
});
