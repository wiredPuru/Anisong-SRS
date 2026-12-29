import { parseDeckPatchBody } from "../utils/deckPatch.ts";
import { renameManualDeck } from "../utils/decks.ts";

export default defineEventHandler(async (event) => {
  const parsed = parseDeckPatchBody(await readBody(event));
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }

  const result = renameManualDeck(parsed.id, parsed.name);
  if ("notFound" in result) {
    throw createError({ statusCode: 404, statusMessage: "Deck not found" });
  }
  if ("error" in result) {
    throw createError({ statusCode: 400, statusMessage: result.error });
  }

  return result;
});
