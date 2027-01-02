# Build Plan

> One of the two planning docs you provide. Write it directly, develop it through
> any AI conversation, or optionally run `/discovery`. Keep the items high-level
> even when `project-plan.md` is detailed; later `/feature` specs hold the depth
> for each build item.

The features that make up this project, high level and in rough build order, one
line each, no detail (that comes per feature). Rough is fine at first, but before
`/overview` runs this file should be shaped into a checkbox list the build loop
can track.

Keep it as a checklist. Run `/feature` with no number to spec the **next
unchecked** item, or `/feature 3` / `/feature "login"` to pick a specific one.
Completed features get checked off here, so the build plan doubles as your
progress tracker. A big item gets split into sub-items (4a, 4b, etc.) when you
spec it.

## Continuing after the initial build

This is a living roadmap, not a plan that freezes when the first release is
done. Keep completed items checked, then append new unchecked features as the
project grows. Optional milestone headings such as `## MVP` and `## Post-MVP`
keep a longer plan readable without changing how `/feature` finds the next
unchecked item.

Do not renumber completed features because their archived specs refer back to
those numbers. Continue with the next unused number. If a new feature materially
changes the product direction, users, data, stack, monetization, UI/UX, or
deployment, update the relevant part of `project-plan.md` too. Then re-run
`/overview` before spec'ing the feature.

You can edit this file directly or ask the AI to start a new feature by name. If
`/feature "team workspaces"` does not match an existing item, it will propose the
new build-plan line and any necessary project-plan changes, wait for approval,
refresh the overview, and then write the feature spec.

Scaffolding the app (create-next-app, etc.) and prototyping the look are
pre-build steps, not features (see the README), so don't list them here. Start
with your first real slice of functionality.

A common order that works well: build the core UI with placeholder data first,
then wire up data, auth, and integrations. Add deployment readiness only when
the app is worth shipping or a provider config change is part of the work. Adapt
it to your project.

## Format

Use checkboxes. Each item should be a feature-sized outcome, not a loose task or
a whole product area.

These examples are fenced so they are never mistaken for real items in this
plan. The real checklist starts at `## MVP` below.

Good:

```markdown
- [ ] 1. **Skill submission** - upload a skill package and save its metadata
- [ ] 2. **Validation result** - run checks and show pass/fail status for a skill
- [ ] 3. **Directory listing** - browse and filter published skills
- [ ] 4. **Deployment readiness** - configure Render or Vercel and verify the
  production build
```

Avoid:

```markdown
- Upload stuff
- Database
- Make it look nice
- Auth, billing, dashboard, validation, and deploy
```

If your first pass is just rough bullets, that is okay. Run `/overview` after
filling both planning docs; it will flag plan-shape problems and can propose a
cleaned-up checkbox version before generating the project overview.

## MVP

- [x] 1. **Data layer** - SQLite schema (Drizzle ORM) for anime, songs/themes,
  cards, decks, and review history.
- [x] 2. **Media library settings** - configure one or more local/external
  folders the app references for clip files.
- [x] 3. **Anime & song lookup** - search AniList and animethemes.moe and pull
  metadata (EN/Romaji/JP titles, artist, available OP/ED themes) for a chosen
  anime.
- [x] 4. **Flashcard CRUD** - create, edit, and delete cards from looked-up
  song data; attach a local file and/or an animethemes.moe reference.
- [x] 5. **Decks by Artist/Title** - automatic grouping of cards into Artist
  and Anime-Title decks.
- [x] 6. **Study session** - Leitner-box scheduled review queue, video/audio
  playback, pass/fail (left/right arrow) controls, language toggle display
  with auto-generated furigana.
  - [x] 6a. **Leitner queue + review API** - scheduling logic (box/interval
    rules), next-due-card query (deck-scoped or all decks), and the
    endpoint that records a pass/fail and advances the card.
  - [x] 6b. **Study session UI** - the actual session screen: card display,
    video/audio playback (quiz type derived from attached sources),
    left/right arrow pass/fail controls, looping through the queue,
    deck-scoped or all-decks entry points.
  - [x] 6c. **Language display toggles** - independently toggleable
    English/Romaji/Japanese+Furigana display on the study screen; adds a
    Japanese morphological analyzer dependency for furigana generation.
- [x] 7. **Review stats** - guess-rate tracking, sliceable by artist and by
  anime title.
- [x] 8. **Downloadable options for Cards** - download from animethemes.moe as
  an option when editing or creating a card.
- [x] 9. **Deck export/import** - bundle metadata always and audio optionally
  (never video); re-link missing local media from animethemes.moe on import
  when available.
- [x] 10. **Study session display toggles** - session-only Hide Video, Hide
  Info, and Start at random times (except the last 15 seconds) toggles for
  the study screen.
- [x] 11. **Card preview** - a preview panel per card in card management
  showing playback (video/audio, scrub) and the same title/artist/anime
  info a study card shows, to verify a card works without starting a full
  study session.
- [x] 12. **Anime cover art** - fetch and store each anime's AniList cover
  image, and display it in card/deck browsing so anime are visually
  recognizable.

## Post-MVP

- [x] 13. **Manual decks + library view** - create/rename/delete named decks
  and assign cards to any number of them (many-to-many, flat - no nesting);
  browse decks in a library view groupable by Created (manual), Artist, or
  Anime.
  - [x] 13a. **Deck CRUD** - the `Deck` table; create/rename/delete; a third
    "Created" option on the existing `/decks` toggle (list + an empty
    detail view - no card assignment yet).
  - [x] 13b. **Card assignment** - the `DeckCard` join table and UI to add or
    remove a card from any number of manual decks, populating 13a's decks.
