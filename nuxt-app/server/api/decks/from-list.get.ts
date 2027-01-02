import { findListDeck, parseListOwner } from "../../utils/listDeck.ts";

export default defineEventHandler((event) => {
  const owner = parseListOwner(getQuery(event));
  if ("error" in owner) throw createError({ statusCode: 400, statusMessage: owner.error });
  return findListDeck(owner);
});
