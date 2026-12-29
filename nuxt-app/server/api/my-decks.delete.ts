import { parseMyDeckRef, removeMyDeck } from "../utils/myDecks.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const ref = parseMyDeckRef(body);
  if ("error" in ref) throw createError({ statusCode: 400, statusMessage: ref.error });
  removeMyDeck(ref);
  return { success: true };
});
