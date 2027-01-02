import type { ClipSource } from "../utils/clipSource";
import type { MyDeckPlayback } from "~/composables/useMyDecks";
import type { AudioFirstStyle } from "~/utils/audioFirst";
import type { GradingCategory, GradingCriterion, RoundResults } from "~/utils/criterionGrading";
import type { StudyFilters } from "~/utils/studyFilters";
import type { DueCounts } from "./useMyDecks";
import type { StudyDay } from "~/utils/studyDay";

export type StudyScope =
  | { type: "all" }
  | { type: "artist"; id: number }
  | { type: "anime"; id: number }
  | { type: "created"; id: number };

export interface NewCardsToday {
  introduced: number;
  limit: number;
}

export interface CardWithDetails {
  id: number;
  songId: number;
  localVideoPath: string | null;
  localAudioPath: string | null;
  animethemesVideoUrl: string | null;
  animethemesAudioUrl: string | null;
  notes: string | null;
  suspended: boolean;
  known: boolean;
  audioFirst: boolean;
  audioFirstStyle: AudioFirstStyle;
  playsAsAudio: boolean;
  status: "new" | "learning" | "known" | "suspended";
  box: number;
  streak: number;
  nextReviewAt: string;
  createdAt: string;
  songTitle: string;
  songTitleNative: string;
  themeSlot: string;
  artistId: number;
  artistName: string;
  animeId: number;
  animeAniListId: number;
  animeAnimethemesSlug: string | null;
  animethemesVideoSlug: string | null;
  animeTitleEnglish: string;
  animeTitleRomaji: string;
  animeTitleNative: string;
  animeCoverImageUrl: string | null;
  animeYear: number | null;
  animeSeason: string | null;
  animeFormat: string | null;
  animeAverageScore: number | null;
  animeStudios: string[];
  animeTags: { name: string; rank: number }[];
}

/** One thing a served card is due for, with its own progress. */
export interface StudyAsk {
  category: GradingCategory;
  kind: keyof DueCounts;
  box: number;
  streak: number;
}

export interface StudyCard extends CardWithDetails {
  asks: StudyAsk[];
}

function scopeQuery(scope: StudyScope): Record<string, string | number> {
  return scope.type === "all" ? { type: "all" } : { type: scope.type, id: scope.id };
}

