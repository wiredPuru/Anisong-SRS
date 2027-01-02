import type { DiscoverSong } from "../utils/discoverRules.ts";
import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import type { SavedSessionData } from "../utils/partySavedSessions.ts";
import type { StatField, StatLabel } from "../utils/partyStats.ts";
import type { PartySetSongData, SetListMissing } from "../utils/partySetLists.ts";
import type { EndlessPresetSettings } from "../utils/partyEndlessPresets.ts";
import type { AnimeSeason, AnimeTag } from "../lib/anilist.ts";
import type { AudioFirstStyle } from "../utils/cardAudioFirst.ts";
import type { ClipSource } from "../utils/clipSource.ts";
import type { AfterAnswer, AnswerCardTheme } from "../utils/afterAnswer.ts";
import type { PartyOptions } from "../utils/partyOptions.ts";
import type { PartyEffects } from "../utils/partyGame.ts";
import type { LootSetup } from "../utils/partyLootSetup.ts";
import type { SeriesShow } from "../utils/partyThemeHistory.ts";
import type { PartyPoints } from "../utils/partyPoints.ts";
import type { ScanLevel } from "../utils/scanLevels.ts";
import type { GradingCriterion } from "../utils/gradingCriterion.ts";

export const anime = sqliteTable("anime", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  aniListId: integer("ani_list_id").notNull().unique(),
  animethemesId: integer("animethemes_id"),
  titleEnglish: text("title_english").notNull(),
  titleRomaji: text("title_romaji").notNull(),
  titleNative: text("title_native").notNull(),
  coverImageUrl: text("cover_image_url"),
  coverImagePath: text("cover_image_path"),
  animethemesSlug: text("animethemes_slug"),
  year: integer("year"),
  season: text("season").$type<AnimeSeason>(),
  format: text("format"),
  averageScore: integer("average_score"),
  popularity: integer("popularity"),
  genres: text("genres", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
  tags: text("tags", { mode: "json" }).$type<AnimeTag[]>().notNull().default(sql`'[]'`),
  studios: text("studios", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
  aniListDetailsCheckedAt: integer("ani_list_details_checked_at", { mode: "timestamp_ms" }),
});

export const artist = sqliteTable("artist", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
});

export const song = sqliteTable(
  "song",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    animeId: integer("anime_id")
      .notNull()
      .references(() => anime.id),
    artistId: integer("artist_id")
      .notNull()
      .references(() => artist.id),
    title: text("title").notNull(),
    titleNative: text("title_native"),
    themeSlot: text("theme_slot").notNull(),
    animethemesThemeId: integer("animethemes_theme_id"),
    animethemesCheckedAt: integer("animethemes_checked_at", { mode: "timestamp_ms" }),
    animethemesVideoSlug: text("animethemes_video_slug"),
  },
  (table) => [unique("song_anime_theme_slot_unique").on(table.animeId, table.themeSlot)],
);

