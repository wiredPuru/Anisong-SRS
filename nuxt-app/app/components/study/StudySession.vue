<script setup lang="ts">
import type { ClipSource } from "~/utils/clipSource";
import { answerFromCard, type AfterAnswer, type AnswerCardTheme } from "~/utils/answerReveal";
import type { CardWithDetails, StudyScope } from "~/composables/useStudySession";
import type { AnimeAnswerOption } from "~/composables/useAnimeAnswerSearch";
import type { TypedAnswerCategories } from "~/utils/typedAnswerCategories";
import type { ThemeSlotSelection } from "~/utils/themeSlotAnswer";
import type { GradingCategory, GradingCriterion, RoundResults } from "~/utils/criterionGrading";
import type { StudyFilters } from "~/utils/studyFilters";
import type { BonusCategoryResult, QuizScore } from "~/utils/quizScore";
import type { BurstRect } from "~/utils/scoreBurst";
import { buildBurstPlan, COMBO_SHAKE_FROM } from "~/utils/scoreBurst";
import { buildSourceLinks } from "~/utils/sourceLinks";
import { eventKey, type HotkeyActionId } from "~/utils/hotkeys";
import { typedGiveUpApplies } from "~/utils/hotkeyTarget";
import { RETYPE_MISSED_STORAGE_KEY, retypeParts } from "~/utils/retypeAnswer";
import { ENTER_PICKS_TOP_STORAGE_KEY } from "~/utils/topSuggestion";

const route = useRoute();
const typedAnswers = ref(false);
const TYPED_ANSWERS_STORAGE_KEY = "gaqSrs:typedAnswers";
const typedAnswerCategories = ref<TypedAnswerCategories>({ ...DEFAULT_TYPED_ANSWER_CATEGORIES });
// After a miss, the right answer has to be typed out before the next song.
const retypeMissed = ref(false);
const enterPicksTop = ref(false);
// A deck is studied on the grading it was opened with. In Study all, Anime name
// switched off moves the session onto the track for what is still asked, while
// manual Pass/Fail always grades the anime title.
const studyTrack = computed<GradingCriterion | null>(() => {
  if (scope.value && scope.value.type !== "all") {
    return GRADING_CRITERIA.find((entry) => entry === route.query.track) ?? null;
  }
  return typedAnswers.value ? trackWithoutAnime(typedAnswerCategories.value) : null;
});

onMounted(() => {
  try {
    typedAnswers.value = localStorage.getItem(TYPED_ANSWERS_STORAGE_KEY) === "1";
  } catch {
    // Storage can be unavailable; the toggle still works for this visit.
  }
  try {
    retypeMissed.value = localStorage.getItem(RETYPE_MISSED_STORAGE_KEY) === "1";
    enterPicksTop.value = localStorage.getItem(ENTER_PICKS_TOP_STORAGE_KEY) === "1";
  } catch {
    // Storage can be unavailable; the settings still work for this visit.
  }
  try {
    const stored = localStorage.getItem(TYPED_ANSWER_CATEGORIES_STORAGE_KEY);
    if (stored) typedAnswerCategories.value = { ...DEFAULT_TYPED_ANSWER_CATEGORIES, ...JSON.parse(stored) };
  } catch {
    // Storage can be unavailable or hold invalid JSON; the defaults still work for this visit.
  }
});

