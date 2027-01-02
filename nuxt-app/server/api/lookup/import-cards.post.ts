import { addCardsForThemes, chooseThemes, importAnimeThemes } from "../../utils/animeImport.ts";
import { getManualDeckLabel, linkCardsToDeck } from "../../utils/decks.ts";
import { filterByThemeTypes, parseThemeTypes } from "../../utils/themeSlot.ts";

// One anime per call so a bulk import can show progress and be cancelled.
export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body || !Number.isSafeInteger(body.aniListId) || body.aniListId <= 0) {
    throw createError({ statusCode: 400, statusMessage: "aniListId is required and must be a positive integer" });
  }
  const hasDeck = body.deckId !== undefined && body.deckId !== null;
  if (hasDeck && (!Number.isSafeInteger(body.deckId) || body.deckId <= 0)) {
    throw createError({ statusCode: 400, statusMessage: "deckId must be a positive integer" });
  }
  const themeTypes = parseThemeTypes(body.themeTypes);
  if ("error" in themeTypes) {
    throw createError({ statusCode: 400, statusMessage: themeTypes.error });
  }
  // Checked before any lookup, so a missing deck imports nothing.
  if (hasDeck && getManualDeckLabel(body.deckId) === undefined) {
    throw createError({ statusCode: 404, statusMessage: "Deck not found" });
  }

  // Asking for inserts by name gets them whatever Settings says about imports.
  const imported = await importAnimeThemes(body.aniListId, themeTypes.length ? themeTypes.includes("IN") : undefined, { requireAll: body.requireAll === true });
  if (!imported) {
    throw createError({ statusCode: 404, statusMessage: "Anime has no matching metadata" });
  }

  const wanted = filterByThemeTypes(imported.themes, themeTypes);
  const themes = chooseThemes(wanted, { skipRepeats: body.skipRepeats === true, skipVersions: body.skipVersions === true });
  const { cardIds, ...counts } = addCardsForThemes(themes);
  return {
    aniListId: imported.anime.aniListId,
    title: imported.anime.titleEnglish,
    ...counts,
    leftOut: wanted.length - themes.length,
    ...(hasDeck ? linkCardsToDeck(body.deckId, cardIds) : {}),
  };
});
