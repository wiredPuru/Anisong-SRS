import {
  getDueCounts,
  getDueKind,
  getNewCardsTodayInfo,
  getNextDueCard,
  getPracticeCard,
  getUpcomingDueCards,
  getWithheldNewCount,
} from "../../utils/cards.ts";
import { getAnimeLabel, getArtistLabel, getManualDeckLabel } from "../../utils/decks.ts";
import { isInMyDecks, resolveStudyCriterion } from "../../utils/myDecks.ts";
import { offlineHiddenCount } from "../../utils/offlinePlayable.ts";
import { parseGradingCriterion } from "../../utils/gradingCriterion.ts";
import { parseStudyFilters } from "../../utils/studyFilters.ts";
import { parseBuriedCardIds, parsePreferredCardId, parseRecentCardIds } from "../../utils/studyRecent.ts";
import { parseStudyScope } from "../../utils/studyScope.ts";

const NOT_FOUND = { artist: "Artist not found", anime: "Anime not found", created: "Deck not found" } as const;

export default defineEventHandler((event) => {
  const { type, id: idRaw, includeNew, filters: filtersRaw, recent: recentRaw, bury: buryRaw, prefer: preferRaw, practice: practiceRaw, track: trackRaw } = getQuery(event);
  // Infinite mode (feature 95b): once nothing is due, serve a practice card.
  const practiceWhenCaughtUp = practiceRaw === "true";
  // Session-only opt-in from Study's "Study new cards" action; anything other
  // than the literal "true" leaves the daily cap in force.
  const includeNewBeyondLimit = includeNew === "true";

  const parsed = parseStudyScope(type, idRaw);
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }
  const { scope } = parsed;

  const parsedFilters = parseStudyFilters(filtersRaw);
  if ("error" in parsedFilters) {
    throw createError({ statusCode: 400, statusMessage: parsedFilters.error });
  }
  const { filters } = parsedFilters;

  const parsedRecent = parseRecentCardIds(recentRaw);
  if ("error" in parsedRecent) {
    throw createError({ statusCode: 400, statusMessage: parsedRecent.error });
  }
  const { recentIds } = parsedRecent;

  const parsedBuried = parseBuriedCardIds(buryRaw);
  if ("error" in parsedBuried) {
    throw createError({ statusCode: 400, statusMessage: parsedBuried.error });
  }
  const { buriedIds } = parsedBuried;

  const parsedPrefer = parsePreferredCardId(preferRaw);
  if ("error" in parsedPrefer) {
    throw createError({ statusCode: 400, statusMessage: parsedPrefer.error });
  }

  if (scope.type !== "all") {
    const lookup = { artist: getArtistLabel, anime: getAnimeLabel, created: getManualDeckLabel }[scope.type];
    if (lookup(scope.id) === undefined) {
      throw createError({ statusCode: 404, statusMessage: NOT_FOUND[scope.type] });
    }
  }

  // Resolved once per request: every count below has to describe the same
  // track as the card being served, and re-reading the deck per call would
  // let a criterion changed mid-request split them.
  // For a deck the track says which of its gradings in My decks this is. For
  // Study all, Typed Answers with Anime name switched off asks for another one.
  const track = trackRaw === undefined ? null : parseGradingCriterion(trackRaw);
  if (trackRaw !== undefined && track === null) throw createError({ statusCode: 400, statusMessage: "Invalid track" });
  const criterion = resolveStudyCriterion(scope, track);

  if (scope.type !== "all" && !isInMyDecks({ ...scope, criterion })) {
    return {
      card: null,
      inMyDecks: false,
      practice: false,
      criterion,
      offlineHidden: 0,
      newCardsToday: { introduced: 0, limit: 0 },
      dueCounts: { new: 0, learning: 0, review: 0 },
      cardKind: null,
      withheldNewCount: 0,
      upcoming: [],
    };
  }

  const nextCard = getNextDueCard(scope, includeNewBeyondLimit, criterion, filters, recentIds, buriedIds, parsedPrefer.preferId);

  const practiceCard = nextCard || !practiceWhenCaughtUp
    ? undefined
    : getPracticeCard(scope, criterion, filters, recentIds, buriedIds, parsedPrefer.preferId);

  return {
    card: nextCard ?? practiceCard ?? null,
    inMyDecks: true,
    practice: practiceCard !== undefined,
    criterion,
    offlineHidden: offlineHiddenCount(),
    newCardsToday: getNewCardsTodayInfo(scope, criterion),
    dueCounts: getDueCounts(scope, criterion, includeNewBeyondLimit, filters, buriedIds),
    // Which of those counts the card on screen is part of; a practice card is in none.
    cardKind: nextCard ? (getDueKind(nextCard.id, criterion) ?? null) : null,
    withheldNewCount: getWithheldNewCount(scope, criterion, filters),
    upcoming: getUpcomingDueCards(scope, nextCard?.id, 2, includeNewBeyondLimit, criterion, filters, recentIds, buriedIds),
  };
});