watch(typedAnswers, (value) => {
  try {
    localStorage.setItem(TYPED_ANSWERS_STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Keep the current session usable when persistence is blocked.
  }
});

watch(retypeMissed, (value) => {
  try {
    localStorage.setItem(RETYPE_MISSED_STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Keep the current session usable when persistence is blocked.
  }
});

watch(enterPicksTop, (value) => {
  try {
    localStorage.setItem(ENTER_PICKS_TOP_STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Keep the current session usable when persistence is blocked.
  }
});

watch(typedAnswerCategories, (value) => {
  try {
    localStorage.setItem(TYPED_ANSWER_CATEGORIES_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Keep the current session usable when persistence is blocked.
  }
}, { deep: true });

type ScopeResult = { valid: true; scope: StudyScope } | { valid: false };

const scopeResult = computed<ScopeResult>(() => {
  const type = route.query.type;

  if (type === "all") {
    return { valid: true, scope: { type: "all" } };
  }

  if (type === "artist" || type === "anime" || type === "created") {
    const idRaw = route.query.id;
    const id = Number(idRaw);
    if (typeof idRaw === "string" && idRaw.trim() !== "" && Number.isFinite(id)) {
      return { valid: true, scope: { type, id } };
    }
  }

  return { valid: false };
});

const scope = computed<StudyScope | null>(() => (scopeResult.value.valid ? scopeResult.value.scope : null));

// Fetched and resolved before useStudySession is called below, since its
// internal immediate watch fires the first fetchNext() (and thus the first
// lookahead prefetch) synchronously during setup - audioOnly must already
// hold its real value by then, not resolve asynchronously afterward.
const { data: studySettings, refresh: refreshStudySettings } = await useFetch<{
  boxOneStreakRequired: number;
  defaultDownloadFolder: string | null;
  playbackMode: "auto" | "audioOnly";
  autoDownload: boolean;
  japaneseBreakdown: boolean;
  afterAnswer: AfterAnswer;
  answerCardTheme: AnswerCardTheme;
  clipSource: ClipSource;
}>("/api/media-library");

const hasDefaultDownloadFolder = computed(() => Boolean(studySettings.value?.defaultDownloadFolder));
const persistedAudioOnly = computed(() => studySettings.value?.playbackMode === "audioOnly");
const autoDownload = computed(() => studySettings.value?.autoDownload ?? false);
const clipSource = computed(() => studySettings.value?.clipSource ?? "anisongdb");
const japaneseBreakdown = computed(() => studySettings.value?.japaneseBreakdown ?? false);
const afterAnswer = computed(() => studySettings.value?.afterAnswer ?? "details");
const showDetailsOnReveal = computed(() => afterAnswer.value === "details");

// A session-only override of the persisted Playback mode setting, toggled
// from the display-toggles row below. `null` means "follow /settings".
// Deliberately never changes the currently-mounted player's media type live
// - see playerAudioOnly below - since a reactive mid-playback swap is
// exactly what caused features 18 and 32 to be abandoned (overlapping
// audio streams). Resets every visit, like Hide Video/Hide Info/Random
// start already do; never persisted to localStorage.
const { autoplayNext, toggle: toggleAutoplay } = useAutoplayNext();

const sessionAudioOnlyOverride = ref<boolean | null>(null);

// Read during setup, not onMounted: the session's first fetch fires from an
// immediate watch below, and has to go out already filtered.
function loadStudyFilters(): StudyFilters {
  if (!import.meta.client) return { ...EMPTY_STUDY_FILTERS };
  try {
    return readStoredFilters(localStorage.getItem(STUDY_FILTERS_STORAGE_KEY));
  } catch {
    return { ...EMPTY_STUDY_FILTERS };
  }
}
// /decks' "Openings only" and "Endings only" shortcuts arrive as ?themes=.
function withThemesParam(filters: StudyFilters): StudyFilters {
  const type = parseThemesParam(route.query.themes);
  return type ? onlyThemeType(filters, type) : filters;
}
const studyFilters = ref<StudyFilters>(withThemesParam(loadStudyFilters()));
watch(() => route.query.themes, () => {
  studyFilters.value = withThemesParam(studyFilters.value);
});
const activeFilterCount = computed(() => countActiveFilters(studyFilters.value));
const dayStatus = computed(() => day.value && describeStudyDay(day.value));

watch(studyFilters, (value) => {
  try {
    localStorage.setItem(STUDY_FILTERS_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Keep the current session usable when persistence is blocked.
  }
});
const effectiveAudioOnly = computed(() => sessionAudioOnlyOverride.value ?? persistedAudioOnly.value);

const {
  currentCard,
  loading,
  error,
  sessionComplete,
  inMyDecks,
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
  undo: undoReview,
  studyNewCards,
  bury: buryCard,
  skip: skipCard,
  removeDeleted,
  refresh: refreshStudySession,
} = useStudySession(scope, effectiveAudioOnly, clipSource, studyFilters, studyTrack);

const studyDeck = computed(() => (scope.value && scope.value.type !== "all" ? { ...scope.value, criterion: criterion.value } : null));
const sessionCategories = computed(() => requiredCategories(criterion.value));
// What this card is due for, which can be less than the deck learns.
const asked = computed<GradingCriterion>(() => buildCriterion(currentCard.value?.asks.map((ask) => ask.category) ?? []) ?? criterion.value);
const askedKinds = computed(() => (practice.value ? [] : (currentCard.value?.asks.map((ask) => ask.kind) ?? [])));
const requiredAnswers = computed(() => requiredCategories(asked.value));
const categoryLockState = computed(() => categoryLock(scope.value?.type ?? null, criterion.value));
const visibleAnswers = computed(() => visibleAnswerCategories(criterion.value, asked.value, typedAnswerCategories.value));
const showSongAnswer = computed(() => visibleAnswers.value.songName);
const showThemeSlotAnswer = computed(() => visibleAnswers.value.themeSlot);
// A round with no anime question makes the song, or failing that the artist or
// the OP/ED number, its main answer rather than a row under it.
const mainAnswer = computed<"anime" | "song" | "artist" | "slot">(() => {
  const { anime, songName, artist } = requiredAnswers.value;
  return anime ? "anime" : songName ? "song" : artist ? "artist" : "slot";
});
const MAIN_LABELS = { anime: "Anime", song: "Song", artist: "Artist", slot: "OP/ED" } as const;
const MAIN_CATEGORIES = { anime: "title", song: "song", artist: "artist", slot: "slot" } as const;
const showArtistAnswer = computed(() => visibleAnswers.value.artist && mainAnswer.value !== "artist");
// Absent for a session on the anime title alone, which needs no reminder.
const askedCopy = computed(() => (criterion.value === "title" ? null : describeCriterion(asked.value)));
const knownAnime = computed(() => {
  const { anime, themeSlot } = requiredAnswers.value;
  return themeSlot && !anime && currentCard.value ? correctAnimeTitle(currentCard.value) : null;
});
const learningParts = computed(() =>
  (currentCard.value?.asks ?? [])
    .filter((ask) => ask.box === 1)
    .map((ask) => ({ streak: ask.streak, label: askedCopy.value ? describeCriterion(ask.category).track : undefined })),
);
const currentSourceLinks = computed(() => (currentCard.value ? buildSourceLinks(currentCard.value) : []));

// Snapshotted only when a new presentation begins (StudyMediaPlayer fully
// remounts on presentationKey), so toggling "Audio only" mid-card never
// changes the prop on an already-mounted player instance - it only ever
// takes effect starting with the next card.
const playerAudioOnly = ref(effectiveAudioOnly.value);
watch(presentationKey, () => {
  playerAudioOnly.value = effectiveAudioOnly.value;
});

function onLocalPathUpdated({ kind, localPath }: { kind: "video" | "audio"; localPath: string }) {
  if (!currentCard.value) return;
  currentCard.value = {
    ...currentCard.value,
    ...(kind === "video" ? { localVideoPath: localPath } : { localAudioPath: localPath }),
  };
}

function onLocalPathCleared({ kind }: { kind: "video" | "audio" }) {
  if (!currentCard.value) return;
  currentCard.value = {
    ...currentCard.value,
    ...(kind === "video" ? { localVideoPath: null } : { localAudioPath: null }),
  };
}

interface SessionHistoryEntry {
  card: CardWithDetails;
  // Right only when everything asked was; results has each part.
  result: "pass" | "fail";
  results: RoundResults;
  // Null for a practice answer in infinite mode, which is never saved.
  reviewLogIds: number[] | null;
  // The typed-answer score before this round, so undo can take its points and
  // combo back. Null for a manual Pass/Fail, which never touches the score.
  scoreBefore: QuizScore | null;
}

interface QuizResultPhase {
  presentationKey: number;
  result: "pass" | "fail";
  results: RoundResults;
  selectedTitle: string | null;
  correctTitle: string;
  mainCorrect: boolean;
  pointsAwarded: number;
  bonusResults: BonusCategoryResult[];
}

// Every card actually reviewed this session, in order - load-bearing for a
// future study-session-log feature, which should read this directly rather
// than re-deriving it. Session-only, like Hide Video/Hide Info/Random
// start/Ambient mode; resets on scope change below.
const sessionHistory = ref<SessionHistoryEntry[]>([]);
const quizScore = ref(createQuizScore());
const quizResult = ref<QuizResultPhase | null>(null);
const missedParts = computed(() =>
  retypeMissed.value && quizResult.value && currentCard.value
    ? retypeParts(currentCard.value, missedCategories(quizResult.value.results))
    : [],
);
const retypeDone = ref(false);
const quizResultRef = ref<{ focusRetype: () => void } | null>(null);
// A manual Pass/Fail holds on the card until Next.
const manualResult = ref<{ presentationKey: number; result: "pass" | "fail"; results: RoundResults } | null>(null);
// A card due for several things is graded one at a time. These are the ones
// done so far; the round is saved once the last is in.
const manualParts = ref<RoundResults>({});
const nextManualPart = computed<GradingCategory | null>(() =>
  criterionCategories(asked.value).find((category) => !manualParts.value[category]) ?? null,
);
const manualResultParts = computed(() =>
  criterionCategories(asked.value).flatMap((category) => {
    const result = manualResult.value?.results[category];
    return result ? [{ label: describeCriterion(category).track, result }] : [];
  }),
);
const roundResult = computed(() => quizResult.value !== null || manualResult.value !== null);
// Whatever the Opening/Ending picker currently holds when the anime answer
// is submitted or given up - null means the bonus category was skipped for
// this question, not graded as wrong. Reset per card below.
const themeSlotSelection = ref<ThemeSlotSelection | null>(null);
// Whatever the Song name box holds at submit time, trimmed - null means the
// category was skipped for this question, same rule as the picker above.
const songAnswerText = ref<string | null>(null);
const artistAnswerText = ref<string | null>(null);

watch(scope, () => {
  sessionHistory.value = [];
  quizScore.value = createQuizScore();
  quizResult.value = null;
  manualResult.value = null;
});

const burstLayerRef = ref<{
  launch: (plan: ReturnType<typeof buildBurstPlan>, refs: { origin: BurstRect; targetEl: HTMLElement | null }) => void;
  cancel: () => void;
} | null>(null);
const answerStackRef = ref<HTMLElement | null>(null);
const playerPaneRef = ref<HTMLElement | null>(null);

const stageStyle = usePlayerFrameBox(playerPaneRef, presentationKey);

// What is still a secret this round: the typed answer before it is graded, or
// Hide Info before it is revealed. The bar and the details card both blank
// themselves until then.
const detailsHidden = computed(() =>
  (typedAnswers.value && !quizResult.value) || (hideInfo.value && !autoRevealedThisCard.value && !quizResult.value),
);

const scoreChipRef = ref<{ chipEl: HTMLElement | null; countUp: (points?: number) => void; settle: () => void; shake: () => void } | null>(null);

// Where a burst starts. Read before the grade is written, because setting
// quizResult unmounts the answer stack the burst should fly from; the player
// pane's centre is the fallback for a card answered some other way.
function readBurstOrigin(): BurstRect {
  const el = answerStackRef.value ?? playerPaneRef.value;
  const rect = el?.getBoundingClientRect();
  if (rect) return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  return { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
}

// Session-only visual feedback for the moment a grade lands - never persisted,
// cleared on its own after the CSS animation finishes.
const gradeFlash = ref<"pass" | "fail" | null>(null);
// How long the grade moment (rings, particles, Kai and the banner) stays mounted.
const GRADE_MOMENT_MS = 1400;
let gradeFlashTimeout: ReturnType<typeof setTimeout> | null = null;

function flashGrade(result: "pass" | "fail") {
  if (gradeFlashTimeout) clearTimeout(gradeFlashTimeout);
  gradeFlash.value = null;
  // Restart the CSS animation even on the same result back-to-back (e.g. two
  // quick fails): re-add the class on the next tick rather than relying on
  // the class staying set, which wouldn't retrigger the animation at all.
  nextTick(() => {
    gradeFlash.value = result;
    gradeFlashTimeout = setTimeout(() => {
      gradeFlash.value = null;
    }, GRADE_MOMENT_MS);
  });
}

onUnmounted(() => {
  if (gradeFlashTimeout) clearTimeout(gradeFlashTimeout);
  if (comboShakeTimeout) clearTimeout(comboShakeTimeout);
});

const cardEditing = ref(false);
const cardEditPanelRef = ref<{ toggle: () => void; close: () => void } | null>(null);
// D flips the picture over to the card's details, notes and editor; the clip
// keeps playing underneath.
const DETAILS_STORAGE_KEY = "gaqSrs:studyDetails";
const showDetails = ref(false);

onMounted(() => {
  try {
    showDetails.value = showDetailsOnReveal.value && localStorage.getItem(DETAILS_STORAGE_KEY) === "1";
  } catch {
    showDetails.value = false;
  }
});
watch(showDetails, (open) => {
  try {
    localStorage.setItem(DETAILS_STORAGE_KEY, open ? "1" : "0");
  } catch {
    // Not remembered without storage; the drawer still opens and closes.
  }
});
// J flips to the Japanese breakdown, a second card behind the same picture.
// Only one of the two is open at a time, and it only exists when its Settings
// toggle is on.
const showJapanese = ref(false);
const japaneseOpen = computed(() => showJapanese.value && japaneseBreakdown.value);
watch(showDetails, (open) => {
  if (open) showJapanese.value = false;
});
watch(showJapanese, (open) => {
  if (open) showDetails.value = false;
});
function toggleJapanese() {
  if (japaneseBreakdown.value) showJapanese.value = !showJapanese.value;
}
// A new song always opens on the picture, even if the last one was flipped.
watch(presentationKey, () => {
  showDetails.value = false;
  showJapanese.value = false;
  resetThemes();
});
// A graded round, typed or manual, right or wrong, shows the details until the
// next song, unless Settings keeps Study on the picture.
watch(roundResult, (shown) => {
  if (shown && showDetailsOnReveal.value) showDetails.value = true;
});
watch(cardEditing, (editing) => {
  if (editing) showDetails.value = true;
});
// The editor sits on the details side and locks grading while open, so flipping
// back to the picture closes it, the same as E (unsaved edits are dropped).
watch(showDetails, (open) => {
  if (!open && cardEditing.value) cardEditPanelRef.value?.close();
});
const submissionBusy = ref(false);
const awaitingNextCard = ref(false);
let reviewSubmission = createReviewSubmission();
watch([presentationKey, scope], () => {
  reviewSubmission = createReviewSubmission();
  awaitingNextCard.value = false;
  // Nothing should still be flying toward a chip that has moved or a total
  // that no longer applies, and the chip must land on the truth, not
  // wherever a cancelled tween happened to be.
  burstLayerRef.value?.cancel();
  scoreChipRef.value?.settle();
  quizResult.value = null;
  manualResult.value = null;
  cardEditing.value = false;
  sourceActionError.value = null;
  themeSlotSelection.value = null;
  songAnswerText.value = null;
  artistAnswerText.value = null;
  manualParts.value = {};
});

function gradeManualPart(result: "pass" | "fail") {
  const part = nextManualPart.value;
  if (!part || answerControlsDisabled.value) return;
  manualParts.value = { ...manualParts.value, [part]: result };
  if (nextManualPart.value === null) void submitReview(manualParts.value);
}

function regradeManualPart(category: GradingCategory) {
  const { [category]: _, ...rest } = manualParts.value;
  manualParts.value = rest;
}

async function submitReview(results: RoundResults) {
  if (submissionBusy.value || loading.value || cardEditing.value || viewedHistoryEntry.value || showSessionLog.value || showThemes.value || showFilters.value || showFindSource.value || !currentCard.value) return;
  const reviewedCard = currentCard.value;
  const presentation = presentationKey.value;
  const scopeKey = JSON.stringify(scope.value);
  const stillCurrent = () => presentationKey.value === presentation && JSON.stringify(scope.value) === scopeKey;
  submissionBusy.value = true;
  try {
    const saveState = await reviewSubmission.saveOnce(() => submit(results));
    if (!stillCurrent()) return;
    if (saveState !== "saved") {
      // Nothing was stored, so the card can be graded again.
      manualParts.value = {};
      return;
    }
    awaitingNextCard.value = true;
    const result = overallResult(results);
    flashGrade(result);
    sessionHistory.value.push({ card: reviewedCard, result, results, reviewLogIds: lastReviewLogIds.value, scoreBefore: null });
    manualResult.value = { presentationKey: presentation, result, results };
    revealCurrentCard();
  } finally {
    submissionBusy.value = false;
  }
}

// Fire-and-forget decoration: the grade is already written by the time this
// runs, and a failure here must never cost the user their answer.
function launchScoreBursts(grade: Parameters<typeof buildBurstPlan>[0], origin: BurstRect) {
  const plan = buildBurstPlan(grade);
  // After the tick, so the score chip has the new total in props by the time
  // a burst credits it. Reduced motion credits synchronously inside launch,
  // and would otherwise clamp against a score prop still holding the old
  // value. The origin rect is already captured, so deferring costs nothing.
  if (plan.length) {
    void nextTick(() => burstLayerRef.value?.launch(plan, { origin, targetEl: scoreChipRef.value?.chipEl ?? null }));
  }
  if (grade.result === "pass" && grade.combo >= COMBO_SHAKE_FROM) shakePlayer();
  if (grade.result === "fail" && grade.previousCombo > 0) scoreChipRef.value?.shake();
}

// A long streak earns a kick on the frame itself, not just a bigger number.
const comboShake = ref(false);
let comboShakeTimeout: ReturnType<typeof setTimeout> | null = null;

function shakePlayer() {
  if (comboShakeTimeout) clearTimeout(comboShakeTimeout);
  comboShake.value = false;
  nextTick(() => {
    comboShake.value = true;
    comboShakeTimeout = setTimeout(() => (comboShake.value = false), 320);
  });
}

function correctAnimeTitle(card: CardWithDetails): string {
  return card.animeTitleEnglish || card.animeTitleRomaji || card.animeTitleNative;
}

// Null when the song box was left blank, so a required song reads as
// unanswered rather than wrong.
function songAnswerCorrect(reviewedCard: CardWithDetails): boolean | null {
  const songPick = songAnswerText.value?.trim();
  return songPick ? evaluateSongAnswer(reviewedCard, songPick) : null;
}

// Null while the picker is untouched: an OP/ED number the deck requires then
// reads as unanswered, never as a guess of "OP1".
function themeSlotAnswerCorrect(reviewedCard: CardWithDetails): boolean | null {
  const pick = themeSlotSelection.value;
  return pick ? evaluateThemeSlotAnswer(reviewedCard.themeSlot, pick) : null;
}

function artistAnswerCorrect(reviewedCard: CardWithDetails): boolean | null {
  const pick = artistAnswerText.value?.trim();
  return pick ? evaluateArtistAnswer(reviewedCard, pick) : null;
}

function expectedThemeSlotLabel(reviewedCard: CardWithDetails): string {
  const normalized = normalizeThemeSlot(reviewedCard.themeSlot);
  return normalized ? formatThemeSlot(normalized) : reviewedCard.themeSlot;
}

// Grades whatever each enabled bonus category currently holds and folds any
// bonus points into quizScore. A category left blank at submit time is
// skipped entirely - omitted from the result, not graded as wrong. A category
// the deck requires is part of the round's grade instead: it always shows,
// blank or not, and never adds bonus points.
function gradeBonusCategories(reviewedCard: CardWithDetails): BonusCategoryResult[] {
  const results: BonusCategoryResult[] = [];
  const songPick = songAnswerText.value?.trim();
  // A song-graded round shows the song as its main answer (saveTypedAnswer),
  // so it gets no row here at all.
  if (requiredAnswers.value.songName && mainAnswer.value !== "song") {
    results.push({
      category: "songName",
      correct: songAnswerCorrect(reviewedCard) === true,
      pointsAwarded: 0,
      selectedLabel: songPick || "(blank)",
      correctLabel: reviewedCard.songTitle,
      required: true,
    });
  } else if (songPick && mainAnswer.value !== "song") {
    const correct = evaluateSongAnswer(reviewedCard, songPick);
    const transition = applyBonusCategory(quizScore.value, correct);
    quizScore.value = transition.score;
    results.push({
      category: "songName",
      correct,
      pointsAwarded: transition.pointsAwarded,
      selectedLabel: songPick,
      correctLabel: reviewedCard.songTitle,
    });
  }
  const themeSlotPick = themeSlotSelection.value;
  if (requiredAnswers.value.themeSlot && mainAnswer.value !== "slot") {
    results.push({
      category: "themeSlot",
      correct: themeSlotAnswerCorrect(reviewedCard) === true,
      pointsAwarded: 0,
      selectedLabel: themeSlotPick ? formatThemeSlot(themeSlotPick) : "(blank)",
      correctLabel: expectedThemeSlotLabel(reviewedCard),
      required: true,
    });
  } else if (themeSlotPick && mainAnswer.value !== "slot") {
    const correct = evaluateThemeSlotAnswer(reviewedCard.themeSlot, themeSlotPick);
    const transition = applyBonusCategory(quizScore.value, correct);
    quizScore.value = transition.score;
    results.push({
      category: "themeSlot",
      correct,
      pointsAwarded: transition.pointsAwarded,
      selectedLabel: formatThemeSlot(themeSlotPick),
      correctLabel: expectedThemeSlotLabel(reviewedCard),
    });
  }
  const artistPick = artistAnswerText.value?.trim();
  if (showArtistAnswer.value && requiredAnswers.value.artist) {
    results.push({
      category: "artist",
      correct: artistAnswerCorrect(reviewedCard) === true,
      pointsAwarded: 0,
      selectedLabel: artistPick || "(blank)",
      correctLabel: reviewedCard.artistName,
      required: true,
    });
  } else if (showArtistAnswer.value && artistPick) {
    const correct = evaluateArtistAnswer(reviewedCard, artistPick);
    const transition = applyBonusCategory(quizScore.value, correct);
    quizScore.value = transition.score;
    results.push({
      category: "artist",
      correct,
      pointsAwarded: transition.pointsAwarded,
      selectedLabel: artistPick,
      correctLabel: reviewedCard.artistName,
    });
  }
  return results;
}

async function saveTypedAnswer(animeResult: "pass" | "fail", selectedTitle: string | null) {
  if (submissionBusy.value || quizResult.value || loading.value || cardEditing.value || viewedHistoryEntry.value || showSessionLog.value || showThemes.value || showFilters.value || showFindSource.value || !currentCard.value) return;
  const reviewedCard = currentCard.value;
  const results = gradeTypedRound(asked.value, {
    anime: selectedTitle === null ? null : animeResult,
    song: songAnswerCorrect(reviewedCard),
    themeSlot: themeSlotAnswerCorrect(reviewedCard),
    artist: artistAnswerCorrect(reviewedCard),
  });
  const result = overallResult(results);
  const mainCorrect = results[MAIN_CATEGORIES[mainAnswer.value]] === "pass";
  const slotPick = themeSlotSelection.value;
  const shown = {
    anime: { selected: selectedTitle, correct: correctAnimeTitle(reviewedCard) },
    song: { selected: songAnswerText.value?.trim() || null, correct: reviewedCard.songTitle },
    artist: { selected: artistAnswerText.value?.trim() || null, correct: reviewedCard.artistName },
    slot: { selected: slotPick ? formatThemeSlot(slotPick) : null, correct: expectedThemeSlotLabel(reviewedCard) },
  }[mainAnswer.value];
  const presentation = presentationKey.value;
  const scopeKey = JSON.stringify(scope.value);
  const stillCurrent = () => presentationKey.value === presentation && JSON.stringify(scope.value) === scopeKey;
  submissionBusy.value = true;
  try {
    const saveState = await reviewSubmission.saveOnce(() => submit(results));
    if (saveState !== "saved" || !stillCurrent()) return;
    const scoreBefore = quizScore.value;
    const previousCombo = scoreBefore.combo;
    const burstOrigin = readBurstOrigin();
    const transition = applyQuizResult(quizScore.value, result);
    quizScore.value = transition.score;
    const bonusResults = gradeBonusCategories(reviewedCard);
    flashGrade(result);
    sessionHistory.value.push({ card: reviewedCard, result, results, reviewLogIds: lastReviewLogIds.value, scoreBefore });
    launchScoreBursts({
      result,
      answered: shown.selected !== null,
      pointsAwarded: transition.pointsAwarded,
      combo: quizScore.value.combo,
      previousCombo,
      bonusResults,
    }, burstOrigin);
    quizResult.value = {
      presentationKey: presentation,
      result,
      results,
      selectedTitle: shown.selected,
      correctTitle: shown.correct,
      mainCorrect,
      pointsAwarded: transition.pointsAwarded,
      bonusResults,
    };
  } finally {
    submissionBusy.value = false;
  }
}

function submitTypedAnswer(selection: AnimeAnswerOption) {
  if (!typedAnswers.value || viewedHistoryEntry.value || showSessionLog.value || showThemes.value || showFilters.value || showFindSource.value) return;
  const result = evaluateAnimeAnswer(currentCard.value?.animeAniListId, selection.aniListId);
  if (result !== "unavailable") void saveTypedAnswer(result, selection.titleEnglish || selection.titleRomaji || selection.titleNative);
}

// The song, artist or OP/ED box as the main answer: no anime is asked, so the
// result passed here is never read by gradeTypedRound.
function submitMainAnswer() {
  if (!typedAnswers.value || viewedHistoryEntry.value || showSessionLog.value || showThemes.value || showFilters.value || showFindSource.value) return;
  void saveTypedAnswer("fail", null);
}

// Giving up must not be graded on whatever is still in the box.
function giveUpMainAnswer() {
  if (mainAnswer.value === "slot") themeSlotSelection.value = null;
  else if (mainAnswer.value === "artist") artistAnswerText.value = null;
  else songAnswerText.value = null;
  submitMainAnswer();
}

function giveUpRound() {
  if (!typedAnswers.value || quizResult.value || answerControlsDisabled.value) return;
  if (mainAnswer.value === "anime") void saveTypedAnswer("fail", null);
  else giveUpMainAnswer();
}

const hotkeys = useHotkeys();
const { hint: hotkeyHint } = hotkeys;

// The pass key gives up a typed round. Inside an answer box only the right
// arrow does, with the caret at the end, so moving through typed text still works.
function isGiveUpKey(event: KeyboardEvent): boolean {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return false;
  if (!typedAnswers.value || quizResult.value || event.isComposing || showFilters.value || showFindSource.value) return false;
  const key = eventKey(event);
  if (key === null) return false;
  const target = event.target;
  const inTextField = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
  if (inTextField && (event.shiftKey || !answerStackRef.value?.contains(target))) return false;
  if (!inTextField && isTypingTarget(event)) return false;
  const caretAtEnd = inTextField && target.selectionStart === target.value.length && target.selectionEnd === target.value.length;
  return typedGiveUpApplies({ passKeys: hotkeys.keys("pass"), key, inTextField, caretAtEnd });
}

async function continueTypedAnswer() {
  if (!roundResult.value || submissionBusy.value || loading.value) return;
  if (missedParts.value.length && !retypeDone.value) {
    quizResultRef.value?.focusRetype();
    return;
  }
  awaitingNextCard.value = true;
  submissionBusy.value = true;
  try {
    const advanced = await reviewSubmission.advanceOnce(refreshStudySession);
    if (advanced) {
      quizResult.value = null;
      manualResult.value = null;
      awaitingNextCard.value = false;
    }
  } finally {
    submissionBusy.value = false;
  }
}

// Reveals the current card only (Hide Info stays on for the next one) without
// grading or advancing - same finalize-reveal path the `i` hotkey / Auto
// Reveal already use (onHideToggleChanged below). Fail/Pass only render once
// this (or one of those other paths) has already run, so submitReview() above
// never has to reveal-then-grade in one step anymore.
function revealCurrentCard() {
  if (typedAnswers.value) return;
  autoRevealedThisCard.value = true;
  stopAutoRevealTimeout();
  autoRevealRemainingMs = null;
}

// Pressing Reveal (button, bar or Enter) also flips to the details, where the
// answer is shown and the card is graded, unless Settings keeps Study on the
// picture. Auto Reveal only unveils in place.
function revealAndFlip() {
  if (typedAnswers.value) return;
  revealCurrentCard();
  if (showDetailsOnReveal.value) showDetails.value = true;
}

const mediaPlayerRef = ref<{ pause: () => void; playIfPaused: () => void } | null>(null);
const { showThemes, themeRow, previewing, setPreviewing, openThemes, closeThemes, resetThemes } = useThemePreview(
  () => isPlaybackActive.value,
  () => mediaPlayerRef.value?.playIfPaused(),
);
const viewedHistoryEntry = ref<SessionHistoryEntry | null>(null);
const showSessionLog = ref(false);
const showFilters = ref(false);

function applyStudyFilters(filters: StudyFilters) {
  studyFilters.value = filters;
  showFilters.value = false;
}

function clearStudyFilters() {
  studyFilters.value = { ...EMPTY_STUDY_FILTERS };
}

// Every answer control in the overlay shares one gate, so the anime box and
// the bonus controls can never disagree about whether the round is answerable.
const answerControlsDisabled = computed(() =>
  cardEditing.value || submissionBusy.value || awaitingNextCard.value || loading.value
  || viewedHistoryEntry.value !== null || showSessionLog.value || showThemes.value || showFilters.value || showFindSource.value,
);

function openHistoryCard(entry: SessionHistoryEntry) {
  mediaPlayerRef.value?.pause();
  viewedHistoryEntry.value = entry;
  showSessionLog.value = false;
}

const canUndo = computed(() =>
  sessionHistory.value.length > 0 && !cardEditing.value && !submissionBusy.value && !loading.value
  && viewedHistoryEntry.value === null && !showSessionLog.value && !showThemes.value && !showFilters.value && !showFindSource.value,
);

// The entry is dropped only once the server has undone it, so a refused undo
// leaves Previous and the session log accurate.
async function undoLastReview() {
  const entry = sessionHistory.value.at(-1);
  if (!canUndo.value || !entry) return;
  submissionBusy.value = true;
  try {
    const undone = await undoReview(entry.reviewLogIds, entry.card.id);
    if (!undone) return;
    sessionHistory.value.pop();
    if (entry.scoreBefore) quizScore.value = entry.scoreBefore;
    burstLayerRef.value?.cancel();
    scoreChipRef.value?.settle();
    quizResult.value = null;
    manualResult.value = null;
    manualParts.value = {};
    awaitingNextCard.value = false;
  } finally {
    submissionBusy.value = false;
  }
}

function openPreviousCard() {
  const entry = sessionHistory.value.at(-1);
  if (entry) openHistoryCard(entry);
}

function onHistoryCardUpdated(updated: CardWithDetails) {
  // A card can appear more than once in sessionHistory (failed, then
  // resurfaced and answered again), so every matching entry is kept in
  // sync, not just the one currently being viewed.
  for (const entry of sessionHistory.value) {
    if (entry.card.id === updated.id) entry.card = updated;
  }
  // A failed card can also resurface immediately (box 1, 0-day interval) as
  // the very next due card, so the just-reviewed card and the live one can
  // be the same id - keep both in sync when that happens.
  if (currentCard.value && currentCard.value.id === updated.id) {
    currentCard.value = { ...currentCard.value, ...updated };
  }
}

interface ManualDeck {
  id: number;
  name: string;
}

// Not awaited: the session is already fetching its first card, and its watchers
// use refs declared further down.
const { data: manualDecksData } = useFetch<{ decks: ManualDeck[] }>("/api/decks", {
  query: { type: "created" },
});
const manualDecks = computed(() => manualDecksData.value?.decks ?? []);

function onDeckCreated(deck: { id: number; name: string }) {
  manualDecksData.value = { decks: [...manualDecks.value, deck] };
}

const { data: membershipsData, refresh: refreshMemberships } = useFetch<{
  memberships: Record<number, number[]>;
}>("/api/decks/memberships");

const togglingMembership = reactive<Record<string, boolean>>({});
const deckToggleError = ref<string | null>(null);

async function toggleDeckMembership(cardId: number, deckId: number, checked: boolean) {
  const key = `${cardId}-${deckId}`;
  deckToggleError.value = null;
  togglingMembership[key] = true;
  try {
    await $fetch("/api/decks/cards", {
      method: checked ? "POST" : "DELETE",
      body: { deckId, cardId },
    });
  } catch (err) {
    deckToggleError.value = extractErrorMessage(err, "Failed to update deck membership.");
  } finally {
    await refreshMemberships();
    togglingMembership[key] = false;
  }
}

// StudyCardEditPanel declares a narrow card shape but emits the whole card the
// PATCH returned, so every edited field is applied rather than a named few -
// listing them by hand silently dropped notes when that field was added.
function onCardEdited(updated: { id: number } & Partial<CardWithDetails>) {
  // An answered card stays editable until Continue, and Previous card and the
  // session log read these entries, so they follow the edit too.
  for (const entry of sessionHistory.value) {
    if (entry.card.id === updated.id) entry.card = { ...entry.card, ...updated };
  }
  if (!currentCard.value || currentCard.value.id !== updated.id) return;
  currentCard.value = { ...currentCard.value, ...updated };
}

// A new card resets cardEditing through the presentationKey watcher, but an
// empty queue serves none, so both handlers clear it themselves.
function onCardBuried(cardId: number) {
  cardEditing.value = false;
  buryCard(cardId);
}

// Suspending and marking known both leave the queue the same way.
function onCardSuspended(cardId: number) {
  cardEditing.value = false;
  skipCard(cardId);
}

// Previous card and the session log must never open a card that is gone.
function onCardDeleted(cardId: number) {
  cardEditing.value = false;
  sessionHistory.value = sessionHistory.value.filter((entry) => entry.card.id !== cardId);
  removeDeleted(cardId);
}

const showFindSource = ref(false);
const sourceActionError = ref<string | null>(null);

// Only a manual deck can lose a card; artist and anime decks are groupings.
const removableDeck = computed(() => {
  const result = scopeResult.value;
  if (!result.valid || result.scope.type !== "created" || !deckLabel.value) return null;
  return { id: result.scope.id, name: deckLabel.value };
});

// Only the clip links are taken: the response carries the title track's
// box and streak, which would overwrite a song-graded deck's own.
function onSourceFound(updated: Pick<CardWithDetails, "id" | "animethemesVideoUrl" | "animethemesAudioUrl">) {
  onCardEdited({
    id: updated.id,
    animethemesVideoUrl: updated.animethemesVideoUrl,
    animethemesAudioUrl: updated.animethemesAudioUrl,
  });
  showFindSource.value = false;
}

async function removeCardFromStudyDeck(cardId: number) {
  const deck = removableDeck.value;
  if (!deck) return;
  sourceActionError.value = null;
  try {
    await $fetch("/api/decks/cards", { method: "DELETE", body: { deckId: deck.id, cardId } });
  } catch (err) {
    sourceActionError.value = extractErrorMessage(err, "Failed to remove the card from the deck.");
    return;
  }
  cardEditing.value = false;
  await refreshMemberships();
  skipCard(cardId);
}

const showNewCardLimitPopover = ref(false);
const newCardLimitPopoverRef = ref<HTMLElement | null>(null);

async function onSettingsSaved() {
  await Promise.all([refreshStudySettings(), refreshStudySession()]);
}

function onClickOutsideNewCardLimitPopover(event: MouseEvent) {
  if (newCardLimitPopoverRef.value && !newCardLimitPopoverRef.value.contains(event.target as Node)) {
    showNewCardLimitPopover.value = false;
  }
}

function onKeydownNewCardLimitPopover(event: KeyboardEvent) {
  if (event.key === "Escape") showNewCardLimitPopover.value = false;
}

onMounted(() => {
  window.addEventListener("mousedown", onClickOutsideNewCardLimitPopover);
  window.addEventListener("keydown", onKeydownNewCardLimitPopover);
});
onUnmounted(() => {
  window.removeEventListener("mousedown", onClickOutsideNewCardLimitPopover);
  window.removeEventListener("keydown", onKeydownNewCardLimitPopover);
});

const deckLabel = ref<string | null>(null);

async function fetchDeckLabel() {
  const result = scopeResult.value;
  if (!result.valid || result.scope.type === "all") {
    deckLabel.value = null;
    return;
  }
  try {
    const response = await $fetch<{ deckLabel: string }>("/api/decks/cards", {
      query: { type: result.scope.type, id: result.scope.id },
    });
    deckLabel.value = response.deckLabel;
  } catch {
    deckLabel.value = null;
  }
}

watch(scopeResult, fetchDeckLabel, { immediate: true });

const scopeChipLabel = computed(() => {
  const result = scopeResult.value;
  if (!result.valid) return "";
  return result.scope.type === "all" ? "All my decks" : (deckLabel.value ?? "...");
});

const addingDeck = ref(false);
const addDeckError = ref<string | null>(null);

async function addThisDeck() {
  if (!studyDeck.value) return;
  addingDeck.value = true;
  addDeckError.value = null;
  try {
    await addToMyDecks(studyDeck.value);
    await refreshStudySession();
  } catch (err) {
    addDeckError.value = extractErrorMessage(err, "Failed to add this deck.");
  } finally {
    addingDeck.value = false;
  }
}

const hideVideo = ref(false);
const hideInfo = ref(true);
const hideCover = ref(false);
// Set by StudyMediaPlayer's immediate `update:media-kind` emit as soon as it
// mounts (before paint), so this default is only ever visible for the first
// synchronous render tick.
const currentMediaKind = ref<"video" | "audio">("video");
const ambientMode = ref(false);
// A deck keeps its own Random start and Auto Reveal, changed here or under its
// gear. Study all has no deck to keep them.
const sessionRandomStart = ref(false);
const { setting: browserAutoReveal, save: saveBrowserAutoReveal } = useBrowserAutoReveal();
const savesToDeck = computed(() => studyDeck.value !== null && inMyDecks.value);
const randomStart = computed(() => (savesToDeck.value ? deckPlayback.value.randomStart : sessionRandomStart.value));
const autoReveal = computed(() => (savesToDeck.value ? deckPlayback.value.autoReveal : null) ?? browserAutoReveal.value);
const autoRevealMode = computed(() => autoReveal.value.mode);
const autoRevealSeconds = computed(() => autoReveal.value.seconds);

async function saveDeckPlayback(change: Partial<MyDeckPlayback>) {
  if (!studyDeck.value) return;
  const before = deckPlayback.value;
  deckPlayback.value = { ...before, ...change };
  try {
    await setMyDeckPlayback(studyDeck.value, change);
  } catch (err) {
    deckPlayback.value = before;
    showAudioFirstNote(extractErrorMessage(err, "Couldn't save that for this deck."), "fail");
  }
}

function toggleRandomStart() {
  if (savesToDeck.value) void saveDeckPlayback({ randomStart: !randomStart.value });
  else sessionRandomStart.value = !sessionRandomStart.value;
}

function setAutoReveal(change: Partial<AutoRevealSetting>) {
  const next = { ...autoReveal.value, ...change };
  if (savesToDeck.value) void saveDeckPlayback({ autoReveal: next });
  else saveBrowserAutoReveal(next);
}
// "Visual" covers both Hide Video and Hide Cover - feature 44/45 already
// treats them as the same slot (whichever applies to the current card's
// type), so "Auto Reveal Video" targets whichever one is actually relevant
// rather than being restricted to literally video-capable cards.
const autoRevealTargetsVisual = computed(() => autoRevealMode.value === "both");
const autoRevealTargetsInfo = computed(() => autoRevealMode.value === "info" || autoRevealMode.value === "both");

const AMBIENT_STORAGE_KEY = "gaqSrs:studyAmbientMode";

onMounted(() => {
  try {
    const stored = localStorage.getItem(AMBIENT_STORAGE_KEY);
    ambientMode.value = stored !== null ? stored === "1" : window.innerWidth > 820;
  } catch {
    ambientMode.value = window.innerWidth > 820;
  }
});

const autoRevealedThisCard = ref(false);
const hasStartedPlaybackThisCard = ref(false);

// An audio-first card (feature 124), or a deck set to hide its picture, hides its picture until the answer is
// revealed or the user asks for it. Derived per showing, never written into the
// session hideVideo toggle, so it cannot leak to the next card.
const audioFirstAnswerRevealed = ref(false);
const audioFirstShownByUser = ref(false);
watch(presentationKey, () => {
  audioFirstAnswerRevealed.value = false;
  audioFirstShownByUser.value = false;
});
const barReveal = ref(false);
watch([detailsHidden, presentationKey], ([hidden, key], [wasHidden, previousKey]) => {
  const revealed = isAnswerReveal(hidden, wasHidden);
  if (revealed) audioFirstAnswerRevealed.value = true;
  barReveal.value = revealed && key === previousKey && afterAnswer.value === "bar" && !showDetails.value && !japaneseOpen.value;
});
const awaitingReveal = computed(() => hideInfo.value && !autoRevealedThisCard.value);
// Below 820px (the phone layout) the picture is too small to cover.
const phoneLayout = ref(false);
onMounted(() => {
  const query = window.matchMedia("(max-width: 820px)");
  const update = () => (phoneLayout.value = query.matches);
  update();
  query.addEventListener("change", update);
  onUnmounted(() => query.removeEventListener("change", update));
});
// Party mode's reveal, once the round is graded or Hide Info has been lifted.
const answerCard = computed(() => {
  const revealed = roundResult.value || (hideInfo.value && autoRevealedThisCard.value);
  if (afterAnswer.value !== "card" || !currentCard.value || !revealed || detailsHidden.value || showDetails.value || japaneseOpen.value) return null;
  return { place: phoneLayout.value ? ("bar" as const) : ("picture" as const), answer: answerFromCard(currentCard.value) };
});
const cardPictureStyle = computed(() =>
  currentCard.value
    ? pictureStyleFor(currentCard.value, {
        style: pictureStyle.value,
        learnsTitle: sessionCategories.value.anime,
        asksTitle: requiredAnswers.value.anime,
      })
    : null,
);
const audioFirstHidden = computed(() =>
  audioFirstVeiled({
    audioFirst: cardPictureStyle.value !== null,
    answerRevealed: audioFirstAnswerRevealed.value,
    shownByUser: audioFirstShownByUser.value,
    revealedByTimer: autoRevealedThisCard.value,
  }),
);

// What the session itself hides (Hide Video, Auto Reveal's visual target),
// before any audio-first mark is considered.
const sessionVideoHidden = computed(() =>
  typedAnswers.value
    ? (hideVideo.value || autoRevealTargetsVisual.value) && !quizResult.value
    : (hideVideo.value || autoRevealTargetsVisual.value) && !autoRevealedThisCard.value,
);
// How an audio-first card is hidden on this showing (feature 125). The seed
// changes every showing, so Random can roll a different style on a repeat, and
// the per-session salt (set after mount, so SSR and hydration agree) keeps a
// fresh session from repeating the last one's rolls.
const audioFirstSeedSalt = ref(0);
onMounted(() => {
  audioFirstSeedSalt.value = Math.floor(Math.random() * 1_000_000);
});
const audioFirstObscureMode = computed(() => {
  const cardNow = currentCard.value;
  if (!cardNow || !cardPictureStyle.value) return null;
  return audioFirstObscure({
    hidden: audioFirstHidden.value,
    forcedBlind: sessionVideoHidden.value,
    treatment: resolveAudioFirstStyle(cardPictureStyle.value, audioFirstSeedSalt.value + presentationKey.value * 100_003 + cardNow.id),
  });
});

const pictureVeiled = computed(
  () => sessionVideoHidden.value || (audioFirstHidden.value && !audioFirstObscureMode.value),
);
const coverVeiled = computed(
  () =>
    (typedAnswers.value && !quizResult.value) ||
    (audioFirstHidden.value && pictureStyle.value !== null) ||
    ((hideCover.value || autoRevealTargetsVisual.value) && !autoRevealedThisCard.value && !quizResult.value),
);
// Party mode's bars play wherever the picture is hidden, instead of a blank screen.
const musicShown = computed(() =>
  currentMediaKind.value === "video" ? pictureVeiled.value : coverVeiled.value || !currentCard.value?.animeCoverImageUrl,
);

// V and the Video toggle show an audio-first card's picture without touching
// the session setting, unless that setting is hiding it too.
function toggleHideVideo() {
  if (audioFirstHidden.value) {
    audioFirstShownByUser.value = true;
    if (!hideVideo.value) return;
  }
  hideVideo.value = !hideVideo.value;
}
// One key marks the card Audio first with the Random style, or clears that
// mark, without the editor (feature 126). The 125 logic then hides the picture
// at once if the answer is not out yet.
const audioFirstNote = ref<{ text: string; tone: "neutral" | "fail"; id: number } | null>(null);
const AUDIO_FIRST_NOTE_MS = 1200;
let audioFirstNoteTimeout: ReturnType<typeof setTimeout> | null = null;
let markingAudioFirst = false;

function showAudioFirstNote(text: string, tone: "neutral" | "fail") {
  if (audioFirstNoteTimeout) clearTimeout(audioFirstNoteTimeout);
  audioFirstNote.value = { text, tone, id: (audioFirstNote.value?.id ?? 0) + 1 };
  audioFirstNoteTimeout = setTimeout(() => {
    audioFirstNote.value = null;
  }, tone === "fail" ? AUDIO_FIRST_NOTE_MS * 2 : AUDIO_FIRST_NOTE_MS);
}
onUnmounted(() => {
  if (audioFirstNoteTimeout) clearTimeout(audioFirstNoteTimeout);
});

async function markRandomAudioFirst() {
  const cardNow = currentCard.value;
  if (!cardNow || markingAudioFirst || loading.value || viewedHistoryEntry.value || showSessionLog.value || showThemes.value || showFilters.value || showFindSource.value) return;
  const { body, note } = nextRandomAudioFirst(cardNow);
  markingAudioFirst = true;
  try {
    await $fetch("/api/cards/audio-first", { method: "POST", body: { ids: [cardNow.id], ...body } });
    onCardEdited({ id: cardNow.id, audioFirst: body.audioFirst, ...(body.audioFirst ? { audioFirstStyle: body.style } : {}) });
    let unused = "";
    if (body.audioFirst && pictureStyle.value) unused = " (this deck uses its own picture setting)";
    else if (body.audioFirst && !requiredAnswers.value.anime) unused = " (used when the anime is asked)";
    showAudioFirstNote(note + unused, "neutral");
  } catch (err) {
    showAudioFirstNote(extractErrorMessage(err, "Couldn't update Audio first."), "fail");
  } finally {
    markingAudioFirst = false;
  }
}

// A typed round the card cannot grade (no AniList id) has no working Submit,
// so no countdown runs toward it.
const autoRevealAnswerable = computed(() =>
  !typedAnswers.value || mainAnswer.value !== "anime"
  || evaluateAnimeAnswer(currentCard.value?.animeAniListId, currentCard.value?.animeAniListId) !== "unavailable",
);
const autoRevealCountdownActive = computed(() => canAutoReveal(
  autoRevealMode.value,
  hasStartedPlaybackThisCard.value,
  autoRevealedThisCard.value || quizResult.value !== null,
  autoRevealAnswerable.value,
));
// Mirrors the media player's actual play/pause state (see onPlaybackStarted/
// onPlaybackPaused below) - distinct from hasStartedPlaybackThisCard, which
// is a one-way "has this card ever played" latch that a later pause doesn't
// clear.
const isPlaybackActive = ref(false);
let autoRevealTimeout: ReturnType<typeof setTimeout> | null = null;
let autoRevealArmedAt = 0;
let autoRevealArmedDurationMs = 0;
// Set when a running countdown is paused (see onPlaybackPaused); consumed by
// the next resume so it continues from where it left off instead of
// restarting the full duration. Null means "not paused mid-countdown."
let autoRevealRemainingMs: number | null = null;
// The countdown pill renders this rather than keeping its own clock, so it
// freezes on pause exactly when the reveal timeout does.
const autoRevealDisplaySeconds = ref(AUTO_REVEAL_SECONDS_DEFAULT);
let autoRevealDisplayTick: ReturnType<typeof setInterval> | null = null;
// Well under a second so a resume never shows a stale number for long.
const AUTO_REVEAL_DISPLAY_TICK_MS = 250;

function stopAutoRevealTimeout() {
  if (autoRevealTimeout !== null) {
    clearTimeout(autoRevealTimeout);
    autoRevealTimeout = null;
  }
  if (autoRevealDisplayTick !== null) {
    clearInterval(autoRevealDisplayTick);
    autoRevealDisplayTick = null;
  }
}

function startAutoRevealTimeout(durationMs: number) {
  stopAutoRevealTimeout();
  autoRevealArmedAt = Date.now();
  autoRevealArmedDurationMs = durationMs;
  autoRevealTimeout = setTimeout(() => {
    autoRevealedThisCard.value = true;
    stopAutoRevealTimeout();
    autoRevealRemainingMs = null;
    const action = autoRevealExpiryAction({
      typedAnswers: typedAnswers.value,
      blocked: answerControlsDisabled.value,
      resultShown: quizResult.value !== null,
    });
    if (action === "submit") submitRoundNow();
    else if (action === "hold") autoSubmitPending = true;
  }, durationMs);
  autoRevealDisplayTick = setInterval(syncAutoRevealDisplay, AUTO_REVEAL_DISPLAY_TICK_MS);
  syncAutoRevealDisplay();
}

// Covers the three states onPlaybackPaused/maybeStartOrResumeAutoReveal
// track: actively counting down, paused mid-countdown
// (autoRevealRemainingMs), or not started yet.
function syncAutoRevealDisplay() {
  if (autoRevealTimeout !== null) {
    autoRevealDisplaySeconds.value = remainingRevealSeconds(autoRevealArmedDurationMs, Date.now() - autoRevealArmedAt);
  } else if (autoRevealRemainingMs !== null) {
    autoRevealDisplaySeconds.value = remainingRevealSeconds(autoRevealRemainingMs);
  } else {
    autoRevealDisplaySeconds.value = autoRevealSeconds.value;
  }
}

// Arms (or resumes, with whatever time was left at the last pause) the
// countdown. Called both from the reactive reset below and from every
// playback resume. No-ops harmlessly when Auto Reveal is off, nothing has
// played yet, or this card already revealed.
function maybeStartOrResumeAutoReveal() {
  if (!autoRevealCountdownActive.value) return;
  if (typedAnswers.value && answerControlsDisabled.value) return;
  startAutoRevealTimeout(autoRevealRemainingMs ?? autoRevealSeconds.value * 1000);
}

function onPlaybackStarted() {
  hasStartedPlaybackThisCard.value = true;
  isPlaybackActive.value = true;
  maybeStartOrResumeAutoReveal();
}

// Pausing playback pauses the countdown too, rather than letting it keep
// ticking toward a reveal while nothing is actually playing to guess from.
// Records the remaining time so the next resume (onPlaybackStarted, which
// fires on every resume via the "playing" event, not just a card's first
// start) can pick up where this left off.
function onPlaybackPaused() {
  isPlaybackActive.value = false;
  suspendAutoReveal();
}

function suspendAutoReveal() {
  if (autoRevealTimeout === null) return;
  const elapsed = Date.now() - autoRevealArmedAt;
  autoRevealRemainingMs = Math.max(0, autoRevealArmedDurationMs - elapsed);
  stopAutoRevealTimeout();
  syncAutoRevealDisplay();
}

// Set when a typed countdown ran out while answering was blocked; the round is
// submitted as soon as it unblocks.
let autoSubmitPending = false;

const typedAnswerRef = ref<{ submitCurrent: () => void; submitTyped: () => void } | null>(null);

function submitRoundNow() {
  if (mainAnswer.value === "anime") typedAnswerRef.value?.submitCurrent();
  else submitMainAnswer();
}

// Enter in an extra answer box sends the round as Enter in the anime box would:
// a typed title that exactly matches a suggestion counts as picking it.
function submitRoundFromField() {
  if (!typedAnswers.value || quizResult.value !== null || answerControlsDisabled.value) return;
  if (mainAnswer.value === "anime") typedAnswerRef.value?.submitTyped();
  else submitMainAnswer();
}

// Opening the card editor, a history Preview, the session log, or the filters
// clears the typed anime box, so a typed countdown pauses while one is open
// rather than running out and submitting a blank the moment it closes.
watch(answerControlsDisabled, (disabled) => {
  if (!typedAnswers.value) return;
  if (disabled) {
    suspendAutoReveal();
    return;
  }
  if (autoSubmitPending) {
    autoSubmitPending = false;
    if (quizResult.value === null) submitRoundNow();
    return;
  }
  if (isPlaybackActive.value) maybeStartOrResumeAutoReveal();
});

// Any submit, manual or automatic, ends this card's countdown.
watch(quizResult, (result) => {
  if (result === null) return;
  autoSubmitPending = false;
  stopAutoRevealTimeout();
  autoRevealRemainingMs = null;
  autoRevealedThisCard.value = true;
});

// Forces the newly-targeted Hide toggle(s) on, and reverts whichever
// toggle(s) the *previous* mode had targeted but the new one doesn't -
// covers both "turn Auto Reveal off" and "switch mode" (e.g. Video ->
// Info) in one rule. A toggle untouched by both the old and new mode is
// left completely alone - the user's own manual state for it persists.
const AUTO_REVEAL_MODE_TARGETS: Record<AutoRevealMode, { visual: boolean; info: boolean }> = {
  off: { visual: false, info: false },
  video: { visual: true, info: false },
  info: { visual: false, info: true },
  both: { visual: true, info: true },
};

watch(
  autoRevealMode,
  (mode, previousMode) => {
    const targets = AUTO_REVEAL_MODE_TARGETS[mode];
    const previousTargets = previousMode ? AUTO_REVEAL_MODE_TARGETS[previousMode] : { visual: false, info: false };
    if (targets.visual) {
      hideVideo.value = true;
      hideCover.value = true;
    } else if (previousTargets.visual) {
      hideVideo.value = false;
      hideCover.value = false;
    }
    // Details start hidden with or without a timer, so turning it off leaves them.
    if (targets.info) hideInfo.value = true;
  },
  { immediate: true },
);

// A manual reveal (button or hotkey) of a still-targeted, still-hidden
// toggle means the answer is already showing - finalize the reveal for
// this card immediately instead of leaving the timer/countdown ticking
// toward a state that's already true. Checking isTargeted at the moment of
// the transition (rather than unconditionally) is what keeps this from
// misfiring when the mode-change watcher above sets a *no-longer-targeted*
// toggle to false (e.g. Video -> Info): by the time that assignment lands,
// the target computeds already reflect the new mode, so isTargeted is
// already false there and this no-ops correctly.
function onHideToggleChanged(isTargeted: boolean, isNowHidden: boolean) {
  if (typedAnswers.value || isNowHidden || !isTargeted || autoRevealedThisCard.value) return;
  autoRevealedThisCard.value = true;
  stopAutoRevealTimeout();
  autoRevealRemainingMs = null;
}

watch(hideVideo, (isHidden) => onHideToggleChanged(autoRevealTargetsVisual.value, isHidden));
watch(hideCover, (isHidden) => onHideToggleChanged(autoRevealTargetsVisual.value, isHidden));
watch(hideInfo, (isHidden) => onHideToggleChanged(autoRevealTargetsInfo.value, isHidden));

watch(
  [presentationKey, autoRevealMode, autoRevealSeconds],
  (newValues, oldValues) => {
    const newKey = newValues[0];
    const oldKey = oldValues?.[0];
    // A new card hasn't been played yet, regardless of what
    // hasStartedPlaybackThisCard's own stale value (from the previous card)
    // still says at this point in the callback. oldValues is undefined on
    // the immediate first run, which also counts as "new" (nothing played
    // for the very first card yet either).
    const isNewCard = oldKey === undefined || newKey !== oldKey;

    // A mode/seconds change after this card already revealed (naturally, or
    // via an early manual reveal - see the hide-toggle watchers above) takes
    // effect starting the next card only; it must never re-hide or restart a
    // countdown on an already-answered card.
    if (!isNewCard && autoRevealedThisCard.value) return;

    if (isNewCard) {
      hasStartedPlaybackThisCard.value = false;
      isPlaybackActive.value = false;
      // Re-forces whichever toggle(s) the active mode targets, overriding
      // any manual Hide Video/Hide Info/Hide Cover change made mid-card on
      // the previous card. Only ever forces on, never off - reverting an
      // untargeted toggle is the mode-change watcher's job above, not this.
      if (!typedAnswers.value && autoRevealTargetsVisual.value) {
        hideVideo.value = true;
        hideCover.value = true;
      }
      if (!typedAnswers.value && autoRevealTargetsInfo.value) {
        hideInfo.value = true;
      }
    }

    stopAutoRevealTimeout();
    autoRevealRemainingMs = null;
    autoRevealedThisCard.value = false;
    autoSubmitPending = false;
    syncAutoRevealDisplay();

    // Turning Auto Reveal on, switching mode, or changing the seconds value
    // while a card is actively playing starts counting immediately with the
    // fresh duration above; otherwise this waits for the next real resume.
    if (!isNewCard && isPlaybackActive.value) {
      maybeStartOrResumeAutoReveal();
    }
  },
  { immediate: true },
);

watch(typedAnswers, () => {
  stopAutoRevealTimeout();
  autoRevealRemainingMs = null;
  autoRevealedThisCard.value = false;
  autoSubmitPending = false;
  syncAutoRevealDisplay();
  if (isPlaybackActive.value) maybeStartOrResumeAutoReveal();
});

onUnmounted(stopAutoRevealTimeout);

const { setAmbientGlass } = useAmbientGlass();
watch(ambientMode, (value) => {
  setAmbientGlass(value);
  try {
    localStorage.setItem(AMBIENT_STORAGE_KEY, value ? "1" : "0");
  } catch {
    // localStorage unavailable (private browsing, locked-down environment) -
    // the toggle still works for this session, it just won't persist.
  }
});
onUnmounted(() => setAmbientGlass(false));

const { isTypingTarget } = useHotkeyGuard();

function toggleEditFromKey() {
  if (loading.value || submissionBusy.value || viewedHistoryEntry.value || showSessionLog.value || showThemes.value || !currentCard.value) return;
  showDetails.value = true;
  cardEditPanelRef.value?.toggle();
}

// Playback's key is handled independently by StudyMediaPlayer.
const PAGE_ACTIONS: Partial<Record<HotkeyActionId, () => void>> = {
  hideInfo: () => { hideInfo.value = !hideInfo.value; },
  hideVideo: toggleHideVideo,
  hideCover: () => { hideCover.value = !hideCover.value; },
  ambient: () => { ambientMode.value = !ambientMode.value; },
  previousCard: openPreviousCard,
  sessionLog: () => { showSessionLog.value = !showSessionLog.value; },
  flipCard: () => { showDetails.value = !showDetails.value; },
  flipJapanese: toggleJapanese,
  themeHistory: () => openThemes(),
  editCard: toggleEditFromKey,
  audioFirstRandom: () => { void markRandomAudioFirst(); },
};

// Caught on the way down, since the answer boxes keep their keys to themselves.
function onGiveUpKeydown(event: KeyboardEvent) {
  if (!isGiveUpKey(event)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  giveUpRound();
}
onMounted(() => window.addEventListener("keydown", onGiveUpKeydown, true));
onUnmounted(() => window.removeEventListener("keydown", onGiveUpKeydown, true));

function onKeydown(event: KeyboardEvent) {
  if (isTypingTarget(event) || showFilters.value || showFindSource.value) return;
  if (roundResult.value && !showThemes.value && event.key === "Enter" && !shouldIgnoreAnswerKey(false, event.isComposing, false, event.repeat)) {
    event.preventDefault();
    void continueTypedAnswer();
    return;
  }
  const action = hotkeys.actionFor("study", event);
  if (!action) return;
  if (showThemes.value) {
    if (action === "themeHistory" && !event.repeat) closeThemes();
    return;
  }
  if (action === "undo") {
    if (event.repeat) return;
    hotkeys.claimSpace(event);
    void undoLastReview();
    return;
  }
  // Once a round has a result, only flip card, flip Japanese, openings and
  // endings, edit card and undo stay live, so the result stays put.
  if (roundResult.value) {
    if (action === "flipCard" && !event.repeat) {
      hotkeys.claimSpace(event);
      showDetails.value = !showDetails.value;
    }
    if (action === "flipJapanese" && !event.repeat) toggleJapanese();
    if (action === "themeHistory" && !event.repeat) openThemes();
    if (action === "editCard" && !event.repeat) toggleEditFromKey();
    if (action === "audioFirstRandom" && !event.repeat) void markRandomAudioFirst();
    return;
  }
  if (typedAnswers.value && (action === "hideInfo" || action === "hideCover")) return;
  if (action === "audioFirstRandom" && event.repeat) return;
  const run = PAGE_ACTIONS[action];
  if (!run) return;
  hotkeys.claimSpace(event);
  run();
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <main class="study" :class="{ ambient: ambientMode }">
    <h1 class="sr-only">Study</h1>

    <div v-if="!scopeResult.valid" class="state state-error">
      This study link isn't valid. Go back to <NuxtLink to="/study">My decks</NuxtLink> and pick a deck.
    </div>
    <div v-else-if="loading && !currentCard" class="state">
      <ActivityStatus label="Loading your study queue" />
    </div>
    <!-- Not once the session is complete: a failed undo there must keep the
         caught-up screen, and its Undo button, rather than replace them. -->
    <div v-else-if="error && !currentCard && !sessionComplete" class="state state-error">{{ error }}</div>
    <div v-else-if="!inMyDecks" class="state">
      <MascotKai pose="point" class="state-mascot" />
      <strong class="completion-title">{{ deckLabel ?? "This deck" }}</strong>
      <p>This deck isn't in My decks yet. Add it to start studying its cards.</p>
      <button type="button" class="study-new-btn" :disabled="addingDeck" @click="addThisDeck">Add to My decks</button>
      <p v-if="addDeckError" role="alert">{{ addDeckError }}</p>
      <p class="offline-hidden-line"><NuxtLink to="/study">Back to My decks</NuxtLink></p>
    </div>
    <div v-else-if="sessionComplete" class="state">
      <MascotKai :pose="dayStatus?.done ? 'cheer' : 'sleepy'" class="state-mascot" />
      <strong class="completion-title">{{ dayStatus ? `${dayStatus.title}${dayStatus.done ? "!" : ""}` : "All caught up!" }}</strong>
      <span v-if="dayStatus">{{ dayStatus.detail }}</span>
      <span v-else-if="activeFilterCount">Nothing due matches your study filters.</span>
      <span v-else>Nothing due right now.</span>
      <p v-if="newCardsToday?.limit === 0" class="offline-hidden-line">
        <template v-if="studyDeck">
          This deck adds no new cards. Set how many a day:
          <DeckNewCardsControl :deck="studyDeck" :deck-name="deckLabel ?? 'this deck'" :per-day="0" @saved="refreshStudySession()" />
        </template>
        <template v-else>
          None of your decks add new cards to Study all. Set how many a day in <NuxtLink to="/study">My decks</NuxtLink>.
        </template>
      </p>
      <StudyThemeChips v-model="studyFilters" />
      <div v-if="activeFilterCount" class="filters-note">
        <span>{{ activeFilterCount }} {{ activeFilterCount === 1 ? "filter is" : "filters are" }} on, so other due cards may be waiting.</span>
        <div class="filters-note-actions">
          <button type="button" class="filters-note-btn" @click="showFilters = true">Edit filters</button>
          <button type="button" class="filters-note-btn" @click="clearStudyFilters">Clear filters</button>
        </div>
      </div>
      <div v-if="quizScore.answered > 0" class="quiz-summary" aria-label="Typed answer session summary">
        <p class="summary-kicker">Quiz complete</p>
        <div class="summary-score">{{ quizScore.score.toLocaleString() }} <small>points</small></div>
        <div class="summary-stats">
          <span><strong>{{ quizScore.correct }}/{{ quizScore.answered }}</strong> correct</span>
          <span><strong>{{ quizAccuracy(quizScore) }}%</strong> accuracy</span>
          <span><strong>{{ quizScore.bestCombo }}x</strong> best combo</span>
        </div>
      </div>
      <p v-if="offlineHidden > 0" class="offline-hidden-line"><OfflineHiddenNote :count="offlineHidden" />. Turn off Playable offline only in Settings to bring them back.</p>
      <button type="button" class="study-new-btn" @click="infinite = true">
        Keep going (infinite mode)
        <span class="tooltip">Keep practicing this deck past what is due. Practice answers never change your schedule or stats.</span>
      </button>
      <button
        v-if="withheldNewCount > 0"
        type="button"
        class="study-new-btn"
        @click="studyNewCards"
      >
        Study new cards ({{ withheldNewCount }})
        <span class="tooltip">Go past the daily number for the rest of this session</span>
      </button>
      <div v-if="sessionHistory.length > 0" class="history-actions">
        <button
          type="button"
          class="session-log-btn"
          :disabled="Boolean(quizResult)"
          @click="showSessionLog = true"
        >
          <span aria-hidden="true">📋</span> Session log
          <span class="tooltip">See every card from this session<template v-if="hotkeyHint('sessionLog')"> &middot; Hotkey: {{ hotkeyHint("sessionLog") }}</template></span>
        </button>
        <button type="button" class="undo-btn" :disabled="!canUndo" @click="undoLastReview">
          &#8634; Undo review
          <span class="tooltip">Take back your last answer and grade it again<template v-if="hotkeyHint('undo')"> &middot; Hotkey: {{ hotkeyHint("undo") }}</template></span>
        </button>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <p class="offline-hidden-line"><NuxtLink to="/study">Back to My decks</NuxtLink></p>
    </div>
    <template v-else-if="currentCard">
      <header class="study-header on-picture">
        <div class="header-left">
          <NuxtLink to="/study" class="my-decks-link">&larr; My decks</NuxtLink>
          <!-- A new tab, like the artist and anime links, so the session stays put. -->
          <NuxtLink
            v-if="studyDeck"
            :to="{ path: '/decks', query: { type: studyDeck.type, id: studyDeck.id } }"
            target="_blank"
            rel="noopener"
            class="scope-name scope-link"
            :title="`Open the ${scopeChipLabel} deck page in a new tab`"
          >{{ scopeChipLabel }}</NuxtLink>
          <strong v-else class="scope-name" :title="scopeChipLabel">{{ scopeChipLabel }}</strong>
          <StudyOwnScheduleTag v-if="schedule" />
          <StudyDeckSettings v-if="studyDeck && inMyDecks" :deck-name="scopeChipLabel" class="header-settings">
            <StudyDeckSchedule :deck="{ ...studyDeck, label: scopeChipLabel, ownSchedule: schedule !== null, hasOwnProgress, partsInUse }" @changed="refreshStudySession()" />
            <StudyDeckPicture :deck="studyDeck" :deck-name="scopeChipLabel" :model-value="pictureStyle" @changed="pictureStyle = $event" />
            <StudyDeckPlayback :deck="studyDeck" :deck-name="scopeChipLabel" :random-start="randomStart" :auto-reveal="autoReveal" @changed="deckPlayback = { ...deckPlayback, ...$event }" />
            <DeckNewCardsControl v-if="newCardsToday" :deck="studyDeck" :deck-name="scopeChipLabel" :per-day="newCardsToday.limit" @saved="refreshStudySession()" />
          </StudyDeckSettings>
          <span class="counts">
            <template v-if="practice">Infinite practice</template>
            <StudyDueCounts v-else-if="typedAnswers" :counts="dueCounts" :current="askedKinds" />
            <template v-if="offlineHidden > 0"> &middot; <OfflineHiddenNote :count="offlineHidden" /></template>
          </span>
          <div v-if="newCardsToday" ref="newCardLimitPopoverRef" class="new-card-chip-wrap">
            <span class="sep" aria-hidden="true">&middot;</span>
            <button
              type="button"
              class="new-card-chip"
              :class="{ 'new-card-chip-reached': newCardsToday.limit > 0 && newCardsToday.introduced >= newCardsToday.limit }"
              @click="showNewCardLimitPopover = !showNewCardLimitPopover"
            >
              new {{ newCardsToday.introduced }}/{{ newCardsToday.limit }}
            </button>
            <div v-if="showNewCardLimitPopover" class="new-card-limit-popover">
              <div v-if="studyDeck" class="new-card-limit-deck">
                <strong>{{ deckLabel ?? "This deck" }}</strong>
                <DeckNewCardsControl :deck="studyDeck" :deck-name="deckLabel ?? 'this deck'" :per-day="newCardsToday.limit" @saved="refreshStudySession()" />
              </div>
              <SettingsDeckNewCards v-else @saved="refreshStudySession()" />
            </div>
          </div>
          <StudyQuizScore
            v-if="typedAnswers"
            ref="scoreChipRef"
            :score="quizScore.score"
            :combo="quizScore.combo"
            :correct="quizScore.correct"
            :answered="quizScore.answered"
          />
        </div>
        <div class="header-right">
          <StudyTypedAnswerControls
            :typed-answers="typedAnswers"
            :locked="Boolean(quizResult) || submissionBusy"
            :categories="typedAnswerCategories"
            :required-categories="sessionCategories"
            :lock="categoryLockState"
            :retype-missed="retypeMissed"
            :enter-picks-top="enterPicksTop"
            @toggle="typedAnswers = !typedAnswers"
            @update:categories="typedAnswerCategories = $event"
            @update:retype-missed="retypeMissed = $event"
            @update:enter-picks-top="enterPicksTop = $event"
          />
          <StudyDisplayMenu label="Display">
            <StudyDisplayToggles
              :hide-video="hideVideo || audioFirstHidden"
              :hide-info="hideInfo"
              :hide-cover="hideCover"
              :media-kind="currentMediaKind"
              :random-start="randomStart"
              :ambient-mode="ambientMode"
              :audio-only="effectiveAudioOnly"
              :autoplay="autoplayNext"
              :typed-answers="typedAnswers"
              :auto-reveal-mode="autoRevealMode"
              :auto-reveal-seconds="autoRevealSeconds"
              @toggle-hide-video="toggleHideVideo"
              @toggle-hide-info="!typedAnswers && (hideInfo = !hideInfo)"
              @toggle-hide-cover="!typedAnswers && (hideCover = !hideCover)"
              @toggle-random-start="toggleRandomStart"
              @toggle-ambient-mode="ambientMode = !ambientMode"
              @toggle-audio-only="sessionAudioOnlyOverride = !effectiveAudioOnly"
              @toggle-autoplay="toggleAutoplay"
              @update:auto-reveal-mode="setAutoReveal({ mode: $event })"
              @update:auto-reveal-seconds="setAutoReveal({ seconds: clampRevealSeconds($event) })"
            />
            <StudyThemeChips v-model="studyFilters" :disabled="Boolean(quizResult) || submissionBusy" />
            <button
              type="button"
              class="infinite-btn"
              :class="{ on: infinite }"
              :aria-pressed="infinite"
              :disabled="Boolean(quizResult) || submissionBusy"
              @click="infinite = !infinite"
            >
              &infin; Infinite practice
            </button>
          </StudyDisplayMenu>
          <button
            type="button"
            class="icon-btn"
            :class="{ active: activeFilterCount > 0 }"
            aria-label="Filters"
            :disabled="Boolean(quizResult) || submissionBusy"
            @click="showFilters = true"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" /></svg>
            <span v-if="activeFilterCount" class="icon-badge">{{ activeFilterCount }}</span>
            <span class="tooltip">Filters</span>
          </button>
          <button
            v-if="sessionHistory.length > 0"
            type="button"
            class="icon-btn"
            aria-label="Undo review"
            :disabled="!canUndo"
            @click="undoLastReview"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
            <span class="tooltip">Undo &middot; U</span>
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Session log"
            :disabled="Boolean(quizResult)"
            @click="!quizResult && (showSessionLog = !showSessionLog)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>
            <span class="tooltip">Session log &middot; L</span>
          </button>
          <button
            type="button"
            class="icon-btn"
            :class="{ active: showDetails }"
            aria-label="Details"
            :aria-pressed="showDetails"
            @click="showDetails = !showDetails"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M15 4v16" /></svg>
            <span class="tooltip">Details &middot; D</span>
          </button>
          <button
            type="button"
            class="icon-btn"
            :class="{ active: showThemes }"
            aria-label="Openings and endings"
            aria-haspopup="dialog"
            @click="openThemes()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>
            <span class="tooltip">Openings and endings<template v-if="hotkeyHint('themeHistory')"> &middot; {{ hotkeyHint("themeHistory") }}</template></span>
          </button>
          <button
            v-if="japaneseBreakdown"
            type="button"
            class="icon-btn"
            :class="{ active: japaneseOpen }"
            aria-label="Japanese breakdown"
            :aria-pressed="japaneseOpen"
            @click="toggleJapanese"
          >
            <span class="jp-glyph" lang="ja" aria-hidden="true">漢</span>
            <span class="tooltip">Japanese breakdown<template v-if="hotkeyHint('flipJapanese')"> &middot; {{ hotkeyHint("flipJapanese") }}</template></span>
          </button>
        </div>
      </header>
      <div class="stage" :class="{ flipped: showDetails || japaneseOpen }" :style="stageStyle">
        <div ref="playerPaneRef" class="player-pane on-picture" :class="{ 'combo-shake': comboShake }">
          <StudyMediaPlayer
            ref="mediaPlayerRef"
            hotkey-scope="study"
            :key="presentationKey"
            :card="currentCard"
            :playback-held="previewing"
            :hide-video="pictureVeiled"
            :music-player="musicShown"
            :obscure="audioFirstObscureMode"
            :random-start="randomStart"
            :ambient="ambientMode"
            hide-theme-badge
            tint-chrome
            :last-played="{ songTitle: currentCard.songTitle, animeTitle: currentCard.animeTitleEnglish }"
            :has-default-download-folder="hasDefaultDownloadFolder"
            :audio-only="playerAudioOnly"
            :auto-download="autoDownload"
            :autoplay="autoplayNext"
            :clip-source="clipSource"
            :hide-cover="coverVeiled"
            :guessing="typedAnswers && !quizResult"
            :hide-listening-label="gradeFlash !== null || Boolean(typedAnswers && quizResult)"
            @playback-started="onPlaybackStarted"
            @playback-paused="onPlaybackPaused"
            @local-path-updated="onLocalPathUpdated"
            @local-path-cleared="onLocalPathCleared"
            can-switch-source
            @always-audio="onCardEdited({ id: currentCard.id, playsAsAudio: true })"
            @source-switched="onSourceFound({ id: currentCard.id, animethemesVideoUrl: $event.videoUrl, animethemesAudioUrl: $event.audioUrl })"
            @update:media-kind="currentMediaKind = $event"
          >
            <template #error-actions>
              <StudyCardTroubleActions
                :deck-name="removableDeck?.name ?? null"
                @find-source="showFindSource = true"
                @bury="onCardBuried(currentCard.id)"
                @remove-from-deck="removeCardFromStudyDeck(currentCard.id)"
              />
            </template>
            <template #overlay>
              <StudyAnswerCard
                v-if="answerCard?.place === 'picture'"
                :answer="answerCard.answer"
                :look="studySettings?.answerCardTheme ?? 'match'"
              />
              <div v-if="error || sourceActionError" class="stage-alerts" role="alert">
                <p v-if="error">{{ error }}</p>
                <p v-if="sourceActionError">{{ sourceActionError }}</p>
              </div>
            </template>
          </StudyMediaPlayer>
          <StudyGradeMoment v-if="gradeFlash" :result="gradeFlash" />
          <StudyFlashNote v-if="audioFirstNote" :key="audioFirstNote.id" :text="audioFirstNote.text" :tone="audioFirstNote.tone" />
          <StudyDetailsCard
            :open="showDetails"
            :cover-image-url="detailsHidden ? null : currentCard.animeCoverImageUrl"
            :hidden="detailsHidden"
          >
            <div class="info-panel-wrap">
              <StudyInfoPanel
                :blurred="(typedAnswers && !quizResult) || (hideInfo && !autoRevealedThisCard && !quizResult)"
                :inert="(typedAnswers && !quizResult) || (hideInfo && !autoRevealedThisCard && !quizResult)"
                :presentation-key="presentationKey"
                :ambient="ambientMode"
                :immersive="false"
                :song-title="currentCard.songTitle"
                :song-title-native="currentCard.songTitleNative"
                :artist-name="currentCard.artistName"
                :artist-href="artistDeckPath(currentCard.artistId)"
                artist-new-tab
                :anime-title-english="currentCard.animeTitleEnglish"
                :anime-title-romaji="currentCard.animeTitleRomaji"
                :anime-title-native="currentCard.animeTitleNative"
                :anime-year="currentCard.animeYear"
                :anime-studios="currentCard.animeStudios"
                :anime-tags="currentCard.animeTags"
                :anime-href="animeCardsSearchPath(currentCard.animeTitleRomaji)"
                anime-new-tab
                :theme-slot="currentCard.themeSlot"
                :notes="currentCard.notes"
                :status="currentCard.status"
                :source-links="currentSourceLinks"
                :learning="learningParts"
                :streak-required="studySettings?.boxOneStreakRequired"
                @streak-required-saved="onSettingsSaved"
              />
              <button
                v-if="!typedAnswers && hideInfo && !autoRevealedThisCard"
                type="button"
                class="info-reveal-target"
                aria-label="Reveal card information"
                :disabled="cardEditing || submissionBusy || awaitingNextCard || loading || viewedHistoryEntry !== null || showSessionLog || showThemes || showFilters || showFindSource"
                @click="revealCurrentCard"
                @keydown.enter.stop
                @keydown.space.stop
              />
            </div>
            <StudyThemeHistory
              compact
              :ani-list-id="currentCard.animeAniListId"
              :anime-title="currentCard.animeTitleRomaji"
              :song-title="currentCard.songTitle"
              :artist-name="currentCard.artistName"
              :theme-slot="currentCard.themeSlot"
              :hidden="detailsHidden"
              @expand="openThemes"
            />
            <StudyCardEditPanel
              ref="cardEditPanelRef"
              :key="presentationKey"
              :card="currentCard"
              :manual-decks="manualDecks"
              :memberships="membershipsData?.memberships ?? {}"
              :toggling-membership="togglingMembership"
              :deck-toggle-error="deckToggleError"
              :has-default-download-folder="hasDefaultDownloadFolder"
              :deck-name="removableDeck?.name ?? null"
              @find-source="showFindSource = true"
              @remove-from-deck="removeCardFromStudyDeck(currentCard!.id)"
              @updated="onCardEdited"
              @buried="onCardBuried"
              @suspended="onCardSuspended"
              @known="onCardSuspended"
              @deleted="onCardDeleted"
              @editing-change="cardEditing = $event"
              @toggle-membership="(deckId, checked) => toggleDeckMembership(currentCard!.id, deckId, checked)"
              @deck-created="onDeckCreated"
            />
            <template #footer>
              <p class="hotkey-legend">
                <template v-if="typedAnswers">
                  <template v-if="quizResult">
                    <span><kbd>Enter</kbd> continue</span>
                    <span v-if="hotkeyHint('undo')"><kbd>{{ hotkeyHint("undo") }}</kbd> undo</span>
                    <span v-if="hotkeyHint('playPause')"><kbd>{{ hotkeyHint("playPause") }}</kbd> play/pause</span>
                    <span v-if="hotkeyHint('audioFirstRandom')"><kbd>{{ hotkeyHint("audioFirstRandom") }}</kbd> audio first (random)</span>
                  </template>
                  <template v-else>
                    <span><kbd>&uarr;&darr;</kbd> choose</span>
                    <span><kbd>Enter</kbd> select / submit</span>
                    <span><kbd>Esc</kbd> close suggestions</span>
                  </template>
                </template>
                <template v-else>
                  <span v-if="hotkeyHint('playPause')"><kbd>{{ hotkeyHint("playPause") }}</kbd> play/pause</span>
                  <span v-if="hotkeyHint('hideInfo')"><kbd>{{ hotkeyHint("hideInfo") }}</kbd> hide info</span>
                  <span v-if="hotkeyHint('undo')"><kbd>{{ hotkeyHint("undo") }}</kbd> undo</span>
                  <span v-if="hotkeyHint('sessionLog')"><kbd>{{ hotkeyHint("sessionLog") }}</kbd> session log</span>
                  <span v-if="hotkeyHint('editCard')"><kbd>{{ hotkeyHint("editCard") }}</kbd> edit card</span>
                  <span v-if="hotkeyHint('audioFirstRandom')"><kbd>{{ hotkeyHint("audioFirstRandom") }}</kbd> audio first (random)</span>
                  <span v-if="hotkeyHint('flipCard')"><kbd>{{ hotkeyHint("flipCard") }}</kbd> flip card</span>
                  <span v-if="japaneseBreakdown && hotkeyHint('flipJapanese')"><kbd>{{ hotkeyHint("flipJapanese") }}</kbd> Japanese breakdown</span>
                  <span v-if="hotkeyHint('themeHistory')"><kbd>{{ hotkeyHint("themeHistory") }}</kbd> openings and endings</span>
                </template>
              </p>
            </template>
          </StudyDetailsCard>
          <StudyDetailsCard
            v-if="japaneseBreakdown"
            :open="japaneseOpen"
            :cover-image-url="detailsHidden ? null : currentCard.animeCoverImageUrl"
            :hidden="detailsHidden"
          >
            <StudyJapaneseBreakdown
              :anime-title-native="currentCard.animeTitleNative"
              :song-title-native="currentCard.songTitleNative"
              :blurred="detailsHidden"
              :source-card-id="currentCard.id"
            />
          </StudyDetailsCard>
        </div>
        <div class="np-wrap">
          <StudyNowPlaying
            class="on-picture"
            :class="{ 'bar-reveal': barReveal }"
            :theme-slot="currentCard.themeSlot"
            :anime-title-english="currentCard.animeTitleEnglish"
            :anime-title-native="currentCard.animeTitleNative"
            :song-title="currentCard.songTitle"
            :artist-name="currentCard.artistName"
            :cover-image-url="currentCard.animeCoverImageUrl"
            :hidden="detailsHidden"
            :hidden-line="typedAnswers ? `Guess ${describeCriterion(asked).spoken}` : 'Click to reveal'"
            :known-anime="knownAnime"
            :revealable="!typedAnswers && !answerControlsDisabled"
            :countdown-seconds="autoRevealCountdownActive ? autoRevealDisplaySeconds : null"
            :on-details="showDetails || japaneseOpen"
            :result="quizResult?.result ?? manualResult?.result ?? null"
            :answer-card="answerCard"
            @open-details="showDetails = true"
            @reveal="revealAndFlip"
            @watch-video="showDetails = false; showJapanese = false"
          >
            <div v-if="typedAnswers && !quizResult" ref="answerStackRef" class="answer-stack">
              <p v-if="askedCopy" class="criterion-prompt">Asked for {{ askedCopy.spoken }}</p>
              <StudyTypedAnswer
                v-if="mainAnswer === 'anime'"
                ref="typedAnswerRef"
                :enter-picks-top="enterPicksTop"
                :key="`${JSON.stringify(scope)}:${enterPicksTop}`"
                overlay
                :presentation-key="presentationKey"
                :context-key="`${viewedHistoryEntry?.card.id ?? ''}:${showSessionLog}:${showThemes}:${showFilters}:${cardEditing}`"
                :available="evaluateAnimeAnswer(currentCard.animeAniListId, currentCard.animeAniListId) !== 'unavailable'"
                :disabled="answerControlsDisabled"
                @answer="submitTypedAnswer"
                @give-up="saveTypedAnswer('fail', null)"
                @typing-started="mediaPlayerRef?.playIfPaused()"
              />
              <StudySongAnswer
                :enter-picks-top="enterPicksTop"
                v-if="mainAnswer === 'song'"
                :key="`song-main-${presentationKey}`"
                primary
                :hide-artist="visibleAnswers.artist"
                :disabled="answerControlsDisabled"
                @update:answer="songAnswerText = $event"
                @answer="submitMainAnswer"
                @give-up="giveUpMainAnswer"
                @typing-started="mediaPlayerRef?.playIfPaused()"
              />
              <StudyArtistAnswer
                :enter-picks-top="enterPicksTop"
                v-if="mainAnswer === 'artist'"
                :key="`artist-main-${presentationKey}`"
                primary
                :disabled="answerControlsDisabled"
                @update:answer="artistAnswerText = $event"
                @answer="submitMainAnswer"
                @give-up="giveUpMainAnswer"
                @typing-started="mediaPlayerRef?.playIfPaused()"
              />
              <StudyThemeSlotAnswer
                v-if="mainAnswer === 'slot'"
                :key="`slot-main-${presentationKey}`"
                primary
                :disabled="answerControlsDisabled"
                @update:selection="themeSlotSelection = $event"
                @answer="submitMainAnswer"
                @give-up="giveUpMainAnswer"
                @typing-started="mediaPlayerRef?.playIfPaused()"
              />
              <div v-if="(showSongAnswer && mainAnswer !== 'song') || (showThemeSlotAnswer && mainAnswer !== 'slot') || showArtistAnswer" class="bonus-answers">
                <StudySongAnswer
                  :enter-picks-top="enterPicksTop"
                  v-if="showSongAnswer && mainAnswer !== 'song'"
                  :key="`song-${presentationKey}`"
                  :required="requiredAnswers.songName"
                  :hide-artist="visibleAnswers.artist"
                  :disabled="answerControlsDisabled"
                  @update:answer="songAnswerText = $event"
                  @submit-round="submitRoundFromField"
                />
                <StudyArtistAnswer
                  :enter-picks-top="enterPicksTop"
                  v-if="showArtistAnswer"
                  :key="`artist-${presentationKey}`"
                  :disabled="answerControlsDisabled"
                  @update:answer="artistAnswerText = $event"
                  @submit-round="submitRoundFromField"
                />
                <StudyThemeSlotAnswer
                  v-if="showThemeSlotAnswer && mainAnswer !== 'slot'"
                  :key="`slot-${presentationKey}`"
                  :required="requiredAnswers.themeSlot"
                  :disabled="answerControlsDisabled"
                  @update:selection="themeSlotSelection = $event"
                />
              </div>
            </div>
            <div v-else-if="typedAnswers && quizResult" class="result-slot">
              <StudyQuizResult
                ref="quizResultRef"
                v-model:retype-done="retypeDone"
                bar
                :retype-parts="missedParts"
                :main-label="MAIN_LABELS[mainAnswer]"
                :main-correct="quizResult.mainCorrect"
                :result="quizResult.result"
                :selected-title="quizResult.selectedTitle"
                :correct-title="quizResult.correctTitle"
                :points-awarded="quizResult.pointsAwarded"
                :bonus-results="quizResult.bonusResults"
                :score="quizScore.score"
                :combo="quizScore.combo"
                :busy="submissionBusy || loading"
                :retry="Boolean(error && awaitingNextCard)"
                :can-undo="canUndo"
                @continue="continueTypedAnswer"
                @undo="undoLastReview"
              />
            </div>
            <div v-else-if="manualResult" class="result-slot">
              <StudyManualResult
                :result="manualResult.result"
                :parts="manualResultParts"
                :busy="submissionBusy || loading"
                :retry="Boolean(error && awaitingNextCard)"
                :can-undo="canUndo"
                @continue="continueTypedAnswer"
                @undo="undoLastReview"
              />
            </div>
            <div v-else class="grade-slot">
              <p v-if="askedCopy && (criterionCategories(asked).length === 1 || awaitingReveal)" class="criterion-prompt">{{ askedCopy.prompt }}</p>
              <div v-if="criterionCategories(asked).length > 1 && !awaitingReveal" class="grade-parts">
                <button
                  v-for="category in criterionCategories(asked)"
                  :key="category"
                  type="button"
                  class="grade-part"
                  :class="[manualParts[category], { current: category === nextManualPart }]"
                  :aria-current="category === nextManualPart ? 'step' : undefined"
                  :disabled="!manualParts[category] || answerControlsDisabled"
                  :title="manualParts[category] ? 'Grade this one again' : undefined"
                  @click="regradeManualPart(category)"
                >
                  <span v-if="manualParts[category]" aria-hidden="true">{{ manualParts[category] === "pass" ? "✓" : "✕" }}</span>
                  {{ describeCriterion(category).track }}
                </button>
              </div>
              <div class="grade-actions">
                <StudyDueCounts v-if="!practice" :counts="dueCounts" :current="askedKinds" />
                <StudyAnswerControls
                  :disabled="answerControlsDisabled"
                  :awaiting-reveal="awaitingReveal"
                  :part="nextManualPart && criterionCategories(asked).length > 1 ? describeCriterion(nextManualPart).spoken : null"
                  @pass="gradeManualPart('pass')"
                  @fail="gradeManualPart('fail')"
                  @reveal="revealAndFlip"
                />
              </div>
            </div>
          </StudyNowPlaying>
        </div>
      </div>
    </template>
    <StudyScoreBurst v-if="typedAnswers" ref="burstLayerRef" @landed="scoreChipRef?.countUp($event)" />
    <div class="study-overlay-anchor">
      <CardPreviewModal
        :card="viewedHistoryEntry?.card ?? null"
        :open="viewedHistoryEntry !== null"
        :has-default-download-folder="hasDefaultDownloadFolder"
        :audio-only="effectiveAudioOnly"
        :clip-source="clipSource"
        @close="viewedHistoryEntry = null"
        @updated="onHistoryCardUpdated"
      />
      <StudySessionLogModal
        :entries="sessionHistory"
        :open="showSessionLog"
        @close="showSessionLog = false"
        @select="openHistoryCard"
      />
    </div>
    <StudyThemeHistoryModal
      v-if="showThemes && currentCard"
      :ani-list-id="currentCard.animeAniListId"
      :anime-title="currentCard.animeTitleRomaji"
      :song-title="currentCard.songTitle"
      :artist-name="currentCard.artistName"
      :theme-slot="currentCard.themeSlot"
      :hidden="detailsHidden"
      :start-row="themeRow"
      @previewing="setPreviewing"
      @close="closeThemes"
    />
    <StudyFindSourceModal
      v-if="currentCard"
      :open="showFindSource"
      :card="currentCard"
      @close="showFindSource = false"
      @applied="onSourceFound"
    />
    <StudyFiltersModal
      :open="showFilters"
      :filters="studyFilters"
      @close="showFilters = false"
      @apply="applyStudyFilters"
    />
  </main>
</template>

<style scoped>
.my-decks-link {
  flex: none;
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}

.my-decks-link:hover {
  color: var(--accent);
}

.scope-name {
  max-width: 240px;
  overflow: hidden;
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (min-width: 821px) {
  .header-settings :deep(.settings-panel) {
    right: auto;
    left: 0;
  }
}

.scope-link {
  color: inherit;
  font-weight: 700;
  text-decoration: none;
}

.scope-link:hover {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* Fills the content column rather than sitting in a centred 1200px measure:
   the artboard runs the split panes edge to edge. flex: 1 opts into the
   full-height column layouts/default.vue now provides. */
.study {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* Invalid scope, loading, error and session-complete are each the whole
   screen when they show. In the full-width shell they centre as a single
   card rather than stretching edge to edge as a banner - margin: auto works
   both ways here because .study is a flex column. */
.state {
  margin: auto;
  max-width: 420px;
  padding: 24px;
  text-align: center;
  border-radius: var(--radius);
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--muted);
}

.state a {
  color: var(--accent);
}

.state-error {
  color: var(--fail);
  border-color: var(--fail);
}

.completion-title {
  display: block;
  color: var(--text);
  font: 400 24px var(--font-display);
}

.quiz-summary {
  display: grid;
  gap: 10px;
  width: min(100%, 360px);
  margin: 18px auto;
  padding: 18px;
  border: 1px solid var(--accent-secondary);
  border-radius: var(--radius);
  background: radial-gradient(circle at 50% 0, var(--accent-secondary-glow), transparent 58%), var(--surface-raised);
  box-shadow: var(--shadow-accent);
  animation: summary-arrive 420ms cubic-bezier(0.2, 0.9, 0.25, 1.15);
}

.summary-kicker {
  margin: 0;
  color: var(--accent-secondary);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.summary-score {
  color: var(--text);
  font: 400 clamp(30px, 6vw, 44px) var(--font-display);
  line-height: 1;
}

.summary-score small {
  color: var(--muted);
  font: 700 11px var(--font-sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.summary-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.summary-stats span {
  display: grid;
  gap: 2px;
  color: var(--faint);
  font-size: 10px;
}

.summary-stats strong {
  color: var(--text);
  font: 400 17px var(--font-display);
}

@keyframes summary-arrive {
  from { opacity: 0; transform: translateY(8px) scale(0.98); }
}

@media (prefers-reduced-motion: reduce) {
  .quiz-summary { animation: none; }
}

/* No strip: the header floats over the page as a few chips and icon
   buttons, so the stage below reads as the whole screen. */
.study-header {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
  padding: 14px 24px 18px;
  /* No wash behind the header: every control carries its own dark pill, and
     on an ultrawide screen a wash would end in a hard edge where the content
     column is capped. */
  text-shadow: var(--text-halo);
}

.header-left,
.header-right {
  display: flex;
  align-items: center;
}

.header-left {
  /* Basis 0 with a min-content floor: the strip wraps only once the left
     group's content genuinely cannot fit beside the toggles, not whenever the
     window is narrower than a fixed 520px basis plus the toggles. */
  flex: 1 1 0;
  gap: 14px;
  min-width: min-content;
}

.header-right {
  gap: 6px;
  /* flex-shrink: 1 (not flex: none's 0) so this can narrow below its
     content width once .study-header wraps at narrow widths - otherwise
     .display-toggles' own flex-wrap never gets a chance to engage. */
  flex: 0 1 auto;
  min-width: 0;
}

.criterion-prompt {
  justify-self: center;
  margin: 0;
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  background: var(--glass-surface-panel);
  -webkit-backdrop-filter: var(--glass-blur);
  backdrop-filter: var(--glass-blur);
  color: var(--text);
  font-size: 13px;
  font-weight: 700;
  text-align: center;
}

.counts {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: 13px;
  white-space: nowrap;
}

.counts:empty {
  display: none;
}

.sep {
  color: var(--faint);
}

.new-card-chip-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.new-card-chip {
  padding: 0;
  border: 0;
  background: none;
  font-family: inherit;
  font-size: 13px;
  color: var(--muted);
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: var(--faint);
  text-underline-offset: 3px;
}

.new-card-chip:hover {
  color: var(--text);
}

.new-card-chip-reached {
  color: var(--fail);
  text-decoration-color: var(--fail);
}

.new-card-limit-popover {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 6;
  width: 340px;
}

.new-card-limit-deck {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
}

.infinite-btn {
  padding: 8px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--muted);
  font: 700 13px var(--font-sans);
  text-align: left;
  cursor: pointer;
}

.infinite-btn.on {
  border-color: var(--accent);
  color: var(--accent);
}

.infinite-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.study-overlay-anchor {
  position: relative;
}

.state-mascot {
  margin: 0 auto 12px;
}

/* The primary action on the completion screen, so it takes the accent fill
   rather than the outlined treatment "Session log" below it uses - the two
   sit together there and should not read as equal-weight choices. */
.filters-note {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--accent-secondary);
  color: var(--text);
  font-size: 13px;
}

.filters-note-actions {
  display: flex;
  gap: 8px;
}

.filters-note-btn {
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent-secondary);
  background: transparent;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.study-new-btn {
  position: relative;
  align-self: center;
  padding: 8px 18px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  background: color-mix(in srgb, var(--accent) 16%, var(--bg));
  color: var(--accent);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.study-new-btn:hover .tooltip,
.study-new-btn:focus-visible .tooltip {
  opacity: 1;
  visibility: visible;
}

.study-new-btn .tooltip {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  width: max-content;
  max-width: min(320px, 80vw);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.15s ease;
  z-index: 5;
}

.state > .study-new-btn,
.state > .history-actions {
  margin-top: 10px;
}

.history-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  align-self: center;
}

.session-log-btn,
.undo-btn {
  position: relative;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent-secondary);
  background: transparent;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.session-log-btn .tooltip,
.undo-btn .tooltip {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.15s ease;
  z-index: 5;
}

.session-log-btn:hover .tooltip,
.session-log-btn:focus-visible .tooltip,
.undo-btn:hover .tooltip,
.undo-btn:focus-visible .tooltip {
  opacity: 1;
  visibility: visible;
}

/* The Undo button sits at the side panel's right edge, so its tooltip hangs
   from the button's right end instead of centering and running off-panel. */
.undo-btn .tooltip {
  left: auto;
  right: 0;
  transform: none;
}

.session-log-btn:disabled,
.undo-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* The video takes the stage; the Now playing bar sits under it, as wide as
   the picture (--frame-w is measured, since the frame's width follows the
   height left over). */
.stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 6px 28px 26px;
}

/* A column, not a row: the player was a grid child before 50b and stretched
   to its column by default. As a row flex item it collapsed to its content
   width instead. Column direction leaves align-items at stretch, so the
   player fills the pane, and justify-content centres it vertically. */
.player-pane {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

/* No slab around the picture: the clip glows instead, in its own colour
   while ambient mode samples it. */
.player-pane :deep(.player-card) {
  min-height: 0;
  padding: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
}

.player-pane :deep(.player-frame) {
  border: 0;
  border-radius: 22px;
  box-shadow:
    0 0 110px 20px rgba(var(--amb-rgb, 150, 150, 165), 0.28),
    0 22px 48px rgba(var(--shade-rgb), 0.5);
}

.np-wrap {
  flex: none;
  align-self: center;
  width: max(min(100%, 820px), var(--frame-w, 100%));
  max-width: 100%;
}

.answer-stack {
  display: grid;
  gap: 8px;
  width: 100%;
}

.result-slot {
  width: 100%;
}

.grade-slot {
  display: flex;
  align-items: center;
  gap: 14px;
}

.grade-actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.grade-slot .criterion-prompt {
  color: var(--muted);
  font-size: 13px;
}

/* What the card still needs a grade for, one after the other. */
.grade-parts {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
}

.grade-part {
  padding: 3px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--muted);
  font: 700 13px var(--font-sans);
}

.grade-part.current {
  border-color: var(--text);
  color: var(--text);
}

.grade-part.pass { border-color: currentColor; color: var(--pass); }
.grade-part.fail { border-color: currentColor; color: var(--fail); }
.grade-part:not(:disabled) { cursor: pointer; }

.answer-stack .criterion-prompt {
  justify-self: start;
  padding: 0;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
}

/* The phone layout: the header's two groups each take a full row (scope and
   counts, then the tools), the stage runs nearly edge to edge, and the grade
   buttons share the bar's whole width so they are easy to hit with a thumb.
   Flipped to details, the card takes its own height in the page instead of
   the picture's box, which on a phone holds a third of the card's text: the
   player steps out of the flow behind it (still playing), the page scrolls,
   and the Now playing bar with the grade buttons stays pinned above the tab
   bar so grading never needs a scroll. */
@media (max-width: 820px) {
  .study-header {
    gap: 8px;
    padding: 10px 12px 6px;
  }

  .header-left {
    position: relative;
    flex: 1 1 100%;
    flex-wrap: wrap;
    gap: 6px 12px;
    min-width: 0;
  }

  /* The new-card chip ends the row near the right edge, so its popover
     hangs from the whole row instead of from the chip. */
  .new-card-chip-wrap {
    position: static;
  }

  .new-card-limit-popover {
    width: min(340px, 100%);
  }

  /* One toolbar row: the round buttons share whatever the Typed Answers pill
     leaves, down to 28px on the narrowest phones, rather than wrapping one or
     two of them onto a row of their own. */
  .header-right {
    flex: 1 1 100%;
    justify-content: space-between;
    gap: 4px;
  }

  .header-right > .icon-btn,
  .header-right > :deep(.display-menu) {
    flex: 0 1 36px;
    min-width: 28px;
  }

  .header-right > .icon-btn,
  .header-right > :deep(.display-menu) .icon-btn {
    width: 100%;
    height: auto;
    aspect-ratio: 1;
  }

  .header-right :deep(.typed-controls) {
    gap: 4px;
  }

  .header-right :deep(.typed-controls > .toggle-btn) {
    padding: 7px 10px;
    font-size: 12px;
  }

  .stage {
    gap: 12px;
    padding: 4px 12px 12px;
  }

  .grade-slot {
    flex: 1;
    flex-wrap: wrap;
    gap: 8px 14px;
  }

  .grade-slot .criterion-prompt,
  .grade-parts {
    flex-basis: 100%;
  }

  .grade-actions {
    flex: 1;
    align-items: stretch;
  }

  .grade-actions > .due-counts {
    align-self: center;
  }

  .stage.flipped .player-pane :deep(.player-card) {
    position: absolute;
    inset: 0;
    visibility: hidden;
  }

  .player-pane :deep(.details-card) {
    position: relative;
    top: auto;
    left: auto;
    flex: 1 0 auto;
    width: 100%;
    height: auto;
  }

  .player-pane :deep(.details-card.flip-leave-active) {
    position: absolute;
    inset: 0;
    height: auto;
  }

  .stage.flipped .np-wrap {
    position: sticky;
    bottom: calc(var(--tabbar-space) + 8px);
    z-index: 9;
  }

  .stage.flipped .np-wrap :deep(.now-playing) {
    background: var(--bg);
  }
}

/* A short window, such as a phone on its side: fitted to the window, the
   header and the Now playing bar leave the picture a sliver, so the page
   scrolls instead and the picture takes nearly the window's height. */
@media (min-width: 821px) and (max-height: 560px) {
  .study {
    overflow-y: auto;
  }

  .stage,
  .player-pane {
    flex: none;
  }

  .player-pane :deep(.player-card:not(.expanded) .player-frame) {
    max-height: calc(100dvh - 32px);
  }
}

.stage-alerts {
  position: absolute;
  top: 16px;
  left: 50%;
  z-index: 6;
  display: grid;
  justify-items: center;
  gap: 6px;
  max-width: calc(100% - 32px);
  padding: 8px 16px;
  border-radius: var(--radius);
  border: 1px solid var(--fail);
  background: var(--glass-surface-panel);
  -webkit-backdrop-filter: var(--glass-blur);
  backdrop-filter: var(--glass-blur);
  color: var(--fail);
  font-size: 13px;
  font-weight: 700;
  transform: translateX(-50%);
}

.stage-alerts p {
  margin: 0;
}

/* Wraps only once it runs out of width, which a deck grading every category
   does: song, artist and OP/ED together are wider than the frame. */
.bonus-answers {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  min-width: 0;
  gap: 8px;
}

.bonus-answers > :first-child,
.bonus-answers > .artist-answer {
  flex: 1 1 auto;
  min-width: 0;
}

/* A glow, not a fill - matches feature 24's border/glow convention for
   "on" states rather than a solid color wash over the video. Sits above the
   player (no z-index needed, later in DOM order) but never intercepts
   clicks meant for it. */
/* A streak worth shaking for. Short and small on purpose: the frame is
   showing a video, and anything longer reads as a glitch rather than a hit. */
.combo-shake {
  animation: combo-shake 320ms ease-out;
}

@keyframes combo-shake {
  0%, 100% { transform: translate(0, 0); }
  25% { transform: translate(-4px, 2px); }
  55% { transform: translate(3px, -2px); }
  80% { transform: translate(-1px, 1px); }
}

@media (prefers-reduced-motion: reduce) {
  .combo-shake {
    animation: none;
  }
}

/* Positioned ancestor for StudyAutoRevealCountdown's absolute centering -
   scoped to just the info panel, not the whole details card, so the
   countdown overlays the card itself rather than centering between it and
   the pass/fail buttons below. */
.info-panel-wrap {
  position: relative;
}

.info-panel-wrap :deep(.auto-reveal-countdown) {
  pointer-events: none;
}

.info-reveal-target {
  position: absolute;
  inset: 0;
  border: 0;
  padding: 0;
  border-radius: var(--radius);
  background: transparent;
  cursor: pointer;
}

.info-reveal-target:disabled {
  cursor: default;
}

.hotkey-legend {
  margin: 0;
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.4px;
  color: var(--faint);
}

.hotkey-legend > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

/* small keycaps, so each key reads apart from its label */
.hotkey-legend kbd {
  min-width: 20px;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  background: var(--surface);
  font-family: inherit;
  text-align: center;
  color: var(--muted);
}

/* Keycaps for keys a touch screen does not have. After the rules above so
   it wins over their display. */
@media (hover: none) and (pointer: coarse) {
  .hotkey-legend {
    display: none;
  }
}

.jp-glyph {
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
}
</style>
