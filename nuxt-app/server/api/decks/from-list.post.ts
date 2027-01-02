import { openListDeck, parseListOwner } from "../../utils/listDeck.ts";

export default defineEventHandler(async (event) => {
  const owner = parseListOwner(await readBody(event));
  if ("error" in owner) throw createError({ statusCode: 400, statusMessage: owner.error });
  return openListDeck(owner);
});
