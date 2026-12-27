import { getPartyState } from "../../../utils/partyStore.ts";
import { partySuggestions } from "../../../utils/partySuggestions.ts";
import { isTypedField } from "../../../utils/partyTyping.ts";

export default defineEventHandler((event) => {
  const { field, q } = getQuery(event);
  if (!isTypedField(field)) throw createError({ statusCode: 400, statusMessage: "field must be anime, song or artist" });
  return { results: typeof q === "string" ? partySuggestions(field, q.slice(0, 200), getPartyState().queue) : [] };
});
