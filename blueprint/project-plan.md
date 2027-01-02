# Project Plan

## 1. Problem - What problem are we solving?

Memorizing anime openings/endings (song titles, artists, and the anime they
belong to) for competitive/casual play on animemusicquiz.com (AMQ). This is a
personal Anki/Migaku-style spaced-repetition flashcard app, purpose-built for
anime song trivia rather than general-purpose language SRS.

## 2. Users - Who is this for?

Just the project owner, and by extension anyone else who plays AMQ and wants to
run their own local copy. Not a multi-tenant product - each user runs their own
instance against their own local media and database. The one exception is
party mode (build 86): the owner hosts a Guess the Anime game for a room or a
stream from their own machine. The audience watches a screen; the host alone
controls the game, behind a password. Party players can join from their phones
with just a name, then buzz in for the host to judge, or type or pick answers.

## 3. Features - What does the MVP need?

- **Data layer** - SQLite schema (Drizzle ORM) for anime, songs/themes, cards,
  decks, and review history.
- **Media library settings** - point the app at one or more local/external
  folders that hold clip files (video/MP3); the app references files from
  there rather than storing them.
- **Anime & song lookup** - search and pull metadata from AniList (GraphQL) and
  animethemes.moe (GraphQL, see https://api-docs.animethemes.moe) when
  creating a card: titles in English, Romaji, and Japanese, artist, and
  available OP/ED themes and, when enabled in Settings, insert songs. Theme
  data and clip URLs come from AnisongDB first (the database behind Anime
  Music Quiz), falling back to animethemes.moe for
  anything it does not cover. AniList stays the source of anime titles and
  cover art. A Clip source setting (AnisongDB only by default, both
  with either one preferred, or animethemes.moe only) decides which of the two providers clip files may be
  streamed or downloaded from; animethemes.moe metadata is used in every
  mode.
- **Flashcard CRUD** - create, read, update, delete cards at any time. A card
  references a song/theme and either a local media file or a direct
  animethemes.moe reference (or both). Should be able to auto import whole artists for example Kotoko
  This will create cards for each of her songs that Animethemes.moe has and include an option to download the video. 
  Deletion works one card at a time or in bulk: cards can be multi-selected,
  selected all at once, or deleted as a whole search result, always behind a
  confirm. Deleting a card removes its local media files and its cached
  stream files, but keeps the anime/song/artist metadata rows as a local
  lookup cache.

- **Card quiz type** - not chosen manually; derived from whichever media is
  attached. Video-backed cards can play video; audio-only cards play MP3 only.
- **Decks** - automatic categorization by Artist (all songs in the DB by that
  artist) or by Anime Title (all songs in the DB for that anime), plus
  user-created manual decks: named, flat (no nesting), and a card can belong
  to any number of manual decks at once. A library view browses/groups decks
  by Created (manual), Artist, or Anime.
- **My decks** - Study starts empty and serves only the artists, anime and
  decks the user adds to it, listed with new, learning and review counts and a
  number of new cards a day for each. Each one asks for any combination of the
  anime title (the default), the song name, the Opening/Ending number, and the
  artist, and the same deck can be added again asking for something else. Each
  of the four is learned on its own, with its own Leitner state shared by every
  deck that asks for it. A deck asking for several asks a card only for what is
  still due, and marks each part separately. A deck can hide or obscure the
  picture until the answer is shown, without marking its cards, and keeps its
  own random start and auto reveal. A deck can also keep a schedule of its own
  instead of sharing progress.
- **Study session** - Leitner-box spaced repetition, scoped to one deck at a
  time with an "all decks" option to pull from every due card across decks.
  Two outcomes per card: pass/fail, presented as left arrow (fail) / right
  arrow (pass), matching the Anki/Migaku convention. Fail returns a card to a
  shorter review interval; pass advances it to a longer one. Leitner state is
  kept per skill, so a card's song name and its anime title advance
  independently. Optional typed
  anime answers (feature 65) use a wider online catalogue with filtering
  suggestions, then automatically grade and save Pass/Fail. Submission reveals
  a lively result state with points and combo feedback while the song keeps
  playing; the user advances separately with a Continue action or Enter. An
  optional setting asks for each missed answer to be typed out in full first
  (feature 176), and another lets Enter fill in the first suggestion (feature 177).
  A session can be narrowed by anime year and season, format, AniList score,
  genres and tags, OP/ED, and a user's AniList/MAL list; filters narrow what
  is served and never change scheduling. The most recent reviews of a
  session can be undone, restoring the card's previous schedule so it can be
  graded again. A card can be suspended to keep it in the library but out of
  Study until it is unsuspended. A card can be marked known to keep it out of Study as one the user
  already knows, and marked unknown to bring it back. A card can be marked
  audio first, so Study and Listen hide its picture until the answer is
  revealed or the user shows it. On Study the card can instead blur,
  pixelate, or show its picture through a peephole, or pick one at random.
  The mark counts on Study only when the anime is asked, and a deck that hides
  its own pictures always uses its own setting instead.
  After an answer, Settings chooses between the full details, a see-through
  answer card over the video in party mode's looks, or just the bar (feature 175).
- **Listen mode** - plays the songs of a deck, or of all cards, in order or
  shuffled, using the Study screen's player and display toggles. It has no
  grading, scheduling or score and never changes a card's review state.
  Study's filters narrow it. A casual way to run a guess-the-anime session
  from a deck.
  Study and Listen can both list the openings and endings of a song's series,
  saved locally, to preview, add to the library or download.
  Songs can also be requested from the library or online song catalog
  with Play now or Play next. A temporary request queue plays ahead of
  the remaining deck, then resumes it without changing its order.
  Catalog requests do not create library cards.
  An optional Lyrics panel shows the playing library song's lyrics in
  Japanese and romaji, kept in time with the clip, karaoke-style.
  The lyrics can also be shown on the video, karaoke-style, with a fill
  sweeping across each line as it is sung.
  Lyrics come from kara.moe first, timed per syllable (romaji only), with
  LRCLIB as the fallback for songs kara.moe lacks.
  An optional music player covers the picture with bars that move with the
  song, and on Study it plays whenever the picture is hidden.
- **Language display** - English, Romaji, and Japanese are each independently
  toggleable and can all be shown at once if desired; Furigana is a separate
  sub-toggle under Japanese (only relevant when Japanese is on). Furigana is
  auto-generated (not sourced from the API) via a Japanese morphological
  analyzer. Applies to both anime titles and song titles - song titles gain a
  native-Japanese variant sourced from lookup, alongside the anime title's
  existing English/Romaji/Native fields.
- **Japanese breakdown** - an optional (Settings toggle, off by default) second
  flip card on Study and Listen, opened with J, that breaks the native song and
  anime titles into kanji with an RTK-style keyword, component parts, readings
  and stroke count, and can show the text as Normal, all hiragana or all
  katakana. It never reveals an answer early and changes no review state.
- **Kanji Study** - shown only while the Japanese breakdown is on. Kanji from
  the breakdown can be added to a personal kanji deck and studied on `/kanji`
  with the same Leitner boxes as cards, as flashcards (kanji, recall the
  keyword, self-graded Pass/Fail) over the song the kanji was added from (random
  library clips when it has none) playing in the background. Kanji have their own schedule; cards and stats are untouched. A kanji's story can be
  written on `/kanji`; with none of your own, the top Koohii story from
  hochanh.github.io/rtk is shown as a default (fetched online, cached locally).
  Its parts can be opened to drill into their own parts, and any kanji or part
  can be looked up by character or keyword, from the bundled dictionary.
- **Playback** - "play song" plays audio only and requires a guess; "show
  video" plays from the start of the clip if a video exists.
- **Review stats** - guess-rate tracking, sliceable by artist and by anime
  title.
- **Deck export/import** - exports card metadata always. MP3/audio files can be
  bundled in the export; video files are never bundled (size). On import, any
  card missing local media can be re-linked by pulling from animethemes.moe
  when a remote reference exists.
- **Import from AniList/MyAnimeList** - enter a username (no account linking,
  no OAuth) and load that user's public Completed-status anime list. Import
  every show at once or pick from it, choosing openings, endings and inserts,
  and optionally turn the list into its own deck in My decks.
- **Guess the Anime party mode** - a separate `gaq-party` program that runs a
  host-controlled guess-the-anime game from the local library: a display
  screen for a projector or stream, and a password-locked host panel (usable
  from a phone on the same network) to pick songs, play, reveal the answer,
  and move on, plus a player page where phones join by name and buzz, type or
  pick answers, and a host scoreboard with a point value per category. Looting mode: players
  walk a shared box on their phones to collect songs, which then become the
  quiz, with bonus points for scoring on a song they collected. Team event: everyone is drawn
  into random teams for a few songs of one category, and what a team scores goes to each
  member once it is over. Finished games are saved, to look back on, play again and count
  in all-time stats. Party play never counts as a review.

- **Offline-first library** - saved metadata and local assets remain usable
  without external providers. An explicit offline mode prevents external
  requests. Discovery and metadata refresh require online mode. This does not
  mirror third-party catalogs or expand data collection.

## 4. Data - What are we storing?

- Anime and song/theme metadata (titles in EN/Romaji/JP, artist, OP/ED/insert
  info), cached locally from AniList/animethemes.moe lookups, plus season year,
  season, format, AniList score, genres, and tags, used to filter Study.
- Flashcards: link to a song/theme, local file path and/or animethemes.moe
  reference, current Leitner box/interval state (one track for
  each of anime title, song name, OP/ED number and artist; the card's own
  columns are the anime-title track), and whether
  the card is suspended, marked known, or marked audio first (and how
  Study hides its picture).
- Decks: derived groupings by Artist and by Anime Title, plus manually-created
  decks stored as their own entity with a many-to-many link to cards (a card
  can belong to zero or more manual decks). Each My decks entry
  stores what its cards are asked for, how Study plays them, and whether it
  keeps its own schedule.
- Song metadata gains a native-Japanese title field, alongside its existing
  title.
- Review history / stats: per-card pass/fail log, used to compute guess rate by
  artist and by anime title. Each logged review records which skill
  it was for, plus the track's streak and due date from before it, so the
  review can be undone.
- Kanji stories: a free-text personal mnemonic per character, independent of
  cards and review history.
- Kanji default stories: the top Koohii story fetched for a character (text,
  author), cached locally so it is fetched once; never your own story.
- Kanji cards: one row per added character with its Leitner box, streak,
  due date and the card it was added from (optional), independent of cards,
  tracks and review history.
- Song lyrics: one cached LRCLIB result per song: the chosen version's id, its
  timed and plain text, its length, a user timing offset, and when it was
  fetched. A row with no text means LRCLIB was checked and had nothing.
  Feature 131 adds the source (kara.moe or LRCLIB) and, for kara.moe, the
  karaoke id and its per-syllable timing.
- User-configured media library folder path(s).

## 5. Tech - What stack are we using?

- Nuxt (TypeScript), `nuxt-app/` as the sole application package.
- SQLite via Drizzle ORM + better-sqlite3.
- GraphQL client against AniList's public API for anime/song metadata.
- GraphQL client against animethemes.moe (https://api-docs.animethemes.moe)
  for theme (OP/ED) video/audio and metadata.
- AnisongDB (https://anisongdb.com), the public REST API behind Anime Music
  Quiz - preferred source for OP/ED metadata and clip URLs, chosen for
  latency (sub-second lookups, roughly 0.3s media TTFB against
  animethemes.moe's 1-3s). Clip files are served from AMQ's own distribution
  hosts (`naedist`/`eudist.animemusicquiz.com`), which send permissive CORS
  and support byte ranges. Unofficial and undocumented for third-party use;
  the existing stream cache and local downloads mean each file is fetched
  about once. By default it is the only allowed clip host; animethemes.moe
  clips are used only when the Clip source setting allows both or
  animethemes.moe only.
- MyAnimeList's own public list endpoint
  (`myanimelist.net/animelist/<user>/load.json?status=2`) - used only to read
  a public username's Completed anime list, since MAL's official API requires
  OAuth even for public-list reads. Feature 58 originally went through Jikan
  (https://jikan.moe), an unofficial no-key REST wrapper over the same data;
  that was dropped on 2026-09-12 once MAL started refusing Jikan's scrape with
  a permanent 504. This calls the page Jikan was scraping directly, with no
  key and no cookie.
- Japanese morphological analyzer (e.g. kuroshiro/kuromoji) for furigana
  generation.
- KANJIDIC2 and KRADFILE (Electronic Dictionary Research and Development
  Group, CC BY-SA), bundled locally for feature 109's kanji keywords, readings
  and component parts. Not Heisig's RTK keyword list, which is copyrighted.
- LRCLIB (`lrclib.net`): free, no-key lyrics API with line-timed lyrics, used
  by feature 129. Lyrics are fetched on demand and saved locally for personal
  use, never bundled with the app.
- kara.moe (Karaoke Mugen base, `kara.moe/api/karas/search` and
  `kara.moe/downloads/lyrics/<kid>.ass`): community karaoke files with
  per-syllable timing, licensed ODbL 1.0. Used by feature 131 before LRCLIB;
  fetched on demand, cached locally, never bundled.
- Local filesystem access (Node `fs`) for the user-configured media library.

## 6. Monetize - How will this make money?

Non-profit. No monetization planned.

## 7. UI/UX - How should this look and feel?

- Two themes, chosen in Settings > Appearance: Christmas (the default), party
  mode's holiday look on dark evergreen with snow, lights and candy-cane
  stripes, and Midnight, plain black and white. Party screens keep their own.
- Rounded corners on panels and controls, with full pills kept for buttons
  and badges (build 62).
- A mascot, Kai - a pink-twintailed girl in bunny-eared headphones and a
  black sailor uniform - is the app's face and shows up often: the favicon,
  Home's hero art, the rail, empty, loading, and all-caught-up states, and on
  working surfaces too, reacting on the Study player ("Ready?", a peeking
  loading bar) and the answer result (CORRECT!, WRONG..., Nice Guess!).
  Replaces build 63's mascot Temi and reverses its rule that the mascot
  stays off working surfaces (build 84).
- App layout: a persistent left rail for navigation, with content in split
  panes that use the full window width, rather than a centered single column.
  Past roughly 2560px of viewport width, the main content column caps and
  centers itself instead of continuing to stretch - full-bleed below that
  width is unchanged; the cap only prevents unbounded dead space on
  ultrawide/super-ultrawide monitors (build 57). On a phone (820px wide and
  below) the rail becomes a bottom tab bar, each page scrolls as one column,
  pop-ups open as bottom sheets, and videos play in the page rather than
  fullscreen (build 132).
- Study layout: video centered, song/title info panel on the right. Unchanged
  by build 50 - the redesign keeps this arrangement and only collapses the
  display-toggle row into a single icon strip.
- Language toggles (EN/Romaji/Japanese, with Furigana as a Japanese
  sub-toggle) and the screen's other display toggles (Hide Video, Hide
  Info, Hide Cover, Random Start, Ambient mode) render as always-visible
  inline buttons on the study screen, with an `H` hotkey and a subtle icon
  to hide/show them together when not needed. Auto Reveal sits alongside
  them as a single button opening a small popup, since it carries a mode
  choice (Video / Info / Both) and a countdown interval rather than being
  a plain on/off. Core playback/interaction
  controls (play/pause, pass/fail, scrub, volume) stay inline. The study
  screen has no fullscreen or immersive mode: build 53 tried a bottom-bar
  version, was rolled back, and `/study`'s earlier overlay (build 31) was
  removed with it. Card Preview keeps its own expand/immersive mode, which
  is where that mechanism still lives.
- Review controls follow Anki/Migaku convention: pass/fail buttons, or left
  arrow (fail) / right arrow (pass) as keyboard shortcuts. A remembered Typed
  Answers toggle on Study, off by default, replaces manual grading with an
  anime autocomplete and submission control when enabled. Suggestions support
  keyboard and mouse selection; search errors never count as wrong answers.
- Japanese text must render as real, selectable DOM text (not baked into an
  image or video) so the Migaku browser extension can attach its dictionary
  popup to it.
- Study video gets an ambient glow (YouTube Ambient Mode-style): a blurred,
  color-sampled halo behind the player while a real video frame is visible,
  off for audio-only cards or when Hide Video is active.
- The study player (and its Preview-modal equivalent) turns translucent
  and frosted automatically whenever ambient mode is on - no separate
  theme setting, since the glass look only makes sense paired with the
  ambient glow it's meant to show through.

## 8. Deployment - Where and how will this ship?

Localhost-only. A website reachable in any browser of choice as long as the
app is running on the user's own system. No remote hosting, no accounts, no
multi-device sync. Two ways to run it: the developer workflow (`bun run
dev`/`bun run preview`) for development, and a packaged standalone
executable (build 48) for end users - a self-contained per-OS/arch binary
that starts the local server and opens the browser, with no separate
Node/Bun/Nuxt install required.

The packaged build checks the project's GitHub releases for a newer version
on launch. It links to the matching download, and can install it on request:
it downloads and verifies the release, then replaces its own files on a
restart the user chooses. It never updates without being asked, the check
failing changes nothing about how the app runs, and user data is never
touched by an update.

Party mode (build 86) ships as a second packaged binary, `gaq-party`, built
alongside the SRS and sharing its user-data directory. It is the one part of
the app that listens beyond localhost: its display port binds to loopback
only, but its host control port binds to the LAN, so a phone can act as a
remote. The control port requires the host password on every route, hashes it
at rest, rate-limits login attempts, and only lets the password be first
created from the machine itself. A third, LAN player port (`4003`) serves only
the join and buzzer page; players join by name only and never receive an answer
before the reveal. The display never sees an answer before the host reveals it.
No port is meant to be exposed to the internet.

## 9. Non-Goals

Nothing was explicitly ruled out, but the following are assumed out of scope
given the "local, for myself" framing, and should be confirmed/revisited if
priorities change:

- Cloud sync or multi-device support
- Accounts/auth for multiple users sharing one instance (party mode's single
  host password guards the host panel; it is not a user account)
- A mobile app
- Any AMQ game mode beyond flashcard review and host-run party mode

## Notes

`nuxt-module/` was scaffolded during initial Blueprint setup as a possible
reusable module but was removed once the plan confirmed this is a single local
app; `nuxt-app/` is the only package going forward.