export const card = sqliteTable("card", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  songId: integer("song_id")
    .notNull()
    .references(() => song.id),
  localVideoPath: text("local_video_path"),
  localAudioPath: text("local_audio_path"),
  animethemesVideoUrl: text("animethemes_video_url"),
  animethemesAudioUrl: text("animethemes_audio_url"),
  notes: text("notes"),
  // Out of Study on every grading track until unsuspended (feature 89).
  suspended: integer("suspended", { mode: "boolean" }).notNull().default(false),
  // The user already knows it: out of Study on every grading track until unmarked,
  // never set together with suspended (feature 104).
  known: integer("known", { mode: "boolean" }).notNull().default(false),
  // Study and Listen hide the picture until the answer is revealed (feature 124).
  audioFirst: integer("audio_first", { mode: "boolean" }).notNull().default(false),
  // How Study hides an audio-first card's picture (feature 125).
  audioFirstStyle: text("audio_first_style", { enum: ["blind", "blur", "pixelate", "peephole", "random"] })
    .notNull()
    .default("blind"),
  // Plays its audio clip even when it has a video (feature 188).
  playsAsAudio: integer("plays_as_audio", { mode: "boolean" }).notNull().default(false),
  box: integer("box").notNull().default(1),
  streak: integer("streak").notNull().default(0),
  nextReviewAt: integer("next_review_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export const reviewLog = sqliteTable("review_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  cardId: integer("card_id")
    .notNull()
    .references(() => card.id, { onDelete: "cascade" }),
  reviewedAt: integer("reviewed_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  result: text("result").notNull().$type<"pass" | "fail">(),
  boxBefore: integer("box_before").notNull(),
  boxAfter: integer("box_after").notNull(),
  criterion: text("criterion").$type<GradingCriterion>().notNull().default("title"),
  // The track's state before this review, so it can be undone. Null only on
  // rows written before feature 88, which therefore cannot be undone.
  streakBefore: integer("streak_before"),
  nextReviewAtBefore: integer("next_review_at_before", { mode: "timestamp" }),
  // The deck whose own schedule this review moved (deckTrack.schedule); null
  // for the schedule every deck shares.
  schedule: text("schedule"),
});

// One Leitner track per (card, category), for anything but the title: the
// `card` row itself is the title track, which is why feature 71a needed no
// backfill and why every query written before it stayed correct untouched.
export const cardTrack = sqliteTable(
  "card_track",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cardId: integer("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    criterion: text("criterion").$type<Exclude<GradingCriterion, "title">>().notNull(),
    box: integer("box").notNull().default(1),
    streak: integer("streak").notNull().default(0),
    nextReviewAt: integer("next_review_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [unique("card_track_unique").on(table.cardId, table.criterion)],
);

// The progress of a deck that keeps its own schedule, the title included. A
// card is new to that deck until it has a row. `schedule` names the deck
// ("artist:4"), not its my_deck row, so taking it out of My decks keeps this.
export const deckTrack = sqliteTable(
  "deck_track",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    schedule: text("schedule").notNull(),
    cardId: integer("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
    criterion: text("criterion").$type<GradingCriterion>().notNull(),
    box: integer("box").notNull(),
    streak: integer("streak").notNull(),
    nextReviewAt: integer("next_review_at", { mode: "timestamp" }).notNull(),
  },
  (table) => [unique("deck_track_unique").on(table.schedule, table.cardId, table.criterion)],
);

export const deck = sqliteTable("deck", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  // Only the grading a deck starts with when it joins My decks (myDeck.gradingCriterion).
  gradingCriterion: text("grading_criterion").$type<GradingCriterion>().notNull().default("title"),
  imagePath: text("image_path"),
  // Unused since My decks holds the number (myDeck.newCardsPerDay).
  newCardsPerDay: integer("new_cards_per_day").notNull().default(0),
  // The AniList or MyAnimeList list it was made from, such as "anilist:name", so importing that list again finds it.
  listKey: text("list_key").unique(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

// What the user has chosen to study: only these decks count as due. An artist or
// anime is a grouping with no row of its own, so refId has no foreign key. The
// same deck can be here several times, once for each grading.
export const myDeck = sqliteTable(
  "my_deck",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").$type<"artist" | "anime" | "created">().notNull(),
    refId: integer("ref_id").notNull(),
    gradingCriterion: text("grading_criterion").$type<GradingCriterion>().notNull().default("title"),
    newCardsPerDay: integer("new_cards_per_day").notNull(),
    // How Study hides the picture for this version; null shows it.
    pictureStyle: text("picture_style").$type<AudioFirstStyle>(),
    randomStart: integer("random_start", { mode: "boolean" }).notNull().default(false),
    // Null until chosen for this deck; Study then uses the browser's own setting.
    autoReveal: text("auto_reveal", { mode: "json" }).$type<{ mode: "off" | "info" | "both"; seconds: number }>(),
    ownSchedule: integer("own_schedule", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [unique("my_deck_unique").on(table.type, table.refId, table.gradingCriterion)],
);

export const deckCard = sqliteTable(
  "deck_card",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    deckId: integer("deck_id")
      .notNull()
      .references(() => deck.id, { onDelete: "cascade" }),
    cardId: integer("card_id")
      .notNull()
      .references(() => card.id, { onDelete: "cascade" }),
  },
  (table) => [unique("deck_card_unique").on(table.deckId, table.cardId)],
);

export const mediaLibrarySettings = sqliteTable("media_library_settings", {
  id: integer("id").primaryKey(),
  libraryPaths: text("library_paths", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'`),
  defaultDownloadFolder: text("default_download_folder"),
  // Unused since new cards are paced per deck (myDeck.newCardsPerDay).
  dailyNewCardLimit: integer("daily_new_card_limit"),
  boxOneStreakRequired: integer("box_one_streak_required").notNull().default(2),
  // The local hour a new study day begins, 0 to 23.
  dayStartHour: integer("day_start_hour").notNull().default(4),
  streamCacheMaxBytes: integer("stream_cache_max_bytes").notNull().default(1_073_741_824),
  playbackMode: text("playback_mode").$type<"auto" | "audioOnly">().notNull().default("auto"),
  autoDownload: integer("auto_download", { mode: "boolean" }).notNull().default(false),
  japaneseBreakdown: integer("japanese_breakdown", { mode: "boolean" }).notNull().default(false),
  // Unused since afterAnswer replaced it.
  showDetailsOnReveal: integer("show_details_on_reveal", { mode: "boolean" }).notNull().default(true),
  // What Study shows once an answer is out, and the answer card's look.
  afterAnswer: text("after_answer").$type<AfterAnswer>().notNull().default("details"),
  answerCardTheme: text("answer_card_theme").$type<AnswerCardTheme>().notNull().default("match"),
  offlineMode: integer("offline_mode", { mode: "boolean" }).notNull().default(false),
  themesOnly: integer("themes_only", { mode: "boolean" }).notNull().default(false),
  playableOfflineOnly: integer("playable_offline_only", { mode: "boolean" }).notNull().default(false),
  includeInsertSongs: integer("include_insert_songs", { mode: "boolean" }).notNull().default(false),
  clipSource: text("clip_source").$type<ClipSource>().notNull().default("anisongdb"),
  partyAutoDownload: integer("party_auto_download", { mode: "boolean" }).notNull().default(false),
});

export type Anime = typeof anime.$inferSelect;
export type NewAnime = typeof anime.$inferInsert;

export type Artist = typeof artist.$inferSelect;
export type NewArtist = typeof artist.$inferInsert;

export type Song = typeof song.$inferSelect;
export type NewSong = typeof song.$inferInsert;

export type Card = typeof card.$inferSelect;
export type NewCard = typeof card.$inferInsert;

export type ReviewLog = typeof reviewLog.$inferSelect;
export type NewReviewLog = typeof reviewLog.$inferInsert;

export type MediaLibrarySettings = typeof mediaLibrarySettings.$inferSelect;
export type NewMediaLibrarySettings = typeof mediaLibrarySettings.$inferInsert;

export type Deck = typeof deck.$inferSelect;
export type NewDeck = typeof deck.$inferInsert;

export type DeckCard = typeof deckCard.$inferSelect;
export type NewDeckCard = typeof deckCard.$inferInsert;

export type CardTrack = typeof cardTrack.$inferSelect;
export type NewCardTrack = typeof cardTrack.$inferInsert;

export const partyHost = sqliteTable("party_host", {
  id: integer("id").primaryKey(),
  passwordHash: text("password_hash").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export type PartyHost = typeof partyHost.$inferSelect;

// The openings and endings of a show and its other seasons, so opening the list
// does not ask the sites again. One row per show, whichever season was asked for.
export const seriesThemes = sqliteTable("series_themes", {
  aniListId: integer("ani_list_id").primaryKey(),
  shows: text("shows", { mode: "json" }).$type<SeriesShow[]>().notNull(),
  names: text("names", { mode: "json" }).$type<string[][]>().notNull(),
  // False when a site did not answer, so songs may be missing.
  complete: integer("complete", { mode: "boolean" }).notNull(),
  fetchedAt: integer("fetched_at", { mode: "timestamp" }).notNull(),
});

export const apiCache = sqliteTable("api_cache", {
  key: text("key").primaryKey(),
  provider: text("provider").notNull(),
  body: text("body").notNull(),
  fetchedAt: integer("fetched_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

export type ApiCacheRow = typeof apiCache.$inferSelect;

// The host's rules text, kept between party sessions (singleton row, id 1).
export const partyRules = sqliteTable("party_rules", {
  id: integer("id").primaryKey(),
  text: text("text").notNull().default(""),
});

// Party settings the host keeps between sessions (singleton row, id 1).
export const partySettings = sqliteTable("party_settings", {
  id: integer("id").primaryKey(),
  displayTheme: text("display_theme").notNull().default("neutral"),
  censorAuto: integer("censor_auto", { mode: "boolean" }).notNull().default(false),
  censorBlur: integer("censor_blur").notNull().default(50),
  censorModel: text("censor_model").notNull().default("sonnet"),
  censorLevels: text("censor_levels", { mode: "json" }).$type<ScanLevel[]>().notNull().default(["medium", "hard"]),
  scoresOnReveal: integer("scores_on_reveal", { mode: "boolean" }).notNull().default(false),
  // What each category is worth; null until the host changes one.
  points: text("points", { mode: "json" }).$type<PartyPoints>(),
  options: text("options", { mode: "json" }).$type<PartyOptions>(),
  loot: text("loot", { mode: "json" }).$type<LootSetup>(),
  // Null while "Keep for every song" is off.
  keptEffects: text("kept_effects", { mode: "json" }).$type<PartyEffects>(),
});

// Named endless playlist setups the host can switch between.
export const partyEndlessPreset = sqliteTable("party_endless_preset", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  settings: text("settings", { mode: "json" }).$type<EndlessPresetSettings>().notNull(),
});

// The last songs played while endless was on, so a series waits across parties too.
export const partyEndlessPlay = sqliteTable("party_endless_play", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  aniListId: integer("ani_list_id"),
  title: text("title").notNull(),
  artist: text("artist").notNull(),
  playedAt: integer("played_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

// The songs Discover played in Listen, one row each, the last played newest.
export const discoverPlay = sqliteTable("discover_play", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  annSongId: integer("ann_song_id").notNull().unique(),
  song: text("song", { mode: "json" }).$type<DiscoverSong>().notNull(),
  playedAt: integer("played_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

// Songs Discover never plays again, until they are taken back.
export const discoverDismissed = sqliteTable("discover_dismissed", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  annSongId: integer("ann_song_id").notNull().unique(),
  song: text("song", { mode: "json" }).$type<DiscoverSong>().notNull(),
  dismissedAt: integer("dismissed_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

// The shows AniList relates to a show, by AniList id, for telling which belong to one series.
export const animeRelation = sqliteTable("anime_relation", {
  aniListId: integer("ani_list_id").primaryKey(),
  related: text("related", { mode: "json" }).$type<number[]>().notNull(),
});

// A fixed, ordered playlist for party mode (feature 143). Its songs need no
// library card, and playing one never touches a card's schedule.
export const partySetList = sqliteTable("party_set_list", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  /** Songs a video named that could not be found, waiting for the host. */
  missing: text("missing", { mode: "json" }).$type<SetListMissing[]>().notNull().default(sql`'[]'`),
});

export const partySetSong = sqliteTable("party_set_song", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  setListId: integer("set_list_id")
    .notNull()
    .references(() => partySetList.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  // Null for a song outside the library, or one whose card was deleted since.
  cardId: integer("card_id").references(() => card.id, { onDelete: "set null" }),
  /** The song as it was added, so it still plays without a card. */
  song: text("song", { mode: "json" }).$type<PartySetSongData>().notNull(),
});

// Party games kept after the server stops. `data` holds the songs, the players and who got what.
export const partySession = sqliteTable("party_session", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Null shows the date instead.
  name: text("name"),
  playedAt: integer("played_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  data: text("data", { mode: "json" }).$type<SavedSessionData>().notNull(),
});

// A player's name as it should be counted: two names with one target are one person.
export const partyStatName = sqliteTable("party_stat_name", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  target: text("target").notNull(),
});

// What the host typed over a counted number, kept as the difference so new games still add up.
export const partyStatChange = sqliteTable(
  "party_stat_change",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind", { enum: ["player", "song"] }).notNull(),
    key: text("key").notNull(),
    field: text("field").$type<StatField>().notNull(),
    amount: real("amount").notNull(),
    // The row still has a name once its sessions are deleted.
    label: text("label", { mode: "json" }).$type<StatLabel>().notNull(),
  },
  (table) => [unique().on(table.kind, table.key, table.field)],
);

// Title card scans for party videos: where the picture shows the answer, and
// what the scan used. Keyed by the clip's content, so a cached stream and its
// downloaded copy share one scan.
export const partyClipCensor = sqliteTable("party_clip_censor", {
  clipKey: text("clip_key").primaryKey(),
  label: text("label").notNull(),
  boxes: text("boxes").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  costUsd: real("cost_usd").notNull().default(0),
  scannedAt: integer("scanned_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  scanVersion: integer("scan_version").notNull().default(1),
});

// A personal kanji deck (feature 111): one Leitner track per added character,
// independent of card, card_track and review_log.
export const kanjiCard = sqliteTable("kanji_card", {
  char: text("char").primaryKey(),
  box: integer("box").notNull().default(1),
  streak: integer("streak").notNull().default(0),
  nextReviewAt: integer("next_review_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  sourceCardId: integer("source_card_id").references(() => card.id, { onDelete: "set null" }),
});

// The top Koohii story fetched for a character (feature 118a); null text means the site has none.
export const kanjiDefaultStory = sqliteTable("kanji_default_story", {
  char: text("char").primaryKey(),
  text: text("text"),
  author: text("author"),
  fetchedAt: integer("fetched_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

// One cached LRCLIB result per song (feature 129a); both texts null means LRCLIB had nothing.
export const songLyrics = sqliteTable("song_lyrics", {
  songId: integer("song_id")
    .primaryKey()
    .references(() => song.id, { onDelete: "cascade" }),
  lrclibId: integer("lrclib_id"),
  syncedLyrics: text("synced_lyrics"),
  plainLyrics: text("plain_lyrics"),
  duration: real("duration"),
  offsetMs: integer("offset_ms").notNull().default(0),
  fetchedAt: integer("fetched_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  source: text("source", { enum: ["lrclib", "karamoe"] }).notNull().default("lrclib"),
  karamoeKid: text("karamoe_kid"),
  karaokeAss: text("karaoke_ass"),
  // Null means kara.moe has not been asked yet (rows cached before 131).
  karamoeCheckedAt: integer("karamoe_checked_at", { mode: "timestamp" }),
});

// A personal mnemonic per character (feature 110b), independent of cards.
export const kanjiStory = sqliteTable("kanji_story", {
  char: text("char").primaryKey(),
  text: text("text").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});