- [x] 14. **Ambient video glow on Study** - a soft, blurred, color-sampled
  glow behind the video player on /study (à la YouTube's Ambient Mode),
  active only while a real video frame is showing (not audio-only, not
  Hide Video).
- [x] 15. **Home page + navigation bar** - a `/` launcher hub (links to
  Study, Cards, Decks, Stats, Settings - no live data) plus a persistent top
  nav bar, via a shared Nuxt layout, present on every page.
- [x] 16. **Edit card metadata from Preview** - the Preview modal gains an
  edit mode for song title, theme slot (validated against the existing
  `(animeId, themeSlot)` uniqueness), local file paths, and artist - with a
  choice at edit time to either rename the artist globally (affects every
  card built from any song by that artist, since Artist is a shared table)
  or reassign the song to a different/new artist (get-or-create, only
  affects this song).
- [x] 17. **Delete card cleans up orphaned files** - deleting a card
  auto-deletes its local video/audio files, skipping any file path still
  referenced by another card.
- ~~18. **Per-scope quiz-mode preference**~~ - abandoned 2026-08-29. Built,
  then rolled back the same day (`forcedMode` let quiz mode change after
  playback started, causing overlapping audio - a targeted fix didn't
  resolve it), and now dropped from the roadmap entirely rather than
  redesigned. Not a build target; number retired, not reused. See
  `blueprint/history/rollbacks/2026-08-29-18-per-scope-quiz-mode-preference.md`.
- [x] 19. **Library scale-up: pagination + search**
  - [x] 19a. **Pagination** - numbered pages, ~25/page, applied to the
    top-level `/cards` list, top-level `/decks` list, and the card list
    inside a deck's detail view.
  - [x] 19b. **Global search** - an autocomplete dropdown in the persistent
    nav bar, searching across cards/decks/anime/artists, jumping straight to
    a result on selection.
- [x] 20. **Preview expand + ambient mode** - `CardPreviewModal` gains an
  expand button that grows the modal to fill the viewport (in-page overlay,
  not the native Fullscreen API) and, independently, a minimal ambient-mode
  toggle reusing `StudyMediaPlayer`'s existing `ambient` prop - not the full
  `StudyDisplayToggles` bar. The ambient choice defaults off but persists
  across Preview opens (localStorage), the first persisted UI preference in
  the app - everywhere else (Study's toggles) resets every session.
- [x] 21. **Video volume slider** - a volume control in `StudyMediaPlayer`,
  covering both `/study` and `CardPreviewModal` since both share that
  component. The chosen level persists across sessions (localStorage), unlike
  Study's other session-only display toggles.
- [x] 22. **Preview on deck detail card rows** - add a per-row Preview
  button to a deck's detail card list (Artist/Anime/Created), reusing the
  existing `CardPreviewModal` from `/cards` unchanged.
- [x] 23. **Expand toggle on /study's player** - a viewport-filling expand
  control for `/study`'s own video/audio player, separate from Preview's
  own expand (feature 20) since `/study`'s layout (video + side info panel
  + pass/fail controls) needs its own expand design.
- [x] 24. **Glass surface, automatic with ambient mode** - `/study`'s
  player and `CardPreviewModal`'s panel turn translucent and frosted
  (`backdrop-filter` blur) automatically whenever that surface's own
  ambient-mode toggle is on - no separate theme setting. Redirected from
  an initial standalone Theme picker design in `/settings`, which shipped
  working but read as pointless since most of the app barely visibly
  reacted to it.
- ~~25. **Standalone desktop packaging**~~ - abandoned 2026-08-30. Never
  started; dropped from the roadmap by user decision before any code was
  written, so there is nothing to roll back. Not a build target; number
  retired, not reused.
- [x] 26. **Global search: find + add shows** - the nav search bar also
  surfaces AniList results when local results don't cover the query, with
  an inline "Add" action that reuses the existing `/cards/new` lookup/import
  flow rather than duplicating it.
- [x] 27. **Explicit "Clear local file" action on cards** - a one-click
  button next to a card's local video/audio path (in both `/cards`' row
  edit and `CardPreviewModal`'s edit mode) that deletes the referenced file
  from disk (reusing feature 17's cleanup logic) and blanks the field,
  instead of relying on manually clearing the text input to the same effect.
- [x] 28. **Add existing cards to a deck from the deck page** - manual
  decks only (artist/anime decks are derived, not stored, so there is
  nothing to add to). A control on a manual deck's detail view to
  search/pick existing cards and attach them - the same action as `/cards`'
  "Decks" checkbox panel, initiated from the other direction.
- [x] 29. **Stats refresh + clear** - a manual refresh action on `/stats`,
  plus a destructive "clear" action that deletes `ReviewLog` history only
  (stats reset to zero; card box levels and due dates are untouched).
- [x] 30. **Native Japanese song titles + split Furigana toggle** - add a
  native-Japanese title field to `Song` (alongside the anime title fields
  that already exist), shown on Study/Preview. Split the current single
  "JP + Furigana" toggle into an independent Japanese toggle plus a
  Furigana sub-toggle, applying to both anime and song titles.
- [x] 31. **Immersive expanded study mode** - replaces the retired
  settings-panel idea. An `E` hotkey toggles an immersive expanded mode
  that overlays all card info (everything currently on the side info
  card - titles, artist, language toggles) directly on the video instead
  of beside it, with Pass/Fail also part of the overlay; unlike today's
  expand toggle, staying immersive carries across moving to the next card
  rather than resetting per card.
- ~~32. **Study playback-mode option**~~ - abandoned 2026-08-30. Never
  merged; dropped by user decision mid-build (spec'd and partially
  implemented, then discarded before any commit landed on master, so there
  is nothing to roll back). Not a build target; number retired, not
  reused. Original scope: in the immersive overlay from feature 31, a
  session-only choice (not persisted per scope, unlike the abandoned
  feature 18) between Audio-only / Video-only / Any (locals preferred).
- [x] 33. **Add new anime cards from a deck page** - a manual deck's detail
  view gains a way to look up and import a new anime/card via AniList (the
  same lookup/import flow as `/cards/new`), auto-attaching the created card
  to that deck - complementing feature 28's "add existing cards" search,
  not replacing it.
- [x] 34. **Deck assignment from card edit / Preview edit** - editing a
  card - either `/cards`' row edit or `CardPreviewModal`'s edit mode
  (feature 16) - gains the same "assign to any number of manual decks"
  checkbox panel `/cards` already has as its own separate "Decks" action
  (feature 13b), so deck membership can be managed right from the edit
  flow instead of only through that standalone panel.
- [x] 35. **Library search + infinite scroll** - per-page search/filter plus
  scroll-triggered loading, replacing feature 19a's numbered pagination, one
  list surface at a time.
  - [x] 35a. **Cards library search + infinite scroll** - a search box on
    `/cards` narrows the list by song/artist/anime title; its numbered
    `Pager` is replaced by "load more as you scroll."
  - [x] 35b. **Decks library search + infinite scroll** - the same two
    changes (search box + infinite scroll) applied to `/decks`' top-level
    list (Artist/Anime/Created).
  - [x] 35c. **Deck detail search + infinite scroll** - the same two
    changes applied to the card list inside a selected manual/artist/anime
    deck's detail view.
- [x] 36. **Unify Preview's expand mode with Study's immersive overlay** -
  `CardPreviewModal`'s own separate expand mechanism (feature 20 - grows
  the whole modal panel, video and info stacked, scrollable) is replaced
  by reusing `StudyMediaPlayer`'s existing immersive/overlay mechanism
  (feature 31 - info card over the video, `E` hotkey), so Preview and
  `/study` share one expand implementation instead of two
  independently-evolved ones. No Pass/Fail overlay in Preview (no
  quiz/review state there).
- [x] 37. **Bulk artist import** - a "search by artist" mode on `/cards/new`
  (alongside the existing anime search) that pulls in an artist's entire
  animethemes.moe catalog across every anime they have themes in, instead of
  one anime at a time.
  - [x] 37a. **Artist search + theme resolution** - find an artist on
    animethemes.moe by name, resolve every anime they have themes in via
    AniList (reusing the existing per-anime `upsertAnime`/`upsertSong`
    pipeline, looped across all of that artist's anime), and show a preview
    list of every song/theme found. No cards created yet.
  - [x] 37b. **Bulk card creation + download** - "Add all" (and per-row
    "Add") on that preview list creates a `Card` per selected theme, plus a
    bulk "download all" option reusing feature 8's existing download
    machinery.
- [x] 38. **Auto-reveal timer for Hide Info** - when Hide Info is on, an
  optional persisted "Auto Reveal" toggle blurs each new card's info as
  usual but automatically reveals it after a short, visibly counting-down
  timer - re-arming on every new card (including after pass/fail), not just
  once per session.
- [x] 39. **Search-by-song mode on Add card** - a third search mode alongside
  anime and artist that finds a card directly by song/theme title via
  animethemes.moe's global song search, resolving the chosen result into
  Anime/Artist/Song rows only on click. Built ad hoc in chat (2026-08-31)
  rather than through `/feature`, and added to this plan retroactively on
  2026-09-02 so the checklist matches what shipped.
- [x] 40. **"Cards left" counter on Study** - a live count of due cards
  remaining in the active study scope, next to the existing "Card N this
  session" counter. Built ad hoc in chat (2026-08-31) rather than through
  `/feature`, and added to this plan retroactively on 2026-09-02.
- [x] 41. **Configurable local cache for streamed clips** - a size-capped
  local disk cache (default 1GB, adjustable in Settings) for remote
  animethemes.moe video/audio clips played directly from the CDN, so a clip
  that's been played before (a failed card in particular keeps resurfacing)
  serves from local disk instead of re-fetching from the remote CDN every
  time. Evicts least-recently-used entries once full. Also prefetches in the
  background: a card's own clip as soon as it's loaded, plus (in Study) the
  next 2 upcoming due cards in the queue, so clips are typically already
  cached by the time the user actually reaches them. Local-file cards are
  unaffected (already local).
- [x] 42. **Download fallback when playback fails** - when a card's
  video/audio clip fails to load during Study or Preview, show a "Download
  video" / "Download audio" option (for whichever remote source exists and
  isn't already local) right on the error state, reusing the existing
  per-card download action (feature 8) instead of leaving a dead-end error
  message.
- [x] 43. **Playback mode setting (Auto / Audio only)** - a persistent
  Settings option that governs both what plays and what the local stream
  cache fetches. Auto (default) keeps today's behavior (video when
  available, else audio). Audio only forces every card to play audio-only
  regardless of a local/remote video source, and stops feature 41's cache
  from prefetching or storing video going forward - trading video playback
  for meaningfully lower local storage/bandwidth use. Takes effect from the
  next card presented, never mid-playback of the current one - the exact
  reactive-swap mechanism that caused feature 18's double-audio bug and its
  rollback.
- [x] 44. **Cover image for audio-mode cards, with a Hide Cover toggle** -
  when a card has no video playing this session (naturally audio-only, or
  the Audio Only setting), show the anime's cover image where video
  normally shows, with the ambient glow sampling its colors instead of
  turning off. A new session-only "Hide Cover" toggle (like Hide Info) can
  turn it off, defaulting to shown. The Hide Video toggle on an otherwise
  video-capable card is unaffected - it keeps today's plain veil.
- [x] 45. **Audio visualizer overlay on the spinning record** - when a card
  shows its cover art (feature 44), overlay a transparent, real-time
  frequency visualizer around the spinning record, reactive to actual audio
  playback via the Web Audio API - replacing the "Listening.../Paused"
  feedback that already disappears in cover-art mode.
- [x] 46. **Auto Reveal modes + settings popup** - replace the single Auto
  Reveal on/off toggle with a Video / Info / Both mode choice, moved into a
  small settings popup (alongside its interval) instead of extra buttons in
  the display-toggles row. Turning on a mode forces its target Hide
  toggle(s) on immediately and again at the start of every new card,
  overriding any manual Hide Video/Hide Info/Hide Cover change made
  mid-card; switching mode or turning Auto Reveal off reverts whichever
  toggle(s) it had forced back off.
- [x] 47. **Artist search + categorized results in global search** - the
  nav search bar adds two live-search categories alongside today's local
  "Cards" matches: "Artists" (animethemes.moe artist search, jumps to that
  artist's resolved catalog on `/cards/new`) and "Anime" (today's "Add a
  show" AniList lookup, relabeled and always shown rather than gated
  behind Cards being empty). Local Cards matching is untouched.
- [x] 48. **Standalone platform-agnostic packaging** - a self-contained
  executable per OS/arch (Windows, macOS x64/arm64, Linux) built via `bun
  build --compile`, bundling the Nitro server and opening the user's
  default browser on launch. Relocates the SQLite DB to an OS-appropriate
  user-data directory so the app runs without a separate Node/Bun/Nuxt
  install. Revisits the idea previously scoped as feature 25 ("Standalone
  desktop packaging"), abandoned 2026-08-30 before any code was written;
  this is a new feature, not a reuse of that retired number.
  - [x] 48a. **User-data-directory storage relocation** - make the SQLite
    DB path (`server/db/client.ts`'s `DB_PATH`) environment-aware: an
    optional `GAQ_SRS_DATA_DIR` env var overrides today's project-relative
    `.data/gaq-srs.db` default. `MediaLibrarySettings` (library paths,
    default download folder, stream cache) lives in that same DB and
    relocates automatically with it - no separate change needed. No OS
    detection or launcher yet; testable entirely within the dev workflow
    by setting the env var by hand.
  - [x] 48b. **Launcher entrypoint + single-platform compile proof** - a
    new entrypoint that computes the OS-appropriate user-data directory
    (Windows/macOS/Linux), sets `GAQ_SRS_DATA_DIR` from it, starts the
    built Nitro server, and opens the user's default browser once it's
    listening. Compiled via `bun build --compile` for the current dev
    machine's OS/arch only, proving the mechanism end to end (including
    `better-sqlite3`'s native addon and the migrations folder actually
    working from a compiled binary) before multiplying it across targets.
  - [x] 48c. **Full OS/arch build matrix** - extends 48b's proven compile
    step to every target (Windows, macOS x64/arm64, Linux) with a build
    script and documented release process. Code-signing/notarization
    (macOS Gatekeeper, Windows SmartScreen) is out of scope - unsigned
    binaries will show an OS security warning on first run.
- [x] 49. **Unify card search with Add Card** - `/cards`' own search (feature
  35a, already matching song/artist/anime-title) becomes the one surface for
  finding an existing card or adding a new one, replacing three separate
  entry points (NavBar's dropdown, the deck-detail add flow, and the
  standalone `/cards/new` page) with one. Local matches are always shown
  first; Artist/Anime/Song add-candidates run in parallel alongside them
  (ordering only, not gated on local being empty - keeps feature 47's
  already-parallel approach rather than reintroducing the older gated
  behavior). Built additively in phases: `/cards/new` and every existing
  entry point to it stay untouched until the new surface is proven, then a
  final sub-feature retires the page and rewires callers.
  - [x] 49a. **Anime + Song add-candidates on /cards** - extends `/cards`'
    search to also run the AniList anime lookup and the animethemes song
    lookup in parallel with the existing local search, rendered as two
    groups below local matches. Anime results expand inline into a
    theme-picker (per-theme "Add", reusing `/api/lookup/import` +
    `POST /api/cards`, same as `/cards/new`'s anime mode today). Song
    results add in one click (`/api/lookup/song-search` +
    `/api/lookup/song-import`, same as `/cards/new`'s song mode today).
  - [x] 49b. **Artist add-candidates + bulk preview modal** - adds the third
    group, backed by `/api/lookup/artist-search`; picking a result resolves
    the artist's full catalog (`/api/lookup/artist-import`) into a modal
    (generalizing the `DeckAddAnimeModal` pattern from feature 33, but for
    an artist's multiple anime and not deck-scoped) with per-theme "Add",
    "Add all", and "Download all" - the same bulk actions `/cards/new`'s
    artist mode has today.
  - [x] 49c. **Retire /cards/new** - once 49a/49b are in place, deletes the
    `/cards/new` page and rewires its six existing entry points (NavBar's
    three query-param navigations, `/cards`' header and empty-state links,
    and the empty-state links on `/stats` and `/decks`) to the unified
    `/cards` search instead.

- [x] 50. **Visual redesign (Akiba Neon)** - move off the current vertical
  single-column layout to a rail nav with split panes, and retheme from the
  purple/rounded look to the canvas's blue-black + sakura + cyan with tight
  radii. The design reference is
  `blueprint/reference/design_handoff_anisong_srs_redesign/Redesign.dc.html`
  (see that folder's `README.md` for how to use it, plus an open decision on
  Study's fullscreen/ambient overlay unrelated to any single sub-feature
  here). Direction 1A was chosen over the alternative 1B "Jukebox"
  study-screen take. Added 2026-09-02; the design reference was replaced
  2026-09-03 (the original single-canvas decode, `akiba-neon-canvas.html`,
  is superseded and removed - this folder covers every screen it did, plus
  more).
  - [x] 50a. **Theme tokens + app shell** - port the palette, type and radii
    into `main.css`, and build the rail nav plus shared chrome. Every later
    sub-feature builds on this, so it goes first.
  - [x] 50b. **Study screen** - 1A's treatment: keeps today's player + side
    info panel, collapses the display-toggle row into one icon strip.
  - [x] 50c. **Cards** - dense table + inspector rail, row actions demoted.
    Carries an open decision: 1A draws Add card as a standalone page with
    Anime/Artist/Song tabs, which is the architecture feature 49 deleted.
    Prefer restyling feature 49's unified `/cards` search with 1A's
    split-pane layout; reinstating a separate page is a deliberate partial
    reversal of 49 and needs to be chosen, not defaulted into.
  - [x] 50d. **Decks** - poster grid, covers carrying the layout.
  - [x] 50e. **Stats** - dashboard with KPI tiles and a reviews/pass-rate
    chart.
  - [x] 50f. **Home** - dashboard replacing the five link cards.
  - [x] 50g. **Settings** - section rail + two columns.
  - [x] 50h. **Narrow-window pass** - rail collapses to icons, split panes
    stack, tables drop columns.

- [x] 51. **Previous card navigation in Study** - lets you step back to a
  previously presented card in the current session to review it again,
  view-only (does not re-submit a review or change its Leitner box/interval)
  - alongside today's forward-only due-card queue.
- [x] 52. **Study session log** - a visible list of cards presented so far
  in the current session (song/artist/anime, pass/fail result), likely the
  surface "Previous" navigation (51) steps back through.
- ~~53. **Immersive study mode: bottom bar layout**~~ - abandoned
  2026-09-18. Built 2026-09-03 (the `#2b` "Bottom bar" candidate from
  `blueprint/reference/design_handoff_anisong_srs_redesign/Redesign.dc.html`,
  replacing feature 31's overlay-style immersive mode), then rolled back
  the same day; see
  `blueprint/history/rollbacks/2026-09-03-53-immersive-study-bottom-bar.md`.
  A follow-on fix then removed `/study`'s immersive and expand modes
  entirely rather than restoring feature 31's overlay - the mechanism
  survives only in `CardPreviewModal` (reached from `/cards` and
  `/decks`). Dropped from the roadmap entirely rather than redesigned a
  third time. Not a build target; number retired, not reused, joining
  18/25/32.
- [x] 54. **Update checker** - stamps a real version into the app and the
  packaged build (nothing carries one today), then checks the GitHub
  releases API on launch for a newer tag and surfaces an "update available"
  notice with a link to the release page. Cached and fail-quiet: a rate
  limit, an offline machine, or a GitHub outage leaves the app working
  exactly as it does now, with no error surfaced. Does not download or
  replace the running binary - a build is an executable plus three sibling
  folders, and Windows cannot overwrite a running .exe while macOS needs
  re-signing after a swap, so self-replacement is a separate feature if it
  is ever wanted.
- [x] 55. **Bulk add-all + download-all parity for anime search results** -
  the Anime add-candidate group on `/cards` gains the same bulk actions the
  Artist group already has (feature 49b): an "Add all" button that adds
  every theme for the expanded anime in one action, and a "Download all"
  button that downloads every added card's remaining source. Also extends
  both groups' "Download all" to cover audio as well as video - today it's
  video-only even for artists.
- [x] 56. **Card notes (Migaku-style memory notes)** - a free-text notes
  field per card, editable from the existing Edit surfaces
  (`CardPreviewModal`, `/study`'s `StudyCardEditPanel`, and `/cards`'
  inspector edit form), shown in `StudyInfoPanel` during Study and Preview
  as a personal mnemonic aid (subject to the same Hide Info blur as the
  rest of the panel).
- [x] 57. **Ultrawide/large-screen layout cap** - past roughly 2560px of
  viewport width, aspect-locked and fixed-width surfaces (Study's video
  pane, its 480px info column) grow into unbounded dead space instead of
  more usable layout. Caps and centers the app's main content column above
  that width; every screen's existing full-bleed look stays completely
  unchanged below it.
- [x] 58. **Import from AniList/MyAnimeList (Completed list)** - enter a
  username; fetches the public Completed-status anime list from AniList
  and/or MyAnimeList (via the unofficial Jikan API, since MAL's official
  API requires OAuth even for public-list reads) and surfaces each anime as
  a browsable add-candidate (title, cover, already-added check) in the same
  picking flow as the existing Anime search group on `/cards` - no
  automatic bulk card creation, no OAuth, no stored account link.
- [x] 59. **Auto Download setting** - a persistent Settings toggle (default
  off) that, while a card is loaded in Study or Preview, automatically
  downloads its clip into the local media library - video when Playback
  mode (feature 43) is Auto and the card has a video source, audio
  otherwise - instead of relying on the manual per-card Download button or
  feature 41's streamed/cached playback. A no-op, with no error surfaced,
  when no default download folder is configured or the card already has a
  local file for the chosen kind.
- [x] 60. **AnisongDB as the primary lookup and media source** - adding a
  card and first-playing a clip are slow because animethemes.moe answers
  with 1-3s media TTFB and roughly 0.75s GraphQL search. Adds AnisongDB
  (https://anisongdb.com, the public API behind Anime Music Quiz) as the
  preferred source for OP/ED metadata and clip URLs, keeping
  animethemes.moe as the fallback for anything it does not cover. Every
  AnisongDB entry carries a `linked_ids.anilist`, so it maps onto the
  existing AniList-keyed schema with no new ID system. No new setting: the
  preference is automatic, with silent fallback.
  - [x] 60a. **AnisongDB client + anime theme import** - the API client,
    theme-slot mapping, the media host allowlist for AMQ's distribution
    servers, and `/api/lookup/import` preferring AnisongDB themes.
  - [x] 60b. **Song and artist search** - repoints
    `/api/lookup/song-search`, `/api/lookup/artist-search`, and
    `/api/lookup/artist-import` at AnisongDB with the same fallback.
  - [x] 60c. **Re-source existing remote-only cards** - a Settings action
    that re-resolves cards still holding animethemes.moe URLs and no local
    file, swapping in the faster host where a confident match exists.
- [x] 61. **Card deletion and bulk delete** - multi-select on `/cards` with
  select-all, a bulk Delete action and a Delete-all-matching action, both
  behind a confirm, plus a Delete action on `/decks` detail rows. Deleting
  also clears the card's cached stream files, which today outlive the card
  they were fetched for. Orphaned `Song`/`Artist`/`Anime` rows are
  deliberately kept as a local metadata cache, so re-adding an anime later
  does not pay for a fresh AniList/AnisongDB lookup.
  - [x] 61a. **Stream-cache cleanup + bulk delete endpoint** - extend
    `deleteCard()` to remove the card's cached stream files alongside the
    local files it already cleans up, and add a batched delete accepting
    many ids in one request.
  - [x] 61b. **Multi-select + bulk delete UI on /cards** - per-row
    checkboxes, a select-all control, a selection action bar, and a
    two-step confirm.
  - [x] 61c. **Delete-all-matching + deck-detail parity** - delete every
    card matching the active search, and a Delete action on `/decks`
    detail rows.
- [x] 62. **Cute/moe soft retheme** - replace Akiba Neon's harsh arcade look
  with a cute, moe, lo-fi one: gruvbox-inspired soft dark palette (warm
  charcoal ground, cream text, muted pastel accents), playful handwritten
  Japanese-capable fonts, and rounder corners. Returns to the cute/moe
  direction build 50 moved away from, now prioritized over the Akihabara
  arcade style. A retheme only - no data model, route, layout, or behaviour
  changes apart from removing the rail's logo tile. The look is locked first in a design mockup saved under
  `blueprint/reference/`, then ported.
  - [x] 62a. **Palette, fonts, and radii tokens** - port the approved
    mockup's colors (including glow, glass, and shadow tokens), fonts, and
    radii into `main.css` and the Google Fonts link, retheming every
    token-driven surface at once, and removes the rail's logo tile.
  - [x] 62b. **Hard-coded color sweep + contrast pass** - replace the literal
    colors still inside components (modal backdrops, the player's error and
    loading veils, the visualizer ring stroke, the record texture) with
    tokens, then check text, badges, focus rings, active tabs, and
    pass/fail on every screen for legibility on the new ground.
- [x] 63. **Mascot (Temi)** - add the app's mascot, Temi (a pink-twintailed
  girl in headphones at a quiz-buzzer desk), as optimized image assets: a
  face-crop favicon and touch icon, the hero art on Home, and a small
  companion on the "all caught up" and empty-library states. Source image
  saved under `blueprint/reference/mascot/`. No data, route, or behaviour
  changes.
- [x] 64. **Clip source setting** - a persistent Settings choice in the
  Playback section for where clip files (video/audio) may come from:
  AnisongDB only (default), Both (AnisongDB preferred, animethemes.moe as
  fallback, today's behaviour), or animethemes.moe only. It governs clip
  URLs only; animethemes.moe metadata (native song titles, theme ids) is
  still used in every mode. Applied where clip URLs are chosen (anime,
  song, and artist import, deck import) and enforced where they are fetched
  (stream, prefetch, download), so a card holding a URL from an excluded
  host never streams or downloads from it. Revises feature 60's "no new
  setting" decision: clips were still reaching animethemes.moe through
  60a's per-kind and unmatched-theme fallbacks.
  - [x] 64a. **Setting + fetch-time enforcement** - the stored setting and
    its Settings control, and `/api/media/stream`, `/api/media/prefetch`,
    and `/api/cards/download` refusing a URL whose host the setting
    excludes.
  - [x] 64b. **Import-time clip filtering** - anime, song, and artist
    import and deck import keep only allowed clip URLs; a theme left with no
    allowed clip still shows in results, disabled, with a note saying why.
  - [x] 64c. **Existing cards under a narrower setting** - Study and
    Preview skip a blocked URL (playing the other kind when it is allowed),
    a card with nothing allowed shows the existing error state with a hint
    pointing at the 60c re-source action, and that action honours the
    setting. Stored URLs are never deleted.

- [x] 65. **Typed anime answers on Study** - optional, remembered answer mode
  with online anime autocomplete, automatic Pass/Fail grading, an explicit
  answer-result/continue phase, and session score/combo feedback. Suggestions
  include anime outside the local library; submitted answers leave the song
  playing until the user continues.
- [x] 66. **Multi-category typed answers** - extend Typed Answers (feature 65)
  with an optional sub-menu of additional guessable categories beyond the
  anime title, each scored independently as bonus points on top of the
  existing anime-guess score/combo. Anime name stays on by default and
  cannot be turned off; Song name and Opening/Ending number are off by
  default and independently toggleable. Only the anime-name result still
  drives the card's SRS pass/fail; bonus categories never change scheduling
  or accuracy stats, only add optional bonus points.
  - [x] 66a. **Category settings menu + Opening/Ending number category** - a
    settings popup (mirroring Auto Reveal's) to toggle Song name and
    Opening/Ending number on/off, remembered like the Typed Answers
    preference; adds the Opening/Ending category itself, a compact
    Opening/Ending + number picker graded against the card's exact theme
    slot, shown as its own correct/wrong row in the result panel with flat
    bonus points added to the session score. With every extra category off
    (today's default), Study behaves byte-for-byte like it does now.
  - [x] 66b. **Song name category** - adds the Song name category: a
    redacted song search-as-you-type (title/artist shown, anime identity
    withheld to avoid spoiling the anime guess) graded by exact song-title
    match against the card, reusing 66a's settings menu, shared submit
    flow, and bonus-scoring framework.
- [x] 67. **Dynamic scoring feedback on Study** - make typed-answer scoring
  feel energetic and arcade-like instead of a static number in the header.
  A "+N" score burst animates over the player where the answer was given and
  flies toward the session score chip before fading; the chip's own total
  counts up to its new value with a pulse; a growing combo gets escalating
  emphasis; and each bonus category's points pop in staggered rather than all
  appearing at once in the result panel. Presentation only - no change to
  point values, grading, SRS scheduling, or any stored shape, and every
  animation is suppressed under `prefers-reduced-motion`.
- [x] 68. **Deeper review stats** - turn `/stats` from three KPI tiles, one
  chart, and a breakdown list into a real analytics page, using only data
  already on disk: `review_log`'s `boxBefore`/`boxAfter` and the clock time
  of `reviewedAt`, plus `card`'s `box`/`streak`/`nextReviewAt`, none of
  which the stats queries read today. Sectioned single page in the existing
  panel styling, every stat retroactive over the full review history. No
  schema change, no new logging, and no change to what Study records.
  Deliberately goes deeper than Home's "Last 30 days" and "Weakest decks"
  panels rather than restating them.
  - [x] 68a. **Collection health + review forecast** - a box 1-5
    distribution (showing box 1's streak-to-graduate progress, since
    `boxOneStreakRequired` means box 1 is a multi-pass stage, not one
    step), percent mature, a never-reviewed count, and a due-cards
    forecast for today, the next 7 days, and the next 30.
  - [x] 68b. **Retention by box + trends** - pass rate per `boxBefore` (is
    box 5 actually holding?), a 7-day rolling average on the existing
    reviews chart, a week-over-week pass-rate delta, most-improved and
    most-declined decks by recent-versus-older rate, and an OP versus ED
    split by `themeSlot`.
  - [x] 68c. **Activity heatmap + records** - a calendar heatmap of review
    volume, hour-of-day and weekday performance read from `reviewedAt`'s
    time component, and a records panel: longest streak ever (today's KPI
    only shows the current one), best single day, and total days studied.
  - [x] 68d. **Leeches and trouble cards** - the cards actually costing
    you: worst by fail count, current fail streak, and a separate
    never-passed list, each row opening the existing `CardPreviewModal` so
    a problem card can be acted on without leaving the page.
- [x] 69. **Homepage study activity heatmap** - add a GitHub-contribution-style
  calendar heatmap to Home's dashboard, showing cards studied (review count)
  per day over roughly the past year, colored by relative intensity, with a
  hover tooltip giving the exact date and count. Purely additive next to the
  existing "Last 30 days" panel - no changes to what Study or the review log
  record, no schema change; reads the same `reviewedAt` data the existing
  timeline chart already reads.
- [x] 70. **Filter cards without an AnimeThemes.moe match** - identify and
  clean up cards whose theme was only ever resolved via AnisongDB, without
  changing which host serves any card's clip (Clip source, feature 64, is
  untouched).
  - [x] 70a. **Library filter + bulk cleanup** - a toggle on `/cards` that
    narrows the list - and its "Delete all N matching" bulk action - to
    cards whose song has no AnimeThemes.moe match, reusing feature 61's
    bulk-delete machinery.
  - [x] 70b. **Import-time gate** - an AnisongDB-only result in the
    Anime/Song/Artist add-candidate search shows disabled with a note
    explaining why, mirroring feature 64b's pattern, instead of being
    addable like normal.
- [x] 71. **Per-deck grading criteria** - let a manual deck declare what its
  cards are graded on - the anime title (today's behaviour, and the default),
  the song name, or both - and give each criterion its own Leitner scheduling
  track, so the same card can sit in one deck you drill for titles and another
  you drill for song names without either deck's pass/fail moving the other's
  interval. Artist and Anime decks are query-time groupings with nowhere to
  store a setting, so this is manual-deck-only; every existing deck keeps
  grading by title and keeps the exact scheduling state it has now.
  - [x] 71a. **Criterion-keyed scheduling tracks** - the schema and server
    plumbing, with no way to set a criterion yet, so the app behaves exactly
    as it does today. A `gradingCriterion` on `deck`; a `card_track` table
    holding box/streak/nextReviewAt per (card, criterion) for non-title
    criteria only, so the `card` row stays the title track and nothing is
    backfilled; a `criterion` column on `review_log` defaulting to `title`.
    The due query, due count, prefetch lookahead, new-card counting and
    `recordReview` all resolve a criterion from the study scope and operate on
    that track. Stats, Home and the deck tiles filter to the title track so
    their numbers keep meaning what they mean today.
  - [x] 71b. **Deck criterion setting + Study grading** - the control that
    sets a manual deck's criterion on `/decks`, and Study actually grading by
    it. With Typed Answers on, the criterion's categories are forced on and
    drive Pass/Fail, a blank required answer counting as a fail; with it off,
    the manual prompt re-words to name what you are grading yourself on. The
    info panel's box and learning-streak readout follows the active track.
  - [x] 71c. **Track-aware stats** - slice `/stats` and the deck pass-rate
    tiles by criterion instead of hiding non-title tracks, so song and
    combined drilling shows up in retention, leeches and the activity charts.
- [x] 72. **Combined grading criteria** - extend feature 71 so a manual deck
  can grade on any combination of the anime title, the song name, the
  Opening/Ending number, and the artist, instead of only title, song, or
  both. Each combination is its own Leitner track, exactly as 71's three
  are. The OP/ED number can only be graded alongside the anime title, since
  "OP2" means nothing without knowing which show. Still manual-deck-only;
  every existing deck keeps its criterion and scheduling state.
  - [x] 72a. **Combination criteria in the data and server** - a criterion
    becomes a canonical `+`-joined set in fixed order (`title`, `song`,
    `title+slot+artist`, ...). A migration renames stored `both` to
    `title+song` in `deck`, `card_track` and `review_log`, so nothing else
    changes meaning. Validation (deck PATCH, review POST, stats `track`)
    accepts any valid combination and rejects `slot` without `title`. No
    new UI, so the app behaves as it does today.
  - [x] 72b. **Deck control + Study grading for OP/ED and artist** - `/decks`
    swaps the three-way criterion toggle for four category checkboxes. In
    Study with Typed Answers on, a required OP/ED number forces the existing
    OP/ED picker on and counts toward Pass/Fail. A required artist shows a new
    free-text artist box, matched like song names (case- and
    space-insensitive, no fuzzy matching). With Typed Answers off, the manual
    prompt names every required category.
  - [x] 72c. **Stats for combined tracks** - `/stats`' Track selector and the
    deck tiles list and label whichever combinations have data, instead of
    the fixed Anime title / Song name / Both.
- [x] 73. **Import cards from another deck** - when creating a manual deck,
  optionally pick one or more source decks (artist, anime, or another manual
  deck) and copy all their cards into the new deck in one action, instead of
  adding cards one at a time. The same "Import from deck" action is also on
  an existing manual deck's detail view. Cards are linked, not duplicated:
  it only adds `DeckCard` rows, so a card's scheduling and any other deck
  memberships are untouched. The copy is resolved on the server from the
  source deck, so it has no per-request size cap. Cards already in the
  target deck are skipped, and a one-time snapshot is taken, so the new deck
  doesn't follow later changes to the source.
- [x] 74. **External source links** - AniList and AnimeThemes.moe links for a
  card's show and theme, shown in `StudyInfoPanel` (so on `/study` and every
  card Preview) and in `/cards`' inspector. Inside the info panel they follow
  Hide Info and stay hidden until a typed answer is revealed, so they never
  give the answer away. AniList uses the stored AniList id. AnimeThemes needs
  two new nullable columns, `anime.animethemes_slug` and
  `song.animethemes_video_slug`, taken from AnimeThemes' own data on import
  (never built from our `themeSlot`, which can be numbered differently), plus
  a Settings backfill for existing cards, one lookup per anime. It falls back
  to the show page when no theme page is known. No AnisongDB link: its site
  has no URL it can be linked to.
- [x] 75. **Suggestions for every typed answer box** - the anime-title box on
  Study shows a dropdown of suggestions while typing, but the other typed
  boxes do not act the same way. Reported 2026-09-23: with Song name and
  Artist both asked, typing in either showed no dropdown at all. The Artist
  box (`StudyArtistAnswer.vue`, feature 72b) is free text by design, with no
  suggestions. The Song name box (`StudySongAnswer.vue`, feature 66b) does
  search online through `/api/lookup/song-answer-search`, so first find out
  why no dropdown appeared (a provider failure, no results, or the list
  being clipped inside the answer controls over the video). Then give
  Artist the same keyboard-and-mouse dropdown as the anime box, and make
  Song name reliable. Suggestions must never give away another answer
  asked in the same round: song suggestions show the artist name today,
  which would answer a required Artist question, and an artist suggestion
  must not reveal the anime or song. Matching and grading stay as they are
  (a pick only fills the box). OP/ED number already uses a picker and is
  out of scope.
- [x] 76. **Study filters** - narrow any Study session by anime metadata and
  theme type, on top of its scope (all, artist, anime, or manual deck): year
  range, AniList score range, format, genres and tags (include and exclude),
  OP/ED, and membership in a public AniList/MAL user's list. Filters narrow
  which due cards are served and counted; they never change scheduling.
  Filters are remembered across sessions, with an "N filters active"
  indicator. A tag counts only at or above a relevance rank (default 60%,
  adjustable). Insert songs and saved filter presets are out of scope:
  imports drop insert songs today, and presets can follow if the same filters
  keep being rebuilt.
  - [x] 76a. **Anime metadata cache + backfill** - store season year, format,
    AniList average score, genres, and ranked tags on `Anime`, filled on every
    import and by a Settings backfill (batched AniList `id_in` queries, not one
    request per anime).
  - [x] 76b. **Study filter panel** - a filter popup on `/study` (like Auto
    Reveal's settings popup) with an "N filters active" indicator; the server
    applies the filters inside the shared due-card condition, so `dueCount`, the
    next card, and the prefetch lookahead all respect them.
  - [x] 76c. **User-list filter** - limit Study to anime on a public AniList or
    MAL user's list (Completed, reusing feature 58's lookups), resolved once when
    the filter is applied rather than on every card.
- [x] 77. **Build a deck from filters** - when creating a manual deck, or from
  an existing manual deck's detail view, filter the library's anime with the
  same filters as Study (feature 76: year, AniList score, format, genres and
  tags with include/exclude and min rank, OP/ED, and a public AniList/MAL
  Completed list), see the matching shows with cover and card count, tick the
  ones you want (all ticked by default), and add their cards in one action.
  Library only: a show appears only if it already has cards, and nothing is
  imported from AniList. It is a one-time snapshot like feature 73: it only
  adds `DeckCard` rows, so scheduling and other deck memberships are
  untouched, cards already in the deck are skipped, and shows imported later
  don't join by themselves (run it again to top the deck up). The deck does
  not store its filters. OP/ED narrows which of a picked show's cards are
  added. Study's own saved filters are not changed.
  - [x] 77a. **Shared filter form + filtered anime preview** - lift the filter
    controls out of `StudyFiltersModal` into a reusable form component (Study
    keeps working exactly as it does now), plus a read-only server route that
    applies `parseStudyFilters`/`studyFilterCondition` to the library and
    returns the matching anime with how many cards each would add.
  - [x] 77b. **Pick shows + add to deck** - a "From filters" option next to
    "Import from deck" on the "+ New deck" form and on a manual deck's
    detail view: filter, tick shows, confirm. Cards are copied on the server
    (INSERT ... SELECT, as in 73), so a large pick has no size cap. It
    reports what was added and what was already in the deck.
- [x] 78. **Season filter** - Winter / Spring / Summer / Fall chips in the
  shared filter form (feature 77a), applied on top of the year range: "Spring
  2009" is year 2009 to 2009 plus Spring, and "2009-2012 plus Fall" is every
  Fall show in those years. Stores AniList's `season` on `Anime` next to the
  season year feature 76a already keeps, filled on every import. Existing
  anime get it from the existing Settings AniList-details backfill: the
  migration marks every anime unchecked, so one batched run refetches them.
  An active season filter drops anime with no season (rare: AniList gives one
  even to most movies and OVAs), as the year filter already does for an
  unknown year. It applies wherever
  the filters do: Study, and building a deck from filters (feature 77).
- [x] 79. **Auto Reveal for typed answers** - Auto Reveal (features 38/46) is
  switched off entirely while Typed Answers (feature 65) is on. Turn it on
  there too, reusing the same popup, modes, and interval: when the countdown
  runs out, the round is submitted as it stands, as if the user pressed
  Submit. Every answer box is graded on what it holds right now. An anime box
  with text but no picked suggestion counts as blank, and a blank required
  answer is a fail, as today. The usual result panel, score, and combo follow.
  Video and Both keep the clip (or cover) veiled during the countdown and
  unveil it on the result panel. Info adds nothing beyond the timer, since
  typed mode already hides the info panel until the result. The countdown
  pauses with playback, as it does today. It holds while a popup, the card
  editor, or a history Preview is open, so the round is never submitted
  behind an overlay. Submitting early cancels it. Off by default, and
  nothing changes for a user who never turns Auto Reveal on.
- [x] 80. **Library health check** - a Settings scan listing cards that will
  stall a session: a local video/audio path whose file is missing on disk
  (left out of scope by feature 42), and cards with no source the Clip source
  setting (feature 64) allows them to play. Each row names the problem and
  offers the matching fix: clear the missing path and re-download it (feature
  8's download refuses to write over a set path), re-source it (60c), or
  delete the card (61). Read-only until a fix is clicked. Nothing is changed
  automatically.
- [x] 81. **Deck detail uses the Cards view** - a deck's song list (artist,
  anime, and manual decks) reuses `/cards`' layout: the dense table with
  cover, song/artist, anime + slot, source badges, and due date, plus the
  inspector rail on the right for preview, edit, and actions, instead of
  today's row list with per-row buttons. Keeps each deck type's own actions
  (Remove from deck on manual decks, Study this deck, export) and the deck's
  search and infinite scroll. Built by extracting `/cards`' table and
  inspector into shared components rather than copying them.
- [x] 82. **One-click update** - the packaged app can install a newer release
  itself instead of only linking to it (feature 54 and the
  direct-download-update-notice fix). From Settings > About, "Download update"
  fetches this platform's release zip into the user-data directory, verifies it
  against the SHA-256 GitHub publishes for that asset (refusing any asset
  without one), and unpacks and checks it (binary plus `migrations/`, `public/`,
  `kuromoji/`) in a staging folder. "Restart to update" then swaps the install
  folder's four items for the staged ones: the running binary is renamed, not
  overwritten, which Windows allows. The old ones are kept as `.old` and restored
  if any part of the swap fails. The new version starts without opening a
  second browser tab, and the open page reloads once it answers. Data is
  untouched, since it lives in the user-data directory and migrations already
  run on boot. Packaged builds only. When the install folder is not writable,
  or the check or download fails, it falls back to the manual download link,
  and nothing is changed until the user clicks. It never updates on its own.
  - [x] 82a. **Download, verify, and stage** - server routes and a Settings
    progress state that end at "Ready - restart to update", with no swap yet.
  - [x] 82b. **Swap and relaunch** - the rename-and-replace with restore on
    failure, a relaunch that waits for the old process to free the port,
    `.old` cleanup on the next start, and the page reload.
- [x] 83. **Library scan** - a Settings action that recovers cards from files
  already in the media library folders, for when cards were deleted but their
  clips were kept. Each file is matched by name against songs already in the
  database, using the same `<anime romaji> - <slot> - <artist>` naming feature
  8's downloads write (a trailing ` (N)` copy suffix is ignored), with no
  network calls. The scan shows a preview first: cards it will create for
  matched songs that have none (`.webm`/`.mp4` as the local video path,
  `.mp3` and other audio as the local audio path), files it will attach to an
  existing card missing a local file of that kind, and files it skips -
  already used by a card, a duplicate of a card that has its own file, or
  matching no known song. Unmatched files are listed by name so they can be
  re-added through `/cards` search. Nothing changes until the user confirms,
  and created cards start fresh at box 1. No sidecar file is written to the
  library; SQLite stays the only record. Looking up unmatched files online is
  out of scope.

- [x] 84. **Kai mascot overhaul** - a new mascot, Kai (a pink-twintailed
  girl in bunny-eared headphones and a black sailor uniform, drawn in a flat
  sticker style), replaces Temi and becomes the look of the whole app, per
  `blueprint/reference/mascot-v2/` (`kai-sheet-transparent.png`, the
  transparent expression sheet; `kai-hero.png`, the hero illustration;
  `mascot-desk.png`). The sheet sets the vibe: sakura pink and cream, candy
  yellow stars and music notes, periwinkle blue for a wrong answer, chunky
  rounded outlined lettering, and pill banners with soft outlines. Two themes,
  chosen in a new Settings > Appearance section and remembered: a light "Kai"
  theme on the sheet's pink-and-cream ground (the default), and a dark theme
  that retunes feature 62's gruvbox palette toward Kai's pinks. Reverses
  feature 63's rule that the mascot stays off working surfaces: Kai reacts on
  the Study player and result panel. Presentation only: no data model, route,
  scoring, or scheduling change.
  - [x] 84a. **Kai assets** - cut each expression from the transparent sheet
    into optimized WebP files under `public/mascot/`, plus the hero art and a
    new favicon and touch icon. A `MascotKai` component with a `pose` prop
    replaces `MascotTemi` in its four current spots, and the Temi files are
    removed from `public/`.
  - [x] 84b. **Themes and tokens** - a light Kai palette and a retuned dark
    one as `main.css` token sets switched by a `data-theme` attribute on
    `<html>`, applied before first paint so there is no flash. Chunky rounded
    Japanese-capable display type, outlined pill buttons and banners. The
    choice (Light, Dark, or System) is a per-browser setting in a new
    Settings > Appearance section.
  - [x] 84c. **Study player** - the player frame, control bar, scrub and
    volume restyled after the sheet's player icons, a "Ready?" speech box with
    Kai before a clip starts, and a loading bar with Kai peeking over it while
    a clip buffers. Playback behaviour is unchanged.
  - [x] 84d. **Answer feedback** - CORRECT! / WRONG... banners with Kai's
    cheering and slumped poses on Study's result panel and after a manual
    Pass/Fail, a GUESS? Kai beside the typed answer box, and "Nice Guess!"
    on bonus points. Motion is turned off under `prefers-reduced-motion`.
  - [x] 84e. **Site-wide pass** - the rail, Home (with the hero art),
    Cards, Decks, Stats, Settings, modals, and empty and loading states moved
    onto the new components, with Kai poses on empty, loading, and
    all-caught-up states.
- [x] 85. **Insert songs** - import, study, and grade AMQ insert songs
  alongside OP/ED themes, opt-in behind a persistent Settings toggle
  ("Include insert songs", default off, like AMQ's own lobby setting) so
  imports and "Add all" behave exactly as today until it is turned on.
  AnisongDB's unnumbered "Insert Song" entries are stored with the slot
  `IN-<annSongId>` (for example `IN-21049`), so re-imports keep them stable
  and a single search result is enough to name one; that number is internal
  only and never shown or graded. No schema migration for
  songs: `themeSlot` is already free text and `(animeId, themeSlot)` still
  holds.
  - [x] 85a. **Setting, import, and storage** - the "Include insert songs"
    setting; with it on, anime import, song search, and artist import stop
    dropping insert songs, and they show in `/cards`' add-candidate groups
    labelled "Insert", matched to AnimeThemes by song title as today.
  - [x] 85b. **Study, grading, and stats** - the OP/ED filter (Study and
    deck-from-filters) gains Insert, the OP/ED number answer gains an
    "Insert" choice that an insert passes with no number, `/stats`' OP vs ED
    split gains an Insert bucket, and every slot label reads "Insert" rather
    than `IN2`.

- [x] 86. **Guess the Anime party mode** - a host-run, in-person or streamed
  "guess the anime" game in the style of ualkotob's guess-the-anime-playlist-tool,
  shipped as a second binary (`gaq-party`) built from this codebase by
  `bun run package` and sharing the SRS data directory, so its decks and filters
  are the SRS's own. One process runs the built Nitro server on 127.0.0.1 behind
  two `Bun.serve` listeners: a **display port** (loopback only) serving a
  read-only screen for a projector, OBS, or a Discord screen-share, and a
  **control port** (reachable over the LAN for a phone remote) serving a
  password-locked host panel. The server owns the game state; the display
  renders what the server sends over server-sent events and reports playback
  position back. The display never receives an answer before the host reveals
  it: clip URLs are opaque tokens and the title, song, artist, and slot arrive
  only on reveal. Party play never writes `ReviewLog`, `Card`, or `CardTrack`,
  so it cannot move a Leitner box or a stat. Out of scope: the reference tool's
  OpenAI, YouTube, Google Images, and character modes.
  - [x] 86a. **Party server, two ports, and host password** - the `gaq-party`
    launcher and a dev script, both front doors with per-port route
    allowlists, a hashed host password (`node:crypto` scrypt) created on first run
    from the loopback address only, login sessions with rate limiting, and
    placeholder display and host pages.
  - [x] 86b. **Game state and display sync** - the server-held game (queue,
    current item, phase), the SSE stream to the display, opaque clip tokens,
    the display's click-to-start screen for browser autoplay, playback
    position reported back, and the reveal overlay.
  - [x] 86c. **Host panel: queue and transport** - build a queue from a deck
    or Study-style filters with shuffle, then play/pause, next, previous, seek,
    random start, and reveal, with a live mirror of the display's position.
  - [x] 86d. **Screen effects** - blur (adjustable, optional decay), pixelate
    (canvas, progressive), mute, blackout/audio-only, and the cover-art
    record, each toggled live or pre-set for the next song.
  - [x] 86e. **Lightning rounds** - timed auto-advancing rounds from data
    already stored: Regular (random 12s clip), Blind, Peek, Cover reveal,
    Clues and Tags (feature 76a metadata), and Title letter fill.
  - [x] 86f. **Host polish** - countdown timer, manual scoreboard, round
    banners, background music, and host panel hotkeys.
- [x] 87. **Delete and bury from Study** - Study's Edit card panel gains a
  Delete action (inline two-step confirm, using the same `DELETE /api/cards`
  and local-file cleanup as `/cards`) that removes the card from the library
  and moves on to the next one, and a Bury action that skips the card for the
  rest of this session without reviewing it or changing its schedule. `E`
  opens and closes the Edit card panel. Buried cards are session-only (cleared
  on a scope change, never stored) and are left out of the next card, the
  prefetch lookahead, and the "N left" count.
- [x] 88. **Undo last review** - an Undo action on Study (button plus `U`
  hotkey) that reverses the most recent review of this session: deletes its
  `ReviewLog` row, restores that track's box, streak, and due date from new
  `streakBefore`/`nextReviewAtBefore` columns written with every review, and
  serves the card again so it can be re-graded. Repeatable back through the
  session log in reverse order. The server refuses to undo a review that is
  not the latest one for its card and grading criterion. Covers manual
  Pass/Fail and typed answers; an undone typed round also takes back its
  points and combo. Reviews logged before this feature cannot be undone.
- [x] 89. **Suspend cards** - a stored per-card `suspended` flag that keeps a
  card in the library but out of Study (next card, "N left", prefetch
  lookahead) and out of Home's and Decks' due counts, across every grading
  track, until it is unsuspended. Set from Study's Edit card panel (beside
  Bury, then moves on), the `/cards` inspector, and `/cards`' bulk selection
  bar; `/cards` gains a Suspended filter and a badge on suspended rows.
  Suspending never changes a card's schedule or review history.
- [x] 90. **Party players and buzzer** - players in the room join the party
  from their phones and buzz in, and the host panel and display get the
  scoring, queue, and results tools a live game needs.
  - [x] 90a. **Player door and joining** - a third `gaq-party` port
    (`0.0.0.0:4003`, `GAQ_PARTY_PLAYER_PORT`) that serves only the player page
    and player API, gated by a short room code the display shows alongside the
    join address (text, no QR). A player enters the code and a name; the name
    and a player session are remembered on that phone, so a reload or a
    rejoin skips straight back in. Joined players appear on the existing
    scoreboard, marked connected or not, and the host can rename or remove
    them. Join attempts are rate-limited per IP; the player door never sees an
    answer before the host reveals it.
  - [x] 90b. **Buzzer rounds** - a host toggle for buzzer mode. While a song
    is guessing, each player's phone shows a big Buzz button; the first buzz
    pauses playback, locks everyone else out, and shows that player's name on
    the display and host panel. The host marks it Correct (a point, then
    reveal) or Wrong (that player is locked out for the rest of the song,
    playback resumes, and the others can buzz). Phones show whether they can
    buzz, who buzzed, and when the answer is revealed. Buzzes are ordered by
    when the server receives them.
  - [x] 90c. **Host scoring and queue editing** - after a reveal, the host
    panel offers one tap per player to award the point (the player who buzzed
    first highlighted), replacing the hunt for the small +/- buttons. The
    running queue can have songs removed, reordered, or appended from the
    queue builder, instead of a new load replacing it.
  - [x] 90d. **Round summary** - a results screen the host can put on the
    display between songs and automatically at the end of the queue: ranked
    standings plus each played song with who scored it.

- [x] 91. **Party display polish: round points and a movable layout** - two
  changes to the party display screen (`/party/display`).
  - [x] 91a. **Round points** - every point a player gains during a song (a
    buzz judged Correct, a one-tap award, or the scoreboard's +/-) adds to a
    per-song tally that the display shows in a small side panel ("This round:
    Mika +4") until the next song starts. The display settles score changes:
    it waits until 2 seconds pass with no further change, then shows one
    prominent "+N name" pop per player and updates the scoreboard, so four
    quick +1 taps read as a single +4. The host panel stays instant. The
    reveal card no longer says "<name> got it!".
  - [x] 91b. **Movable, resizable display layout** - a layout mode on the
    display (`L`, or a button that appears with the pointer like full screen)
    where each floating piece (reveal card, scoreboard, round points, timer,
    song count, join chip, lightning hints) can be dragged anywhere and
    resized from a corner handle, with its contents scaling with it. Pieces
    that aren't showing appear as samples while you arrange them. The layout
    is saved in that display's browser as screen fractions, so it survives a
    resolution change, and there's a Reset layout action.

- [x] 92. **Custom deck pictures** - optional. A user can give a created
  (manual) deck their own picture, shown on its `/decks` tile and detail header
  in place of the tinted placeholder. They pick an image file; the app stores a
  copy in the user-data directory so a packaged build keeps it. They can replace
  or remove it, and a deck with none looks exactly as it does today. Created
  decks only: artist and anime decks are derived groupings with no row to hold
  one, and anime decks keep their AniList cover.
  - [x] 92a. **Storage and routes** - a nullable `Deck.imagePath` column
    (Drizzle migration), a `deck-images/` folder beside the database, and routes
    to upload (PNG, JPEG, WebP, about 5 MB cap), serve, and remove a picture,
    with cleanup when a deck is deleted. No UI yet.
  - [x] 92b. **Deck picture UI** - upload, replace, and remove controls on a
    created deck's detail view, and the picture on its `/decks` tile and detail
    header, with the existing placeholder when none is set.

- [x] 93. **Party: Skip to end** - a host-panel "Skip to end" button in Now
  playing that jumps the current song to its last 3 seconds, so the host can
  get to the end of a clip without scrubbing. The display shows a brief
  "Skipping..." indicator over the picture while it jumps. Host-only and
  in-memory like the rest of party mode: no schema change, and party play
  still never writes `ReviewLog`, `Card`, or `CardTrack`.

- [x] 94. **Import the rest of an anime list** - when an Anime list (AniList or
  MyAnimeList Completed) is active in the filter form, show how many of its
  anime are not in the library and offer "Import the rest". It imports each
  missing show's themes as cards, one anime at a time with a progress bar and
  Cancel, then refreshes the list match so the new shows appear ticked in "New
  deck from filters" and "From filters". Same rules as a manual "Add all":
  insert songs follow the Settings toggle, and themes blocked by Clip source
  are skipped. An anime that fails is skipped and counted, not fatal. The
  deck-building modal only, not Study's own filter popup.
  - [x] 94a. **Missing-anime resolution + single-anime import** - the list
    resolver also returns the list's AniList ids not in the library, and a
    server path imports one anime and adds all its allowed themes as cards,
    reusing the `/api/lookup/import` and `/api/cards` logic. No UI.
  - [x] 94b. **"Import the rest" UI** - a button and count under the list chip
    in `StudyFilterForm`, shown only in the deck-building modal. Runs
    sequentially with progress, Cancel, and a per-anime failure tally, then
    re-resolves the list.

- [x] 95. **Study scope quick-filters + infinite mode** - two sub-features on
  `/study`, both client-led extensions of feature 76's filters:
  - [x] 95a. **Obvious session filters** - a visible "Studying: <deck>" bar
    on `/study` with one-tap chips for Openings, Endings, Inserts and All that
    apply Study's existing OP/ED filter, so it is clear the deck itself is
    never altered. "Study this deck" on `/decks` gains "Openings only" and
    "Endings only" shortcuts that open Study with that chip on.
  - [x] 95b. **Infinite mode** - a Study toggle, off by default. While on,
    Study keeps serving cards from the current scope and filters after the due
    queue or the daily new-card limit runs out (due first, then not-yet-due,
    least recently reviewed first; suspended and buried cards stay out). It is
    practice only: no `ReviewLog` row and no change to any box, streak, or due
    date, so binging cannot distort the schedule. Session score and combo still
    work. The header shows "Infinite" and a session count instead of "N left".

- [x] 96. **Browse and mass-add by filters** - a "Browse by filters" action on
  `/cards` opens a modal with the same filter form as Study, but searching
  AniList's whole catalog instead of the library, so a user can mass-add, for
  example, every Ecchi or "Cute Girls Doing Cute Things" show from an era.
  Matching shows list with cover, year, score and format, with any already in
  the library marked. Tick the ones wanted (all ticked by default) and "Add N
  shows" imports them one at a time with a progress bar and Cancel, using
  feature 94's importer. Same rules as "Add all": insert songs follow the
  Settings toggle and clip-blocked themes are skipped. Most popular first, 50
  per page with infinite scroll, one run capped at 300 shows, hentai excluded.
  Study's saved filters are not touched.
  - [x] 96a. **AniList catalog browse** - a server route takes filters, a page
    and a sort, queries AniList's catalog, and returns shows with an in-library
    flag and card count; a second route supplies AniList's full genre and tag
    lists. No UI.
  - [x] 96b. **Browse modal + mass add** - the modal on `/cards`, reusing the
    filter form and feature 94's batch import.

- [x] 97. **Add to a deck while bulk importing** - the "Browse by filters"
  modal (96b) and "Import the rest" in the deck filter form (94) get an optional
  "Add the imported cards to a deck" choice: an existing manual deck, or a new
  one by name. Each imported show's cards, including any the show already had,
  join the deck as soon as that show is imported, so a cancelled run still
  leaves the deck holding what finished. Only deck links are added, so no
  card's schedule changes. Manual decks only; defaults to no deck.
  - [x] 97a. **Deck target on the import route** - `POST
    /api/lookup/import-cards` takes an optional `deckId`; `addCardsForThemes`
    also reports the ids of the cards it created or found, and the route links
    them to the deck. Counts gain `addedToDeck` and `alreadyInDeck`. No UI.
  - [x] 97b. **Deck picker in the browse modal** - a picker (existing manual
    deck, or "New deck..." with a name) in `CardBrowseModal`. "Import the rest"
    needs none: its modal already has a target deck. A new deck is created before the
    first import and kept if the run fails or is cancelled.
- [x] 98. **Compact, resizable Cards table** - the Cards and deck-detail table
  shows only the cover, the song with its artist stacked beneath it, and the
  anime, instead of also showing Sources and Due, so important text is no
  longer cut off on smaller screens. Sources and Due stay in the inspector
  rail, which already shows both. The Song and Anime columns can be dragged
  wider at the cost of each other, double-click resets, and the widths are
  remembered.
- [x] 99. **Search your library from Browse by filters** - the "Browse by
  filters" modal on `/cards` gets a switch between **Add from AniList** (today's
  behaviour) and **Search my library**. Library mode uses the same filter form
  (year, season, score, format, genres, tags, OP/ED including Insert) plus a
  **Downloaded** toggle (the card has a local video or audio file). "Show N
  cards" closes the modal and narrows the `/cards` list to those cards, with a
  "Library filter" chip that clears it, so the inspector, Play, and bulk actions
  all work on the results. Searching adds and changes nothing. The Anime-list
  filter is left out of this mode, because a long list does not fit in a request
  URL.
  - [x] 99a. **Library filters on the card list routes** - `GET /api/cards` and
    `GET /api/cards/ids` take the filter set and a `downloaded` flag, reusing
    `studyFilterCondition`, and "Delete all matching" counts them as an active
    filter. No UI.
  - [x] 99b. **Mode switch + apply to the list** - the modal switch, the
    Downloaded toggle, "Show N cards", and the clearable chip on `/cards`.

- [x] 100. **AniList matches in the deck filter window** - "Add cards from
  filters" (feature 77) gains a **Not in your library yet** section. After you
  press **Search AniList**, the same filters run against AniList's whole catalog
  (feature 96) and list the shows you don't have cards for. Genre, tag, year,
  season, score and format apply. OP/ED and the Anime list don't, because
  AniList has neither. Each show shows its cover, year and format, ticked by
  default, most popular first, 50 per page, one run capped at 300. **Add** puts
  the ticked library shows' cards into the deck as today, then imports the
  ticked AniList shows one at a time with progress and Cancel (features 94 and
  97's importer, same rules as "Add all": insert songs follow the Settings
  toggle, clip-blocked themes are skipped) and adds their cards to the deck
  too. It works for the "+ New deck" form as well.
  - [x] 100a. **AniList section in the deck filter window** - the Search
    AniList button and a read-only list of matching shows you don't have
    (library shows are left out), with infinite scroll that keeps loading until
    enough unowned shows are listed. Reuses feature 96a's route through a
    shared fetch composable that Browse by filters also moves onto. Nothing is
    ticked or imported yet.
  - [x] 100b. **Import and add to the deck** - ticks and the 300 cap, and Add
    runs both parts with one combined summary; a failed or cancelled run keeps
    what finished.

- [x] 101. **Listen mode** - a `/listen` page paired with `/study`: it plays
  every song of a deck (or all cards, or an artist/anime), in order or
  shuffled, with Study's player, info panel and display toggles, but no
  grading, scheduling, typed answers or score. Next/Previous step through the
  playlist with a "N / total" position, and nothing is written (no `ReviewLog`,
  `Card` or `CardTrack` change). Meant for hosting a guess-the-anime session
  from a deck without the party server. Reached from a "Listen" button
  beside "Study this deck" on `/decks`, and from the rail.

- [x] 102. **Party kick and IP ban** - the host can kick a joined player and
  ban their IP so disruptive people cannot rejoin. A kick signs the phone out
  and shows it a "removed by the host" screen; a ban also blocks that IP from
  joining or opening the player stream until unbanned. The host panel gets a
  Kick and Ban action per player and a Banned list with Unban. Party mode only;
  in memory, so bans clear when `gaq-party` restarts.
  - [x] 102a. **Kick** - revoke the player's session, tell the phone, and drop
    them from the scoreboard.
  - [x] 102b. **IP ban** - record each player's IP at join, keep a ban list,
    refuse join and stream from a banned IP, and add the host UI.

- [x] 103. **Configurable hotkeys + Space to play/pause** - every Study,
  Listen and Preview hotkey becomes a named action with a default key that
  you can rebind, and every tooltip and hint shows the key you actually set.
  Space joins S as a play/pause key. Rebinding lives in a new Settings >
  Hotkeys section, reachable from a "Hotkeys..." link at the bottom of the
  Display menu on Study and Listen. Bindings are saved in the browser
  (`localStorage`); nothing touches the database. Party mode's own host-panel
  hotkeys are out of scope.
  - [x] 103a. **Hotkey registry** - a pure module with the action list,
    default keys, key normalisation, conflict and reserved-key validation,
    and the display label for a key (`Space`, arrows). A `useHotkeys()`
    composable holds the saved bindings. No UI, so behaviour is unchanged.
  - [x] 103b. **Wire Study, Listen and Preview to the registry** - replace
    the hard-coded key checks with registry lookups, add Space for
    play/pause, and make tooltips, the Study legend and Listen's button hints
    read the current key.
  - [x] 103c. **Settings > Hotkeys** - a section listing every action with its
    key(s). Click, press a key to rebind, and conflicts are explained and
    must be resolved before saving. Includes Reset one, Reset all, and the
    Display menu link.
- [x] 104. **Learning status (Known / Learning / New)** - every card shows a
  status chip: New (never reviewed), Learning (in rotation), Known (marked by
  you), or Suspended (feature 89). Mark known skips the Leitner queue for songs
  you already know, e.g. a bulk-imported playlist. Mark unknown puts it back.
  Known cards stay out of Study (next card, "N left", prefetch, infinite mode)
  and out of Home's and Decks' due counts, on every grading track. Marking
  changes no box, streak, due date, or review history.
  - [x] 104a. **Known flag + server** - stored `Card.known` flag (migration),
    mutually exclusive with `suspended`, excluded wherever suspended is.
    `POST /api/cards/known` `{ ids (1-500), known }`. A derived status on the
    card shape. `/stats` collection health shows a Known count (its only UI).
  - [x] 104b. **Status UI + bulk** - the status chip on `/cards` rows, the
    inspector, and Study's info. Mark known / Mark unknown in Study's Edit card
    panel (then moves on), the `/cards` inspector, and the bulk selection bar.
    `/cards` gains a Status filter (New / Learning / Known / Suspended) and a
    "Mark all N matching known" bar, like feature 61c, so a whole searched
    playlist is one click.

- [x] 105. **Artist link opens deck + catalog search** - clicking the artist's
  name on a card in Study or Listen opens a new tab at that artist's
  `/decks` page, which also shows an "Other songs by this artist" section
  below the card list: the same animethemes/AnisongDB catalog search `/cards`
  already runs for an artist, with its Add and Add all actions, so songs the
  library lacks can be added without leaving the page. Preview and the
  `/cards` inspector keep their existing same-tab artist link. Study keeps
  its session untouched, since nothing navigates away.
  - [x] 105a. **Catalog section on the artist deck page** - an "Other songs by
    this artist" block under an artist deck's card list, reusing
    `CardAddArtistResults` with the artist's name; no new server route.
  - [x] 105b. **Open it from Study and Listen** - the artist in
    `StudyInfoPanel` becomes a link that opens that deck page in a new tab
    (`target="_blank"`, `noopener`), on `/study` and `/listen`. Still follows
    Hide Info on Study, so it never reveals an answer early.

- [x] 106. **Anime title opens a Cards search** - clicking the anime title
  on a card in Study or Listen opens a new tab at `/cards?q=<the anime's
  romaji title>`, so the user lands on every card whose anime title matches
  (the search box is pre-filled and editable). For "Higurashi no Naku Koro
  ni Kai" they can trim the box to "Higurashi" and see the whole franchise
  across seasons. Uses the existing `/cards?q=` param and search; no new
  route or server change. Preview and the `/cards` inspector keep their
  same-tab link to the anime deck page. Study keeps its session untouched
  (new tab), and the link still follows Hide Info so it never reveals the
  answer early.

- [x] 107. **Offline-first library** - use saved anime metadata first,
  provide an explicit offline mode that prevents external provider requests,
  and clearly distinguish available local content from online-only discovery.
  - [x] 107a. **Local-first metadata resolution** - resolve imported anime
    from SQLite before querying providers; preserve stored metadata and
    provide an explicit online refresh.
  - [x] 107b. **Offline mode** - persist a Settings toggle that prevents
    server and browser requests to external providers, including automatic
    backfills, remote images, and media; local playback remains available.
  - [x] 107c. **Offline notices** - every online-only surface (card and
    anime discovery, list imports, AniList browse, artist catalog, Settings
    backfills and refreshes, update checks, and Party catalog search) says
    it needs online mode, with a link to Settings, instead of firing a
    request and showing a generic error. Local library use is never blocked.
  - [x] 107d. **Offline play** - Study, Listen, and Party explain a clip that
    is not downloaded; an opt-in "Playable offline only" choice, shown only
    while offline, leaves cards with no local file or complete cached clip
    out of Study and Listen, with a count; typed-answer suggestions come
    from the local library while offline, with grading unchanged; verified
    end to end against downloaded content.

- [x] 108. **Host command bar** - Shift+P (outside a text field) on
  `/party/host` opens a searchable command palette, VS Code style, over
  every host action and setting. Typing "pixelate" and pressing Enter
  toggles pixelate and scrolls to its control with a brief highlight;
  "add songs" switches to the New game tab and focuses the queue builder.
  Arrow keys and the mouse pick a result, Esc closes it, and the matcher
  forgives typos and partial words. Each result shows its current state
  (On / Off) and its hotkey if it has one, and recent picks are listed
  first when the bar opens empty (remembered in that browser). Host panel
  only; no server or party state change.

- [x] 109. **Japanese breakdown panel** - a second flip card for learning
  the kanji in a card's native titles. A persistent Settings toggle (default
  off) enables it. On Study and Listen, J flips the picture over to it, the
  way D flips to Details (D is unchanged, and opening one closes the other).
  The panel covers the song's and the anime's native Japanese titles. Each
  kanji gets an RTK-style entry: a primary English keyword, its component
  parts, on/kun readings and stroke count. The data is KANJIDIC2 (meanings,
  readings, strokes) and KRADFILE (parts), bundled locally, so it works
  offline (feature 107) and adds no provider calls. These are free
  approximations of RTK, not Heisig's copyrighted keyword list. A
  Normal | All Hiragana | All Katakana switch re-renders the title text
  (kanji and kana converted via the existing kuroshiro/kuromoji furigana
  stack), remembered in the browser. The panel follows Hide Info and stays
  hidden until a typed answer is revealed, so it never gives the answer
  away. Presentation only: no schedule, score or stored-card change.
  - [x] 109a. Kanji data and server - bundled KANJIDIC2/KRADFILE lookup,
    `GET /api/kanji`, tests. No UI.
  - [x] 109b. Breakdown panel and J flip - the card UI, script switch,
    configurable hotkey, Hide Info rules, and the Settings toggle that enables it.
  - [x] 109c. About attribution and Listen parity.

- [x] 110. **Kanji parts viewer and stories** - in the Japanese breakdown
  panel (109), every kanji tile and every part chip is clickable and opens an
  inline detail view with a back stack: the character large, its keyword and
  alternates, readings, strokes, RTK frame, and its own clickable parts, so
  you can drill from 魔 into 鬼 and back. A part with no dictionary entry (a
  bare stroke shape) says so. Each kanji and part also gets a personal
  Heisig-style story, saved locally. Follows Hide Info like the rest of the
  panel; no schedule, score or card change.
  - [x] 110a. Clickable parts + detail view - tiles and chips open the detail
    view with a back stack, on Study and Listen. No storage, no server change.
  - [x] 110b. Personal stories - a `kanji_story` table, `GET`/`PUT`/`DELETE
    /api/kanji/story`, an editable story box in the detail view, and a marker
    on tiles and chips that have a story.

- [x] 111. **Kanji Study** - add kanji from the Japanese breakdown (109/110)
  to a personal kanji deck and study them with the same Leitner boxes as
  cards, in a fun mode where the anime clips keep playing in the background.
  Shown only while Settings > Japanese breakdown is on. Kanji-only, with its
  own schedule, so no card, review log or stats change.
  - [x] 111a. Kanji deck + scheduling - `kanji_card` table, add/remove/list/
    next/review routes, reusing `computeNextBoxState`. No UI.
  - [x] 111b. Add from the breakdown - an "Add to Kanji Study" button on kanji
    tiles, part chips and the detail view (with an "Added" state), plus a
    "Kanji Study" rail entry, both hidden when the breakdown setting is off.
  - [x] 111c. Kanji Study page - `/kanji`: due kanji as flashcards over a
    background of random library clips, self-graded Pass/Fail.

- [x] 112. **Difficulty for outside-library endless songs** - Party's endless
  queue can already draw random songs from AnisongDB's whole catalog ("Songs
  outside my cards and decks"), but ignores Difficulty. Make Easy / Medium /
  Hard / Random apply to them using AnisongDB's own per-song `songDifficulty`
  (AMQ guess rate, higher is easier) through the random-songs endpoint's
  difficulty range. Bands: Easy 50-100, Medium 30-50, Hard 0-30, Random any.
  Songs with no difficulty value are only drawn under Random. In-library
  endless keeps its AniList-popularity bands. Online only, like today. The
  panel's copy stops saying difficulty does not apply.

- [x] 113. **Kanji plays its source song** - a kanji added from the Japanese
  breakdown remembers the card it was added from, and on `/kanji` that card's
  clip (the opening, or whichever song was on screen) plays in the
  background, so the song helps the kanji stick. A kanji with no remembered
  source (added before this, or whose card was deleted) keeps today's random
  clips. First source wins when a kanji is added from two cards. Nothing is
  backfilled.
  - [x] 113a. Remember the source - nullable `kanji_card.sourceCardId`
    (set null on card delete), the add route accepts it, and the breakdown's
    Add button sends the card being viewed. No visible change.
  - [x] 113b. Play it - `/kanji` background starts with the current kanji's
    source card (honouring Clip source and offline settings) and falls back to
    random clips when there is none or it can't play.

- [x] 115. **Listen Mix** - add a remembered Mix toggle to Listen's Display
  menu, off by default. With Autoplay enabled, crossfade songs over five
  seconds, respecting full-song or selected play-length playback. Support
  video and audio, keep pause/skip controls predictable, and fall back to
  normal advancement if the next clip is not ready.

- [x] 116. **Mix fade length and curve** - two remembered Listen settings
  that refine feature 115's Mix. Fade length chooses how long songs overlap
  (2, 5, 8 or 12 seconds, default 5), and Fade curve chooses Smooth (equal
  power, no volume dip mid-fade, the default) or Linear. Listen only, saved in
  the browser, shown under the Mix toggle while Mix is on. Songs too short for
  the chosen length use a shorter overlap, as 115 already does.
  - [x] 116a. Fade length - the setting, with the planner, handoff window and
    "Next in" countdown using it.
  - [x] 116b. Fade curve - the Smooth/Linear setting and the gain math behind
    it, including holding and resuming a curved fade.

- [x] 117. **Mix video dissolve** - during a Mix overlap on Listen, the
  outgoing song's picture stays visible under the incoming one while the
  incoming picture fades in over the same fade length and curve, instead of
  cutting at the handoff. Covers video-to-video, video-to-cover art and
  cover-to-cover pairs. A remembered "Dissolve" toggle sits under the Mix
  controls. Pausing mid-overlap freezes the picture too, and reduced-motion
  users get the audio fade with an instant picture change.
  - [x] 117a. Stacked frames - both pictures share one frame during an
    overlap with a stable size, only the foreground has controls, and the
    outgoing picture keeps its revealed state. No fade yet.
  - [x] 117b. Dissolve - the incoming picture's opacity follows the
    overlap's progress, freezing on pause and resuming with it, plus the
    Dissolve toggle and reduced-motion handling.

- [x] 118. **RTK stories on Kanji Study** - on `/kanji` after Reveal, a kanji
  shows your own story or, when you have not written one, the top Koohii story
  for it fetched from hochanh.github.io/rtk, labelled with its author. An
  Edit button opens the story editor right on `/kanji`, pre-filled with that
  default; saving stores it as your personal story (feature 110b's
  `kanji_story`), which from then on replaces the default everywhere, and
  Remove goes back to the default. The default is fetched one kanji at a time
  and cached in the local database, never bundled. Online only: offline with
  nothing cached, the default is simply absent.
  - [x] 118a. Default story fetch - a server client that fetches and parses
    the top Koohii story, a local cache table, and a route, all respecting
    Offline mode. No UI.
  - [x] 118b. Story on /kanji - show the story or default after Reveal, plus
    an in-place editor, "Use this story" and Remove.

- [x] 119. **Explore kanji parts on /kanji** - the parts shown on `/kanji`
  after Reveal become buttons that open that character's detail view in place
  (keyword, readings, strokes, RTK frame, its own parts, your story, Add to
  Kanji Study), with a Back button, so you can drill 魔 into 鬼 and on down to
  the shapes you don't know. A search box on `/kanji` looks up any kanji or
  part by character or English keyword and opens the same view. Reads the
  bundled dictionary only: offline, no new data, no schema change.
  - [x] 119a. Clickable parts - parts open the existing breakdown detail view
    on `/kanji`, with a back stack and Back to the card. Client only.
  - [x] 119b. Search - `GET /api/kanji/search?q=` matches a character or
    keyword (keyword and alternates, prefix matches first, at most 20), and a
    search box on `/kanji` opens a result in the same detail view.

- [x] 120. **Quick deck creation from card edit** - the Decks list in every
  card edit surface (the `/cards` and `/decks` inspector, Study's Edit card
  panel, and the Listen/Preview edit modal) gets a "New deck" field. Typing a
  name and pressing Create (or Enter) makes a manual deck through the
  existing `POST /api/decks` and ticks the card into it in one action, so
  there is no trip to `/decks`. A blank or duplicate name shows the server's
  message inline. No schema or route change.

- [x] 121. **Studio filter** - a Studio section in the shared filter form
  (feature 77a's `StudyFilterForm`): a search box over the studios in your
  library, with chips for the ones picked. A show matches when any picked
  studio animated it. Works wherever the form does: Study's Filters popup,
  "From filters" when building a deck, and `/cards`' library search. Reads
  the `Anime.studios` AniList already supplies (main animation studios), so
  there is no schema change, migration or new lookup. A show with no studio
  recorded is dropped while the filter is on, like the year and score filters.

- [x] 122. **Listen song requests** - search the library and online song
  catalog from Listen, play a result now or queue it next, then resume
  the existing deck in its current order. Requests are session-only.

- ~~123. **Party mode reset: minimal host panel and display**~~ - dropped
  2026-11-22 before any code was written, in favour of 127's three-column
  revamp, which keeps the scoreboard, buzzer, effects and lightning rounds.
  Not a build target; number retired, not reused.

- [x] 124. **Audio-first cards** - a remembered per-card "Audio first" mark for
  songs whose visuals are already known. On Study and Listen a marked card
  starts with its picture hidden (as Hide Video) while the audio plays, and
  shows it once the answer is revealed (typed result, Hide Info reveal or Auto
  Reveal, Listen's reveal) or when Show video / `V` is pressed, for that
  showing only. Set or cleared from Study's Edit card panel, the `/cards`
  inspector and bulk bar, and Listen's edit modal; a small badge marks it.
  Stored as `Card.audioFirst`; changes no schedule, review history, or the
  session Hide Video toggle. Preview is unaffected.
- [x] 125. **Audio-first styles** - an audio-first card (124) also stores how
  its picture is hidden on Study: Blind (today's "Listening" veil, the
  default), Blur, Pixelate, Peephole (a small circle drifting over the video),
  or Random (picks Blur, Pixelate or Peephole for each showing). Picked
  wherever the Audio first mark is set (Study's Edit card panel, the `/cards`
  inspector and bulk bar, Listen's edit modal), and named on the badge. Reveal
  rules, `V`, and the session Hide Video toggle work exactly as in 124.
  Stored as `Card.audioFirstStyle`. Study only: Listen keeps 124's plain
  hidden picture whatever the style, and Preview and Party are unaffected.

- [x] 126. **Random audio-first hotkey** - a Study hotkey (default `R`,
  rebindable in Settings > Hotkeys) that marks the current card Audio first
  with the Random style in one press, without opening the Edit card panel.
  Pressing it again on a card already marked Random clears the mark; a card
  marked with another style switches to Random. A short "Audio first: Random"
  or "Audio first off" note shows over the player, and the edit panel's badge
  updates. Before the answer is revealed the picture hides at once with a
  random style; after it, the mark applies from the next showing. Study only,
  since Listen ignores styles. Uses the existing `POST /api/cards/audio-first`
  route: no server or schema change. Also fixes a 124 bug where Study's edit
  form showed without Edit card being pressed and vanished when Audio first
  was clicked, hiding the style picker.

- [x] 127. **Party host three-column revamp** - rearrange `/party/host` after
  `blueprint/reference/party-host-revamp/`, restyled with the app's own tokens.
  Left: up next, the queue, a grid of pinned controls, and the transport
  (previous, play/pause, next, skip to end, progress). Middle: the scoreboard
  as the main surface, with -1/+1/+2/+3 per player and add player. Right: the
  current song's answer and stored anime details (cover, slot, song, artists,
  titles, season and year, format, AniList score, genres, tags, studios), host
  only. A "More options" pop-up lists every host action by section (Queue,
  Toggles, Reveal, Playback and session, Scoreboard), and the user chooses
  which ones are pinned to the left grid (kept in the browser). Uses only
  existing party commands and stored data: no server change, no new data, and
  no MAL score, member counts or play counts. The display is unchanged.
  - [x] 127a. **Three-column layout** - move today's panels into the new
    columns: queue and transport on the left, scoreboard in the middle, song
    info on the right. Settings panels that have no column yet stay reachable.
  - [x] 127b. **More options and pins** - the grouped pop-up, Edit pins, and
    the pinned-controls grid. It replaces the right-hand tab strip.
- [x] 128. **Party endless online tiers** - party's outside-library endless queue
  (112) honours the Study filters AnisongDB can apply and picks songs from a
  grid of AniList popularity rank and AMQ guess rate, adding a Very easy tier.
  Rows: top 500, 500-1000, everything else (AniList global popularity, the top
  1000 cached daily). Columns: guess rate 50+, 30-50, under 30; a song with no
  guess rate counts as 30-50. Very easy = top 500 and 50+. Easy = top 500 and
  30-50, or 500-1000 and 50+. Medium = top 500 and under 30, 500-1000 and
  30-50, or the rest and 50+. Hard = 500-1000 and under 30, or the rest and
  under 50. Random ignores the grid. Catalog songs arrive in chunks of 5.
  Online only, party only. Decided at intake: Very easy is offered only for
  songs outside the library (library songs store no guess rate); filters
  AnisongDB cannot apply are dropped with a note rather than checked after
  fetching; in-library endless is unchanged. No `project-plan.md` change: it
  extends party mode's existing endless queue, like 112.
  - [x] 128a. **Filters for catalog songs** - OP/ED/Insert, format, year and
    season, genres and tags are sent to AnisongDB's random-song request; AniList
    score, studio, anime list and tag rank cannot be, and the panel says so.
  - [x] 128b. **Popularity x guess-rate grid** - a cached top-1000 ranking
    (AniList id, MAL id, rank), the Very easy tier, and per-cell picking: the
    top-1000 cells pick random shows and batch-fetch their songs through
    `mal_ids_request` with the cell's guess-rate range and the 128a filters;
    the "everything else" cells use the random-song request and drop top-1000
    shows.

- [x] 129. **Listen lyrics (pseudo karaoke)** - on `/listen`, a remembered
  Lyrics toggle shows the playing song's lyrics in time with the clip: the
  current line highlighted with the lines around it, each in Japanese and
  romaji (each language can be turned off), the romaji made locally by
  kuroshiro. Lyrics come from LRCLIB (lrclib.net, free, no key), are fetched
  when a song first plays and saved in SQLite, so a song played before works
  offline. The version whose length is closest to the clip is preferred (TV
  size over full size). A wrong match can be swapped for another version and
  the timing shifted, both saved per song. Lyrics without timestamps show as
  plain scrolling text. Library songs only: catalog requests (122) show none.
  Follows Hide Info, since lyrics can give the song away. Decided at intake:
  Listen only (Study would give answers away), no furigana over lyrics at
  first, cached like 118's default stories. Amends `project-plan.md` §3
  (Listen mode bullet), §4 (Song lyrics bullet) and §5 (LRCLIB).
  - [x] 129a. **Lyrics fetch and cache** - an LRCLIB client, a `song_lyrics`
    table (one row per song, including "checked, none found"), a timed-lyrics
    parser, a scorer that ranks versions by script and length, romaji
    conversion, and `GET /api/lyrics?songId=`. Online only to fetch. No UI.
  - [x] 129b. **Karaoke panel on Listen** - the Lyrics toggle in Listen's
    Display menu, the synced panel that follows the song in front during a Mix
    overlap and works with random start and the play-length setting, Japanese
    and romaji switches, and Hide Info.
  - [x] 129c. **Fix a bad match** - pick another LRCLIB version from a list,
    and shift the timing in 0.5s steps (with a reset), saved per song.

- [x] 130. **Karaoke overlay on Listen** - an "On video" choice under Listen's
  Lyrics toggle (remembered, off by default) that moves the lyrics from the
  band onto the picture, karaoke-style: the current line near the bottom of the
  frame with a colour fill sweeping across it from the line's start stamp to the
  next line's (capped so a long instrumental gap does not crawl), and the next
  line dimmer above or below it. Japanese and romaji rows follow the existing
  language switches, outlined text so it reads on any picture. Uses 129's
  line timings and per-song offset, follows the song in front during a Mix
  overlap, sits above the player's controls, follows Hide Info, and hides
  while Details or the Japanese breakdown is open. Plain (untimed) lyrics,
  "no lyrics", loading and error states stay in the slim band. Fix stays
  reachable as a small chip on the overlay. Decided at intake: line-level
  sweep only, since LRCLIB has no per-syllable timing; true syllable karaoke
  from kara.moe's karaoke files is not part of this and would need its own
  licence and coverage check. Amends `project-plan.md` §3 (Listen mode
  bullet).

- [x] 131. **kara.moe karaoke lyrics** - Listen's lyrics come first from
  kara.moe (the Karaoke Mugen base, ODbL 1.0), whose `.ass` files time every
  syllable, with LRCLIB (feature 129) kept as the fallback. A song is matched
  by AniList id plus OP/ED type and title, preferring the length closest to the
  clip (kara.moe karaokes are usually TV size). Decided at intake: kara.moe
  files are romaji only, so with kara.moe the Japanese switch has nothing to
  show and only romaji is swept; Fix can switch a song back to LRCLIB for
  Japanese. Fetched on demand and cached per song, never bundled; online only
  to fetch. Amends `project-plan.md` §3 (Listen mode bullet), §4 (Song
  lyrics) and §5 (kara.moe).
  - [x] 131a. **Fetch, parse and cache** - server only: kara.moe search and
    `.ass` download, a parser for the `karaoke` timing lines (skipping
    generated effect lines), the source and per-syllable timing stored with
    the song's cached lyrics, kara.moe tried before LRCLIB. No UI change.
  - [x] 131b. **Syllable sweep** - the overlay (130) and band (129b) sweep
    kara.moe lines syllable by syllable; LRCLIB lines keep 130's line sweep.
  - [x] 131c. **Fix lists both sources** - the Fix window (129c) lists
    kara.moe and LRCLIB versions, and the timing shift applies to either.

- [x] 132. **Mobile layout** - the main app (not party mode) is usable on a
  phone. At 820px wide and below the rail becomes a bottom tab bar (Home,
  Study, Listen, Cards, Decks, and a More menu for Kanji, Stats and Settings)
  clear of the iPhone's home indicator, each page scrolls as one page instead
  of fitted panes, and pop-ups open as bottom sheets with their main buttons
  pinned. Videos play in the page instead of going fullscreen on iPhone
  (`playsinline`), scrubbing follows a finger, and the volume slider hides
  where the browser ignores it. A phone on its side scrolls Study and Listen so
  the picture takes nearly the window. Built ad hoc in chat on 2026-12-15 and
  logged here afterwards, as 39 and 40 were. Presentation only: no data, route
  or server change. Amends `project-plan.md` §7 (App layout bullet).

- [x] 133. **Party endless filter pools** - party's outside-library endless queue
  (112, 128) obeys the filter window. AniList picks random shows matching the
  show filters (year, season, score, format, genres, tags with their minimum
  relevance) within the difficulty's popularity bands, AnisongDB returns all of
  those shows' songs in one request, and songs are drawn from that pool in
  memory. A filter change builds a new pool; a pool running low is topped up in
  the background; a narrow filter uses everything that matches and says how many
  songs that is. "Mix themes by amount" becomes a chance per song (70/30 means
  each next song is an opening 70% of the time), in and outside the library, and
  uses the other type when one runs out. With AniList down it falls back to 128's
  method and says which filters are not applied. Party only, online only for
  outside songs, no schema change and no `project-plan.md` change, like 112 and
  128.
  - [x] 133a. **Show pool and theme mix** - the pool with every AniList show
    filter, the mix in both endless modes, and the notes on the host panel.
  - [x] 133b. **Studio and anime list** - apply both to outside songs. The anime
    list filter keeps only library shows today, so it must keep the whole list.

- [x] 134. **Party library browser** - browse the library from the party host the
  way the main app does. A "Browse library" button in Add songs opens a large
  pop-up with artists, anime, decks and songs, each searchable; opening an
  artist, anime or deck lists its songs. Every row has add buttons and a
  checkbox, so one song, a whole deck, or a ticked selection can join the
  running queue. Library only, read only: it changes no cards, decks or
  schedules. No schema change and no `project-plan.md` change, like 108 and 127.
  - [x] 134a. **Browse and add** - the pop-up, its lists and search, opening an
    artist, anime or deck, and an add button per row.
  - [x] 134b. **Tick several and filter** - checkboxes with "Add selected", and
    the Study filters narrowing the lists.

- [x] 135. **Party title card blur** - before a party song plays, the host
  computer's own Claude Code looks at the first 15 seconds of its video and
  saves where the anime title, song name and artist show; the display blurs
  those areas until the reveal. Scans the current and next three songs, off
  until turned on, with a per-song status, review, blur strength and usage.
  The endless queue lists the next three songs.

- [x] 136. **Party endless difficulty mix** - tick several difficulties for the party
  endless queue and set what share of songs comes from each, in and outside the
  library. Each song rolls its difficulty by weight, like the theme mix, and the
  two combine. A difficulty with no songs left gives its share to the others and
  the host panel says so. In a library mix the bands do not overlap (Easy top
  500, Medium 500-1000, Hard the rest), and Very easy stays outside-library only.
  One ticked difficulty and Random pick as before. A difficulty change affects
  the songs added next and leaves the queue alone. No schema change and no
  `project-plan.md` change, like 112, 128 and 133.
- [x] 137. **New cards per deck** - each created deck sets how many never-studied
  cards it adds to Study per day (default 0), replacing the library-wide limit.
  Cards in no such deck stay out of Study until asked for; cards already
  started always come back.
- [x] 138. **Party multiple choice questions** - a dropdown asks the phones about
  the title, song, artist, studio, year or AniList score, with wrong names
  written by the local Claude Code; phones enter the year or score themselves
  and list who scored on the song.
  Plus Shift+B/X/V/L/M to set effects for the next song only.
- [x] 139. **Party AMQ mode and point values** - a host toggle that replaces the
  phones' buzzer with boxes for the anime, song and artist, with suggestions,
  plus an Opening / Ending / Insert choice with its number, and a Submit button
  that shows the host who is ready,
  graded at the reveal. The scoreboard's +1/-1 become per-song toggles for the
  anime, OP/ED number, song and artist, and Settings > Round sets what each of
  them, each multiple choice question, a right on, closest or near year or
  score guess, a correct or wrong buzz, and the scoreboard's +/- is worth.
- [x] 140. **Party vote to skip** - a host toggle that lets phones vote to skip a
  revealed song; more than half of the connected phones moves the game on. The
  scoreboards mark who voted with ">>".
- [x] 141. **Party session log, thanks screen and wide player page** - the host
  downloads a session log (every song, who scored, what for, what they
  answered); the results screen becomes a podium, the other scores and fun
  stats; tapping a song in a phone's log shows its show's openings and endings;
  and the player page uses a computer's whole window.
- [x] 142. **Party YouTube videos** - paste a link on the host panel to save a
  guess-the-anime video with `yt-dlp` and play it on the display like a song,
  with the host giving points question by question.
- [x] 143. **Party set lists** - fixed, ordered playlists of songs, made by
  typing songs in and loaded into the queue in order. Songs need not be in the
  library, and no study card changes.
- [x] 144. **Set list from a YouTube video** - read a saved video's own answer
  screens, match each song, and save them as a set list after the host has
  checked the ones that did not match.
- [x] 145. **Party online join link** - start, watch and stop the Cloudflare
  tunnel that lets players join from anywhere on the host panel, closing it
  with the party server.
- [x] 146. **Party song popularity** - an endless choice of Any, Liked or
  Favorites, from how many AnimeThemes playlists a song is in, for library and
  online songs, saved with a setup.
- [x] 147. **Party host video copy** - on a YouTube video the host panel
  shows a private copy that follows the display until the host uses its own
  controls (play, scrub, -10/-5/+5/+10s, 2x, sound), then says how far ahead or
  behind it is until Sync. For checking a buzz against an answer shown later.
- [x] 148. **Party title scans by difficulty** - automatic title card scans only
  take shows at a ticked difficulty (Easy: AniList's 500 most popular shows,
  Medium: the next 500, Hard: the rest), Medium and Hard by default, to use
  less of the Claude allowance. Saved scans and ones the host asks for are not
  affected. YouTube jump buttons become -10/-5/+5/+10s.
- [x] 149. **Party player page: big buzzer and points** - phones drop the
  scoreboard for a line under the player's name with the points they got on this
  song and what for. One large square buzzer stays in the same place through
  every state, panels get the host panel's lifted colours, and each song in the
  log lists who got which points.
- [x] 150. **Party remove everyone** - a "Remove everyone" button beside Reset
  scores takes every player off the scoreboard, signs their phones out and
  starts a new game. Kick is now called Remove, the same for phones and
  typed-in players.
- [x] 151. **Party failed song fixes** - Retry download and Switch source show
  right on a failed song in Now playing and Up next, and in the menu of any
  song in the queue, played ones included.
- [x] 152. **Party wider scoreboard, buzzer reset and phone view** - the display scoreboard starts wider and its width can be dragged during a game; "Reset buzzers" lets everyone buzz again on the same song; "Phone view" on the host panel shows any player's phone live, look-only.
- [x] 153. **Party video answer key** - Claude reads the answers a saved YouTube video shows and when, and the host panel shows the answer to the question now playing above a timeline of all of them, private to the host.  Same day: the host's copy can stay a set number of seconds ahead of the display, and whoever answers on a video waits a few seconds (4 by default) before buzzing again. 2027-01-02: each answer has "To display", and the host's copy "Move display here", to move the display to that point of the video.
- [x] 154. **Party fixes and live options** - Vote to skip plays the song's last seconds under "Skipping to next", openings show their overall number and versions on the reveal, AMQ mode takes a parent series and several artists, and picks can change until the reveal. New options: clear the queue, downloaded clips only, a timed or whole-song buzzer lock, automatic effects by difficulty, live bubble settings, and song and artist colors. 2027-01-02: a Text shadow slider for the display's panels, off by default.
- [x] 155. **Party lab** - `bun run party:lab` opens a test party on one screen: the display, the host panel, and up to 20 separate phones or bots, on a throwaway copy of the library. 2027-01-02: its panels can be moved and resized.
- [x] 156. **Party show list on screen** - A host toggle puts the revealed show's openings and endings on the display, scrolling as the host scrolls.
- [x] 157. **Party resizable host panels** - Host panels shrink and scroll inside when a column runs out of room, and each can be dragged taller or shorter by its bottom edge.
- [x] 158. **Party looting mode** - Before a quiz, everyone's phone drops into one big box scattered with mystery cards. Players walk up to a card to see its anime title and collect it; the collected songs then become the quiz, with bonus points for scoring on a song you collected. 2027-01-02: the quiz can be limited to a number of songs, shared evenly between players.
  - [x] 158a. **Box and movement** - The server's rules for the box (size, speed, walls) and moving around in it on phones with a thumb joystick or keys, everyone seeing each other. Tested with 20 lab bots.
  - [x] 158b. **Songs and bags** - Real songs scattered in the box from the endless choices, one per show. Titles show up close, the first to grab a card owns it, and a full bag drops one to take another.
  - [x] 158c. **Host panel and big screen** - The host's settings, timer, and who holds what; the display shows the whole box with everyone in it.
  - [x] 158d. **Quiz and bonus** - Start turns the collected songs into the queue in random order, adds the owner's bonus by itself, and names the owner at the reveal.
  - [x] 158e. **Towers** - Places on the map holding five songs at once: up close a player sees all five and picks one, and the rest stay for whoever comes next. The host sets how many towers there are.
  - [x] 158f. **Terrain** - Rivers that can only be crossed on bridges, with ponds and rocks to walk around, on a new map every time, in eight layouts and five colour themes. The display shows the map without saying where anyone is.
- [x] 159. **Party random effects** - A Random button in the host's Effects panel that, with Keep for every song, gives each song its own effect, a random bubble look, and Clear over working for every effect.
- [x] 160. **Party end of the game** - Show results and End game become one step: the song plays out and pauses under the results, which stay until a new game. The host can save a screenshot of the display, and phones get a thank-you with the song list to save.
- [x] 161. **Party team event** - A short event in the middle of a normal night: everyone is put on a random team and plays a set number of songs from one category (such as isekai), each right answer counting once for the team and in full for each member. The TV shows the draw, the team scores, the winners, and everyone's own score going up; then Endless carries on where it was.
- [x] 162. **Party endless spacing** - Endless playlists mix difficulties evenly with no two hard songs in a row, and a series sits out for 100 songs once it has played, remembered from one party to the next. Automatic effects by difficulty gain "Random effect, muted".
- [x] 163. **My decks** - Study starts empty and only serves the artists, anime and created decks added to My decks, listed with their new, learning and review counts and a new-cards-a-day number each.
- [x] 164. **Grading per deck in My decks** - What a deck is graded on is chosen in Study instead of on the Decks page, for artists and anime too, and the same deck can be added again with a different grading. A session shows new, learning and review counts like Anki.
- [x] 165. **Each skill learned on its own** - Anime title, song name, OP/ED number and artist each keep their own progress. A deck asking for several asks a song only for what is still due, and marks each part separately.
- [x] 166. **Hidden picture per deck** - Each deck in My decks can hide its picture (hidden, blur, pixelate, peephole or random) until the answer is shown, without marking its cards.
- [x] 167. **Music player on Listen and Study** - Party mode's music player as bars moving with the song: a remembered toggle in Listen's Display menu, and in Study whenever the picture is hidden.
- [x] 168. **Random start and Auto reveal per deck** - Both are set under a deck's gear and remembered for that version of the deck; the Display menu changes the same setting.
- [x] 169. **Christmas theme** - The main app takes party mode's holiday look by default: snow, lights, green plaid and candy-cane stripes. Settings > Appearance switches to Midnight, the black look.
- [x] 170. **Openings and endings on Study and Listen** - The list of a series' openings and endings, in Details and in a popup (H). Lists are saved on this computer, and a row can be previewed, added to the library or downloaded.
- [x] 171. **Own schedule per deck** - A deck in My decks can keep its own progress instead of sharing it with other decks, starting from its current progress or from zero.
- [x] 172. **Change a slow song at once** - Audio only and Switch source show as soon as a song starts loading or downloading. A download gives up only when nothing arrives for 30 seconds.
- [x] 173. **Halloween and Pastel themes** - Two more looks in Settings > Appearance: a purple night with pumpkins and bats, and a light pink one with clouds and petals. Christmas stays the default.
- [x] 174. **Discover in Listen** - A Discover choice in Listen that keeps playing songs you don't have, by a remembered mix of Very easy, Easy, Medium and Hard, or Random. A song you like can be added to the library, and to a deck, while it plays.
  - [x] 174a. **Endless new songs** - Discover beside All decks in Listen, the difficulty mix, and songs, series and artists resting between plays, remembered between visits.
  - [x] 174b. **Keep, hide and look back** - Add to library with an optional deck that stays picked, Not interested, and a Recently played list with Play again, Add and taking back Not interested.
- [x] 175. **Answer card on Study** - After each answer Study can show party mode's reveal card over the video, see-through, resizable, in one of party's themes, instead of turning to the details. On a phone it sits under the video. Full details stays the default; Just the bar shows neither.
- [x] 176. **Type missed answers** - An off-by-default choice in Typed Answers' settings: after a miss, each missed part has to be typed out in full before the next song. The grade stays a miss.
- [x] 177. **Enter picks the top match** - An off-by-default choice in Typed Answers' settings: Enter fills in the first suggestion without an arrow key, and Enter again submits.
- ~~178. **Thin quick controls and pinned section**~~ - abandoned 2027-01-01. Built, then taken back at the user's request: one row hid most of the controls. Number retired, not reused.
- [x] 179. **Snow on/off** - A switch for the falling snow in the Christmas theme, in the main app and on the party display. The lights stay.
- [x] 180. **Big panel view** - Shift+Q (queue), Shift+I (song info), Shift+S (scoreboard) and Shift+C (controls and effects together) open that host panel in a large pop-up, as does double-clicking its title or empty space. Esc closes it.
- [x] 181. **Better snapping on the display** - Arranging the party display gets a finer grid with a choice of spacing, and pieces snap by any edge or their center to the grid, each other, and the middle of the screen.
- [x] 182. **Phone view: join and grid** - The host can add a player from Phone view, play as them there, and see every phone in a grid or only the ones picked.
- [x] 183. **Saved sessions** - Party sessions are kept and can be looked back on. History starts once this is built.
  - [x] 183a. **Save a session** - Saved by itself on reaching the "Thanks for playing" screen, or any time with a Save button.
  - [x] 183b. **Past sessions** - A list of saved sessions with their songs, scores and who got what, and Replay to play the same songs again.
  - [x] 183c. **Stats sheet** - A spreadsheet-like tab with editable values: sessions and average points per player, songs played, and how often each song has played. Players are matched by name, and two names can be merged.
- [x] 184. **New "Thanks for playing" screen** - One large scoreboard fills in from last place to first, confetti bursts when the winner lands, and the fun stats rotate along the bottom, with all-time stats from 183.
- [x] 185. **Cleaner party host panel** - A second panel style, Focused, chosen in Settings > Layout; the usual one (Classic) stays the default. Playback sits in one bar along the bottom with a large button for the next step, the queue starts at the next song, and the scoreboard opens with Shift+S. Any panel can be kept on screen or taken off.
- [x] 186. **Import a whole list** - "Import list" on Cards and Decks: every show of an AniList or MyAnimeList Completed list starts ticked and Import all adds their songs, with openings, endings and inserts to choose from, and repeats and other versions of a song left out. It waits when a song site is busy, and can be stopped and carried on.
- [x] 187. **Import a list as a deck** - The import window can put the whole list in a deck of its own, such as "Yui's AniList", and add it to My decks. Songs already in the library join with their progress. Importing the same list again tops up the same deck, even after a rename.
- [x] 188. **Keep a song as audio** - Choosing Audio only on a slow or failed video keeps that song as audio until the page is refreshed, and asks whether to always play it as audio. The choice can be changed later from the card's edit options.
- [x] 189. **AnimeThemes preferred** - A Clip source choice that plays a song from AnimeThemes when it has it and from AnisongDB when it doesn't, in the main app and in party mode. Move cards now works in both directions, so existing cards can switch too.
- [x] 190. **Movie credits standings** - The final standings leave the clip in view: scores at the bottom left with a large winner's name, and every fun stat rolling up the right side like film credits, in random order on a loop. Adds 15 new stats about the players.

## Plan maintenance

Not features and not build targets - documentation drift to correct in
`project-plan.md` whenever it is next edited. Deliberately plain bullets,
never checkboxes, so `/feature` can't mistake one for the next item to build.

- ~~`project-plan.md` §7 (UI/UX) omitted Hide Cover (feature 44) and the Auto
  Reveal control (features 38/46) from the study screen's display toggles.~~
  Corrected 2026-09-02; §7 now lists both. Kept here as a worked example of
  what belongs in this section.
- ~~`project-plan.md` §7 described the study screen as having an `E`-hotkey
  immersive mode with a bottom bar (build 53), and `project-overview.md`
  described build 31's overlay as live on `/study` in several places.~~
  Corrected 2026-09-04. Build 53 was rolled back and a follow-on fix removed
  `/study`'s immersive and expand modes entirely; the mechanism survives only
  in `CardPreviewModal`. Both docs now say so.
- ~~`project-overview.md` described builds 57 and 58 as "not yet built" though
  both were checked off here and archived, and both it and `project-plan.md`
  §5 named Jikan as the MyAnimeList list source.~~ Corrected 2026-09-13. The
  `mal-list-direct-lookup` fix (2026-09-12) replaced Jikan with MyAnimeList's
  own public list endpoint after MAL began refusing Jikan's scrape with a
  permanent 504, and `server/lib/jikan.ts` was deleted; both docs now say so.
  Item 58's own line below still describes the Jikan plan as approved at the
  time and is deliberately left as written, since the checklist records what
  was planned, not what the shipped code does.
- Build 53's checkbox is unchecked but it is not a pending build target: the
  feature was built, rolled back, and the surface it replaced no longer
  exists. Retiring the number (as 18, 25, and 32 were retired) or rebuilding
  it is an open roadmap decision, deliberately left to the user rather than
  resolved by a documentation pass.