export function useStudySession(
  scope: ComputedRef<StudyScope | null>,
  audioOnly: ComputedRef<boolean>,
  clipSource: ComputedRef<ClipSource>,
  filters: Ref<StudyFilters>,
  trackOverride: Readonly<Ref<GradingCriterion | null>> = ref(null),
) {
  const { canUseRemote } = useNetworkMode();
  const currentCard = ref<StudyCard | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const sessionComplete = ref(false);
  const reviewing = ref(false);
  const reviewedCount = ref(0);
  // Bumped on every fetched card, even a repeat of the same id (e.g. a failed
  // card coming right back up) - lets the player key off "this presentation"
  // rather than "this card id" so it always gets a fresh mount.
  const presentationKey = ref(0);
  // False for a deck outside My decks, which Study serves nothing from.
  const inMyDecks = ref(true);
  const newCardsToday = ref<NewCardsToday | null>(null);
  const dueCounts = ref<DueCounts>({ new: 0, learning: 0, review: 0 });
  const offlineHidden = ref(0);
  // How many never-reviewed cards the daily cap is holding back right now.
  // Drives whether Study offers "Study new cards" at all.
  const withheldNewCount = ref(0);
  // Set once nothing at all is due, whatever the filters or buried cards.
  const day = ref<StudyDay | null>(null);
  // Session-only, like every other study toggle: released by studyNewCards()
  // and reset on scope change below, never persisted. The daily limit setting
  // itself is never written to - this only widens what this session asks for.
  const includeNewBeyondLimit = ref(false);
  // Infinite mode (feature 95b), session-only: once nothing is due the server
  // serves practice cards instead of ending the session. `practice` says the
  // card on screen is one of them, which is never reviewed or scheduled.
  const infinite = ref(false);
  const practice = ref(false);
  // Everything this session learns. What the card on screen is due for right
  // now is its own `asks`, which may be less.
  const criterion = ref<GradingCriterion>("title");
  // The deck's own schedule, sent back with each review; null for the shared one.
  const schedule = ref<string | null>(null);
  const hasOwnProgress = ref(false);
  const partsInUse = ref<GradingCategory[]>([]);
  // How this deck hides the picture (null shows it), set in My decks.
  const pictureStyle = ref<AudioFirstStyle | null>(null);
  // This deck's own Random start and Auto Reveal.
  const deckPlayback = ref<MyDeckPlayback>({ randomStart: false, autoReveal: null });
  // Cards reviewed most recently this session, oldest first. Sent with every
  // fetch so a box-1 card is not served straight back while others are due.
  const recentCardIds = ref<number[]>([]);
  // Cards skipped for the rest of this session (feature 87). Never stored, and
  // never reviewed, so their schedule is untouched.
  const buriedCardIds = ref<number[]>([]);
  // The log rows of the round submit() last saved, one per thing asked, for
  // Study's undo (feature 88). Null when nothing was saved.
  const lastReviewLogIds = ref<number[] | null>(null);

  const nextRequests = createLatestRequest();

  // preferCardId asks the server to serve that card first when it is still due,
  // which is how an undone card comes straight back. The type guard matters
  // because this is also handed around as a plain refresh callback.
  async function fetchNext(preferCardId?: number): Promise<boolean> {
    if (!scope.value) return false;
    const isCurrent = nextRequests.start();
    loading.value = true;
    error.value = null;
    try {
      const result = await $fetch<{
        card: StudyCard | null;
        inMyDecks: boolean;
        criterion: GradingCriterion;
        schedule: string | null;
        hasOwnProgress: boolean;
        partsInUse: GradingCategory[];
        pictureStyle: AudioFirstStyle | null;
        randomStart: boolean;
        autoReveal: MyDeckPlayback["autoReveal"];
        newCardsToday: NewCardsToday;
        practice?: boolean;
        dueCounts: DueCounts;
        offlineHidden?: number;
        withheldNewCount: number;
        day: StudyDay | null;
        upcoming: CardWithDetails[];
      }>("/api/study/next", {
        query: {
          ...scopeQuery(scope.value),
          ...(includeNewBeyondLimit.value ? { includeNew: "true" } : {}),
          ...(infinite.value ? { practice: "true" } : {}),
          filters: filtersQueryValue(filters.value),
          ...(trackOverride.value ? { track: trackOverride.value } : {}),
          ...(recentCardIds.value.length > 0 ? { recent: recentCardIds.value.join(",") } : {}),
          ...(buriedCardIds.value.length > 0 ? { bury: buriedCardIds.value.join(",") } : {}),
          ...(typeof preferCardId === "number" ? { prefer: preferCardId } : {}),
        },
      });
      // A deck or filter switched while this was in flight: its card is stale.
      if (!isCurrent()) return false;
      currentCard.value = result.card;
      inMyDecks.value = result.inMyDecks;
      criterion.value = result.criterion;
      schedule.value = result.schedule;
      hasOwnProgress.value = result.hasOwnProgress;
      partsInUse.value = result.partsInUse;
      pictureStyle.value = result.pictureStyle;
      deckPlayback.value = { randomStart: result.randomStart, autoReveal: result.autoReveal };
      practice.value = result.practice === true;
      sessionComplete.value = result.card === null;
      newCardsToday.value = result.newCardsToday;
      dueCounts.value = result.dueCounts;
      offlineHidden.value = result.offlineHidden ?? 0;
      withheldNewCount.value = result.withheldNewCount;
      day.value = result.day;
      if (result.card) presentationKey.value += 1;

      // Best-effort: warm the cache for the next couple of due cards before
      // the queue actually reaches them (current card's own warm-up is
      // StudyMediaPlayer's job, triggered separately on mount).
      for (const upcomingCard of result.upcoming) {
        if (!canUseRemote.value) break;
        const url = resolveRemotePrefetchUrl(upcomingCard, audioOnly.value || playsAsAudio(upcomingCard), clipSource.value);
        if (url) $fetch("/api/media/prefetch", { method: "POST", body: { url } }).catch(() => {});
      }
      return true;
    } catch (err) {
      if (!isCurrent()) return false;
      error.value = extractErrorMessage(err, "Failed to load the next card.");
      return false;
    } finally {
      if (isCurrent()) loading.value = false;
    }
  }

  async function submit(results: RoundResults) {
    if (reviewing.value || !currentCard.value) return false;
    const cardId = currentCard.value.id;
    if (practice.value) {
      lastReviewLogIds.value = null;
      reviewedCount.value += 1;
      recentCardIds.value = withRecentCard(recentCardIds.value, cardId);
      return true;
    }
    reviewing.value = true;
    error.value = null;
    try {
      const saved = await $fetch<{ reviewLogIds: number[] }>("/api/study/review", {
        method: "POST",
        body: { cardId, results, schedule: schedule.value },
      });
      lastReviewLogIds.value = saved.reviewLogIds;
      reviewedCount.value += 1;
      recentCardIds.value = withRecentCard(recentCardIds.value, cardId);
      return true;
    } catch (err) {
      error.value = extractErrorMessage(err, "Failed to submit review.");
      return false;
    } finally {
      reviewing.value = false;
    }
  }

  // Reverses a saved review on the server, then serves that card again.
  // A practice answer (null id) was never saved, so there is nothing to reverse.
  async function undo(reviewLogIds: number[] | null, cardId: number): Promise<boolean> {
    if (reviewing.value || loading.value) return false;
    if (reviewLogIds !== null) {
      reviewing.value = true;
      error.value = null;
      try {
        await $fetch("/api/study/undo", { method: "POST", body: { reviewLogIds } });
      } catch (err) {
        error.value = extractErrorMessage(err, "Failed to undo the review.");
        return false;
      } finally {
        reviewing.value = false;
      }
    }
    reviewedCount.value = Math.max(0, reviewedCount.value - 1);
    recentCardIds.value = withoutCard(recentCardIds.value, cardId);
    await fetchNext(cardId);
    return true;
  }

  async function bury(cardId: number) {
    buriedCardIds.value = withBuriedCard(buriedCardIds.value, cardId);
    await fetchNext();
  }

  // After a card is suspended or marked known, the server stops serving it; just move on.
  async function skip(cardId: number) {
    recentCardIds.value = withoutCard(recentCardIds.value, cardId);
    await fetchNext();
  }

  // After a card is deleted from the library, forget it and move on.
  async function removeDeleted(cardId: number) {
    recentCardIds.value = withoutCard(recentCardIds.value, cardId);
    buriedCardIds.value = withoutCard(buriedCardIds.value, cardId);
    await fetchNext();
  }

  // Releases the daily new-card cap for the rest of this session and pulls the
  // first previously-withheld card straight away.
  async function studyNewCards() {
    includeNewBeyondLimit.value = true;
    await fetchNext();
  }

  watch(
    scope,
    (value) => {
      reviewedCount.value = 0;
      recentCardIds.value = [];
      buriedCardIds.value = [];
      sessionComplete.value = false;
      error.value = null;
      currentCard.value = null;
      includeNewBeyondLimit.value = false;
      infinite.value = false;
      practice.value = false;
      if (value) fetchNext();
    },
    { immediate: true },
  );

  // Unlike a scope change, the session itself carries on: only the queue it
  // draws from narrows or widens, so the card on screen is replaced.
  watch(filters, () => {
    if (scope.value) fetchNext();
  });

  watch(trackOverride, () => {
    if (scope.value) fetchNext();
  });

  watch(infinite, () => {
    if (scope.value) fetchNext();
  });

  return {
    currentCard,
    loading,
    error,
    sessionComplete,
    inMyDecks,
    reviewing,
    reviewedCount,
    presentationKey,
    newCardsToday,
    dueCounts,
    offlineHidden,
    withheldNewCount,
    day,
    criterion,
    schedule,
    hasOwnProgress,
    partsInUse,
    pictureStyle,
    deckPlayback,
    infinite,
    practice,
    lastReviewLogIds,
    submit,
    undo,
    studyNewCards,
    bury,
    skip,
    removeDeleted,
    refresh: fetchNext,
  };
}
