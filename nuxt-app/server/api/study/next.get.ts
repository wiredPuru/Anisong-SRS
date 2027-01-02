import {
  getDueCounts,
  getNewCardsTodayInfo,
  getNextDueCard,
  getPracticeCard,
  getUpcomingDueCards,
  getWithheldNewCount,
} from "../../utils/cards.ts";
import { listFeeds } from "../../utils/newCards.ts";
import { getAnimeLabel, getArtistLabel, getManualDeckLabel } from "../../utils/decks.ts";
import { hasOwnProgress, partsInUse } from "../../utils/deckSchedule.ts";
import { getMyDeckOptions, NO_DECK_OPTIONS, isInMyDecks, resolveStudyCriterion } from "../../utils/myDecks.ts";
import { offlineHiddenCount } from "../../utils/offlinePlayable.ts";
import { parseGradingCriterion } from "../../utils/gradingCriterion.ts";
import { parseStudyFilters } from "../../utils/studyFilters.ts";
import { parseBuriedCardIds, parsePreferredCardId, parseRecentCardIds } from "../../utils/studyRecent.ts";
import { getStudyDay } from "../../utils/studyDay.ts";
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
  // grading as the card being served, and re-reading the deck per call would
  // let one changed mid-request split them.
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
      schedule: null,
      hasOwnProgress: false,
      partsInUse: [],
      ...NO_DECK_OPTIONS,
      offlineHidden: 0,
      newCardsToday: { introduced: 0, limit: 0 },
      dueCounts: { new: 0, learning: 0, review: 0 },
      withheldNewCount: 0,
      day: null,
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
    schedule: listFeeds(criterion, scope.type === "all" ? null : scope)[0]?.schedule ?? null,
    hasOwnProgress: scope.type !== "all" && hasOwnProgress(scope, criterion),
    partsInUse: scope.type === "all" ? [] : partsInUse(scope, criterion),
    ...(scope.type === "all" ? NO_DECK_OPTIONS : getMyDeckOptions({ ...scope, criterion })),
    offlineHidden: offlineHiddenCount(),
    newCardsToday: getNewCardsTodayInfo(scope, criterion),
    dueCounts: getDueCounts(scope, criterion, includeNewBeyondLimit, filters, buriedIds),
    withheldNewCount: getWithheldNewCount(scope, criterion, filters),
    day: nextCard ? null : getStudyDay(scope, criterion),
    upcoming: getUpcomingDueCards(scope, nextCard?.id, 2, includeNewBeyondLimit, criterion, filters, recentIds, buriedIds),
  };
});
