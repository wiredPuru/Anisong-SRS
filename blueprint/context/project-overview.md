# GAQ SRS - Project Overview

<!-- blueprint:source-hash 34ea6ba3d25ba2a4bf416ea9df2b452654abf3eefaf53f241a065fc8ca18d87a -->

> A personal, local-only Anki/Migaku-style spaced-repetition flashcard app for
> memorizing anime opening/ending songs, titles, and artists (AMQ trivia
> practice).

## Problem

Playing animemusicquiz.com (AMQ) well requires recognizing anime songs,
titles, and artists quickly. There's no purpose-built spaced-repetition tool
for this - general SRS apps like Anki aren't tailored to anime song trivia
(video/audio playback of the actual clip, multi-language title display,
artist/anime-based deck organization). This app fills that gap as a personal,
local training tool.

## Users

- **The project owner** - primary and only intended user for now.
- **Other AMQ players** - by extension, anyone who wants to run their own
  local copy against their own media library. Not a multi-tenant product: no
  accounts, no shared instances, no cloud sync (see Non-goals).
- **A party audience** - feature 86. The owner hosts a Guess the Anime game
  for a room or a stream from their own machine. The audience watches a
  screen; the host alone controls it, behind a password.
- **Party players** - feature 90 (built). People in the room join from
  their phones with just a name and buzz in. They get no account and cannot
  control the game; the host judges each buzz.

## Features

Build-plan order. Features 1-17 and 19-24 (the full MVP, manual decks, the
study-screen ambient glow, the home page/nav bar, Preview editing, delete
cleanup, pagination/search, Preview expand + ambient mode, the volume
slider, deck-detail Preview, Study's own expand toggle, and the
ambient-driven glass surface) are built and merged, as are 26-31 and 33-38
(global search find+add, clear-local-file, add-existing-cards-to-deck,
stats refresh+clear, native Japanese titles + split furigana toggle, the
immersive study mode, add-new-anime-from-a-deck, deck assignment from card
edit, library search + infinite scroll in all three sub-features, unifying
Preview's expand mode with Study's immersive overlay, bulk artist import
in its two sub-features - 37a artist search + theme resolution, 37b bulk
card creation + download - and the auto-reveal timer for Hide Info).
Features 39 and 40 (search-by-song mode and a study "cards left" counter)
were built ad hoc directly in chat rather than through the `/feature`
workflow, so they were missing from `build-plan.md` for a time; this
overview recorded them from 2026-08-31, and they were added to the
checklist retroactively on 2026-09-02 so both plans match what shipped. Features 18, 25, and 32 were each abandoned outright (see their
entries below) - all three numbers are retired, not reused: 18 was built,
then rolled back, then dropped; 25 was dropped before any code was
written; 32 was spec'd and partially implemented, then dropped before any
code was committed to master. Features 41 and 42 (a capped local cache for
streamed clips and a download fallback when playback fails) were added to
`build-plan.md` on 2026-08-31 and are now both built and merged. Feature 43
(a persistent Auto/Audio-only playback mode setting, unifying playback
choice with feature 41's cache behavior) was added to `build-plan.md` the
same day as a deliberate third attempt at the idea behind the abandoned
features 18 and 32 - resolved once per card load rather than reactively,
to avoid feature 18's overlapping-audio failure mode - and is now built and
merged. Features 44-46 (a cover image with a Hide Cover toggle, an audio
visualizer ring on the resulting spinning record, and an Auto Reveal
mode/settings-popup redesign) were added to `build-plan.md` on 2026-08-31
and 2026-09-01 and are now all built and merged, along with several
same-day fixes layered on top of 46 (Auto Reveal decoupled from Hide Info,
made pausable with playback, stopped from re-hiding an already-revealed
card, and given a working, properly-scaled countdown in immersive mode -
see feature 46's entry below). The Hide Video toggle (feature 10) is
deliberately unaffected by feature 44 - it keeps today's plain veil on an
otherwise video-capable card. Feature 47 (two new live-search categories -
Artists and Anime - in the nav bar's global search dropdown) was added to
`build-plan.md` on 2026-09-01 and is now built and merged. Feature 48
(standalone platform-agnostic packaging, in three sub-features 48a-48c)
was added to `build-plan.md` the same day and is now built and merged,
plus several fixes layered on top of it since (see feature 48's entry
below) - it revisits the idea previously scoped as feature 25 ("Standalone
desktop packaging"), which was abandoned 2026-08-30 before any code was
written; 48 is a new feature, not a reuse of that retired number, and
`project-plan.md`'s Deployment section (§8) was updated to match,
replacing its prior "no packaged build is planned" statement. Feature 49
(unifying card search with Add Card, in three sub-features 49a-49c) was
added to `build-plan.md` on 2026-09-02 and is now built and merged in
full, retiring the `/cards/new` route - a same-day follow-on also removed
`/cards`' leftover "Add card" header button, which after 49c only focused
the search box directly below it. Feature 55 (bulk add-all + download-all
parity for the Anime add-candidate group, matching what 49b already gave
the Artist group, plus extending both groups' bulk download to cover
audio as well as video) was added to `build-plan.md` on 2026-09-04 and is
now built and merged. Feature 50 (the Akiba Neon visual
redesign, in eight sub-features 50a-50h) was added to `build-plan.md` on
2026-09-02 and is now built and merged in full - a retheme and relayout
only, changing no data model, route, or server behavior. Adding it also
rewrote `project-plan.md`'s UI/UX section (§7), which had described the app
as "cute/moe, a little cartoony" with "rounded corners throughout" - feature
50 deliberately reverses both, and the app now matches §7 as written. Two
decisions were resolved mid-build and are recorded on the affected
sub-features rather than here: 50b kept 50a's rail on `/study` rather than
going rail-less, and 50c restyled feature 49's unified `/cards` search
instead of reinstating a separate Add-card page. One decision from the
original note was open and outside any single sub-feature: which of
the mockup's `1b`/`2a`/`2b` Study fullscreen/ambient-overlay candidates, if
any, should replace or complement feature 31's immersive mode -
none of 50a-50h touched it. Feature 53 answered it with `#2b`, was built,
then rolled back, after which `/study` lost immersive mode altogether, so
the question is now moot rather than resolved: there is no `/study`
overlay left to replace. Features 51 and 52 (previous-card
navigation and a study session log) were added to `build-plan.md` on
2026-09-03 and are now both built and merged; neither changed
`project-plan.md`, since both are additions to the existing Study screen in
the same session-only style as the Hide Video/Hide Info toggles (feature
10). Feature 53 (an immersive-mode redesign) was added to `build-plan.md`
the same day, resolving that still-open overlay decision by picking the
`#2b` "Bottom bar" candidate - reskinned to the app's shipped Akiba Neon
tokens rather than that candidate's own Nocturne tokens. It was built and
merged, then rolled back the same day, and a follow-on fix then removed
`/study`'s immersive mode entirely. It was abandoned outright 2026-09-18 -
not a build target, and its number is retired, not reused, joining
18/25/32. Feature 54 (a
version stamp plus a GitHub release check) was added and built on
2026-09-04, and is the point at which the project gained a unit test runner:
Vitest was installed the same day, so the logic-test gate in
`coding-standards.md` is now on rather than opt-in. Feature 55 (bulk
add-all + download-all parity for the Anime add-candidate group, and
extending both groups' bulk download to cover audio as well as video) was
added and built the same day. Feature 56 (free-text per-card notes,
Migaku-style, editable from every existing card-edit surface and shown in
`StudyInfoPanel` during Study and Preview) was also added and built
2026-09-04. Feature 57 (an ultrawide/large-screen layout cap) was added to
`build-plan.md` the same day after Study's aspect-locked video pane and
fixed-width info column were found to grow into unbounded dead space past
roughly 2560px of viewport width; it caps and centers the app's main
content column above that width, leaving every screen's existing
full-bleed look unchanged below it, and amended `project-plan.md` §7's
App layout bullet to record the exception. Feature 58 (importing a user's
public AniList/MyAnimeList Completed list as browsable anime add-candidates)
was added to `build-plan.md` on 2026-09-05 and is now built and merged; it
added a new §3 Features bullet and a §5 Tech line to `project-plan.md`. That
Tech line named Jikan, the unofficial no-key MyAnimeList wrapper it was built
on, and was rewritten on 2026-09-13 to name MyAnimeList's own public list
endpoint instead, after the `mal-list-direct-lookup` fix (2026-09-12)
dropped Jikan: MAL had begun refusing its scrape with a permanent `504`. See
feature 58's entry below. Feature 59 (a persistent Auto Download
setting) was added to `build-plan.md` on 2026-09-12 and is now built and
merged; it did not change `project-plan.md`, the same way feature 43's
Playback mode setting did not. Feature 60 (AnisongDB as the preferred OP/ED
metadata and clip-URL source, in three sub-features 60a-60c) was added to
`build-plan.md` on 2026-09-13 and is now built and merged in full. It amended
`project-plan.md`'s §3 "Anime & song lookup" bullet and added a §5 Tech line,
since it introduces a new external provider that outranks animethemes.moe
rather than merely extending it. Feature 61 (card deletion and bulk delete,
in three sub-features 61a-61c) was added to `build-plan.md` on 2026-09-13
and is now built and merged in full; it amended `project-plan.md`'s §3
"Flashcard CRUD" bullet. Feature 62 (a cute/moe soft retheme, in two
sub-features 62a-62b) was added to `build-plan.md` on 2026-09-14 and is now
built and merged in full. It replaces feature 50's Akiba Neon
look with a gruvbox-inspired soft dark palette (rose and light sky blue
accents), playful handwritten Japanese-capable fonts, and rounder corners, and
rewrote the first two bullets of `project-plan.md` §7 to put cute/moe ahead
of the Akihabara arcade style. Feature 63 (Temi, the app's mascot) was added
to `build-plan.md` on 2026-09-14 and is now built and merged; it added a §7 UI/UX
bullet to `project-plan.md`, reversing 62's "no mascots" scope note for
non-working surfaces only. Feature 64 (a Clip source setting, in three
sub-features 64a-64c) was added to `build-plan.md` on 2026-09-14 and is
built in full. It revises feature 60's "no new setting" decision, and amended
`project-plan.md`'s §3 "Anime & song lookup" bullet and §5 AnisongDB Tech
line. Feature 65 (typed anime answers on Study, with automatic grading, a
result/continue phase, and session score/combo) was added to `build-plan.md`
on 2026-09-15 and is now built and merged in full; it added a §7 UI/UX
bullet to `project-plan.md`. This paragraph did not record it at the time -
noted here retroactively, the same way 39/40's gap was recorded. Feature 66
(multi-category typed answers, in two sub-features 66a-66b) was added to
`build-plan.md` on 2026-09-19, extending feature 65 with an optional
sub-menu of additional guessable categories beyond the anime title (Song
name, Opening/Ending number), each scored as independent bonus points on
top of the existing anime-guess score/combo; only the anime-name result
still drives SRS scheduling. No `project-plan.md` change - it extends
feature 65's already-documented Study capability rather than a new product
direction. Feature 67 (dynamic, arcade-style scoring feedback on Study - a
travelling "+N" burst, a counting-up score chip, escalating combo emphasis,
and staggered bonus rows) was added to `build-plan.md` on 2026-09-19 and is
built and merged. It is presentation only, changing no point value,
grade, schedule, or stored shape, and needed no `project-plan.md` change for
the same reason feature 66 did not. Feature 68 (a deeper `/stats`, in four
sub-features 68a-68d) was added to `build-plan.md` the same day; it reads
only data already stored - `ReviewLog`'s `boxBefore`/`boxAfter` and the
clock time of `reviewedAt`, plus `Card`'s `box`/`streak`/`nextReviewAt` - so
it needs no migration and no `project-plan.md` change, §3's existing
"Review stats" bullet already covering the surface it deepens. All four
sub-features (68a-68d) are built and merged. Feature 69 (a GitHub-contribution-style study activity
heatmap on the Home dashboard) was added to `build-plan.md` and built the
same day, 2026-09-20; it is purely additive next to feature 50f's existing
"Last 30 days" panel, reads the same `ReviewLog.reviewedAt` data via the
same local-date grouping `server/utils/stats.ts` already uses, and needs no
schema change and no `project-plan.md` change for the same reason feature
68 did not. A same-day revision, made mid-build before the feature was
marked complete, defaults the panel to a single-month calendar highlight
(`app/utils/monthHeatmap.ts`, reusing the same fetched data with no extra
API call) rather than opening on the full 53-week grid, with a Month/Year
toggle - matching the `tab-seg` convention `/decks` and `/stats` already
use - to switch to the unchanged year view. Feature 70 (filtering cards
without an AnimeThemes.moe match, in two sub-features 70a-70b) was added to
`build-plan.md` on 2026-09-20; both sub-features are built and merged. It reads
`Song.animethemesThemeId`, which `resolveThemes()` (`server/utils/
themeSource.ts`) already sets to `null` exactly when a theme was resolved
via AnisongDB alone (no AnimeThemes.moe counterpart) - true across every
import path (anime, song, and artist import all hit the same "anisongdb"
branch) - so it needs no schema change and no new provider calls. It does
not touch Clip source (feature 64), which governs playback host only; this
is purely about which cards are visible/selectable in the library. No
`project-plan.md` change - it deepens §3's existing "Flashcard CRUD" bullet
rather than a new product direction, the same call feature 64 made. Feature 71
(per-deck grading criteria, in three sub-features 71a-71c) was added to
`build-plan.md` on 2026-09-22; all three are built and merged. It is the first change to
the scheduling model since feature 6a locked it: Leitner state becomes keyed by
`(card, criterion)` rather than by card alone, so a manual deck can be drilled
for song names without its passes moving the same card's anime-title schedule
in another deck. Unlike features 66-70 it did amend `project-plan.md` (§3's
Decks and Study session bullets, three §4 Data bullets), since a deck-level
configuration and a second scheduling dimension are a product direction rather
than a deepening of a documented one. Feature 72 (combined grading
criteria, in three sub-features 72a-72c) was added to `build-plan.md` on
2026-09-22; all three are built and merged. It widens feature 71's three criteria into any
combination of the anime title, song name, Opening/Ending number, and artist,
each combination its own Leitner track, still manual-deck-only. It amended
`project-plan.md` §3's Decks bullet, which listed the allowed criteria; the §4
Data bullets name only "grading criterion" and still hold. Feature 73
(importing cards from another deck) was added to `build-plan.md` on
2026-09-22 and is now built and merged. It copies every card of one or more
source decks (artist, anime, or manual) into a manual deck, from the
create form or an existing manual deck's detail view, by adding `DeckCard`
rows only. No `project-plan.md` change: §3's Decks bullet already lets a
manual deck hold any cards, so this speeds up filling one rather than
adding a product direction. Feature 74 (external source links) was added to
`build-plan.md` on 2026-09-23 and is now built and merged. It adds AniList and
AnimeThemes.moe links for a card's show and theme, but no AnisongDB link,
because that site cannot be linked into. No `project-plan.md` change: §4 already
covers anime and song metadata cached from AniList/animethemes.moe lookups,
which the two new slug columns are. Feature 75 (suggestions for every typed
answer box) was added and built 2026-09-23; no `project-plan.md` change.
Feature 76 (Study filters, in three sub-features 76a-76c) was added to
`build-plan.md` on 2026-09-25 and is now built and merged in full. It amended
`project-plan.md` §3's Study session bullet and §4's first Data bullet, since
filtering a session by anime metadata is a new Study capability backed by
newly stored anime fields.
Feature 77 (building a manual deck from Study's filters, in two sub-features
77a-77b) was added to `build-plan.md` on 2026-09-25 and is now built and merged in full. No
`project-plan.md` change: like feature 73, it is a faster way to fill a manual
deck, which §3's Decks bullet already allows to hold any cards.
Feature 78 (a season filter) was added to `build-plan.md` on 2026-09-25 and
is now built and merged. It amended `project-plan.md` §3's Study session bullet and
§4's first Data bullet, the same two feature 76 amended, since it adds a
filter and a stored anime field.
Feature 79 (Auto Reveal for typed answers) was added to `build-plan.md` on
2026-09-26 and is now built and merged. It reverses feature 65's rule that Auto Reveal
stays suppressed while Typed Answers is on. No `project-plan.md` change: §7
already describes Auto Reveal's popup, modes, and interval, and this only
removes a restriction on when they apply.
Features 80 (a library health check) and 81 (deck detail reusing the
`/cards` table and inspector) were added to `build-plan.md` on 2026-09-26; 80
and 81 are now both built and merged. Neither changes `project-plan.md`: 80 gathers existing
clear, download, re-source, and delete actions behind one scan, and 81
restyles an existing surface.
Feature 82 (one-click update, in two sub-features 82a-82b) was added to
`build-plan.md` on 2026-09-26. It reverses feature 54's "never downloads or
replaces itself" rule, so it rewrote `project-plan.md` §8's update paragraph:
the packaged app may now install a verified release on a restart the user
chooses, never on its own. Both sub-features are built and merged.
Feature 83 (library scan) was added to `build-plan.md` on 2026-09-26 and is
now built and merged. No `project-plan.md` change: like feature 80, it adds a
route into §3's existing Flashcard CRUD rather than a product direction.
Feature 84 (the Kai mascot overhaul, in five sub-features 84a-84e) was added
to `build-plan.md` on 2026-09-26. A new mascot, Kai, replaces feature 63's
Temi, and her sticker sheet (`blueprint/reference/mascot-v2/`) becomes the
look of the whole app, with a light Kai theme (the default) and a dark theme
retuning feature 62's gruvbox palette, chosen in a new Settings > Appearance
section. It reverses feature 63's rule that the mascot stays off working
surfaces. It rewrote the mascot and look bullets of `project-plan.md` §7.
All five sub-features are built and merged.
Feature 85 (insert songs, in two sub-features 85a-85b) was added to
`build-plan.md` on 2026-09-26; both sub-features are built and merged. It
reverses the rule,
recorded under features 60a and 76, that every import drops insert songs. It is
opt-in behind a persistent Settings toggle, default off, so nothing changes
until it is turned on. It amended `project-plan.md` §3's "Anime & song lookup"
bullet and §4's first Data bullet to name insert songs.
Feature 86 (Guess the Anime party mode, in six sub-features 86a-86f) was added
to `build-plan.md` on 2026-09-26 and is now built and merged in full. It is a
separate `gaq-party` binary, modelled
on ualkotob's guess-the-anime-playlist-tool, and the first part of the app to
listen beyond localhost. It amended `project-plan.md` §2 Users, §3 Features,
§8 Deployment, and two §9 Non-Goals bullets (shared-instance auth and "any AMQ
game mode beyond flashcard review"), since a host-run party game with a
password-locked LAN port is a new product direction.
Feature 87 (delete and bury from Study) was added to `build-plan.md` on
2026-09-28 and is now built and merged. It gives Study's Edit card panel a confirmed Delete and a
session-only Bury, with `E` toggling the panel. No `project-plan.md` change:
like features 51 and 52 it adds to the existing Study screen, and deleting a
card is already part of §3's Flashcard CRUD.
Features 88 (undo last review) and 89 (suspend cards) were added to
`build-plan.md` on 2026-09-28 and are both built and merged. Both amended
`project-plan.md` §3's Study session bullet and §4's Flashcards and Review
history bullets, since each adds stored state: 88 two before-review columns on
`ReviewLog`, 89 a suspended flag on `Card`.
Feature 90 (party players and buzzer, in four sub-features 90a-90d) was added
to `build-plan.md` on 2026-09-28; all four are built and merged. It amended
`project-plan.md` §2 Users, the §3 party mode bullet, §8's party deployment
paragraph, and §9's Non-Goals bullet, which had ruled out players answering on
their own devices: party players now join from their phones to buzz, while
typing or picking answers on a phone stays out of scope and the host still
judges. Decided at intake: a separate LAN player port (not the host port; a 4-letter
room code gated it at first and was removed 2026-10-03, so joining is by name only), a wrong buzz locks that player out for the rest of
the song and playback resumes, join info is text only (no QR code and no new
dependency), and joined players are the existing scoreboard's players.
Feature 91 (party display polish, in two sub-features 91a-91b) was added to
`build-plan.md` on 2026-09-29; both are built and merged. It changes only how the party display presents
scores and where its pieces sit. No `project-plan.md` change: it polishes
feature 86/90's existing display rather than adding a product direction.
Feature 92 (custom deck pictures, in two sub-features 92a-92b) was added to
`build-plan.md` on 2026-10-03. A created (manual) deck can carry an optional
picture of the user's own, shown on its `/decks` tile and detail header in
place of the tinted placeholder. Created decks only: artist and anime decks
are derived groupings with no row to hold one, and anime decks keep their
AniList cover. No `project-plan.md` change: §3's Decks bullet already lets a
manual deck exist, and this adds an optional display field, like feature 77.
Feature 93 (party Skip to end) was added to `build-plan.md` on 2026-10-03: a
host-panel button that jumps the current song to its last 3 seconds, with a
brief "Skipping..." indicator on the display. No `project-plan.md` change: it
is a control on feature 86's existing Now playing panel, like feature 91.
Feature 101 (Listen mode) was added to `build-plan.md` on 2026-10-07 and is built: a
`/listen` page that plays a deck, or all cards, in order or shuffled, with
Study's player and display toggles but no grading, scheduling or score. It
amended `project-plan.md` §3 with one Listen mode bullet, since it is a new
route rather than a control on an existing one.
Feature 102 (party kick and IP ban, in two sub-features 102a-102b) was added to
`build-plan.md` on 2026-10-10. The host can kick a joined player, signing their
phone out, and ban their IP from rejoining; bans live in memory and clear when
`gaq-party` restarts. No `project-plan.md` change: it is a control on feature
90's existing player management, like feature 93.
Feature 103 (configurable hotkeys, in three sub-features 103a-103c) was added to
`build-plan.md` on 2026-10-11. Study, Listen and Preview hotkeys become named,
rebindable actions saved in the browser, Space joins S as play/pause, and every
tooltip shows the key actually set. No `project-plan.md` change: it extends the
hotkeys §3's Study session bullet already describes.
Feature 104 (learning status, in two sub-features 104a-104b) was added to
`build-plan.md` on 2026-10-11. Cards gain a stored Known flag and a visible
New / Learning / Known / Suspended status, so songs the user already knows can
be taken out of the Leitner queue, singly or in bulk. It amended
`project-plan.md` §3's Study session bullet and §4's Flashcards bullet.
Feature 105 (artist link opens deck + catalog search, in two sub-features
105a-105b) was added to `build-plan.md` on 2026-10-11. Clicking the artist on a
card in Study or Listen opens, in a new tab, that artist's `/decks` page with an
"Other songs by this artist" section running the existing artist catalog search.
No `project-plan.md` change: it adds a link and a section to existing surfaces,
like features 74 and 98.
Feature 106 (anime title opens a Cards search) was added to `build-plan.md` on
2026-10-12. Clicking the anime title on a card in Study or Listen opens, in a
new tab, `/cards` with the search pre-filled with the anime's romaji title.
No `project-plan.md` change: it adds a link to existing surfaces, like
feature 105.
Feature 108 (host command bar) was added to `build-plan.md` on 2026-10-16.
Shift+P on `/party/host` opens a VS Code style command palette
that searches every host action, setting, and panel: a toggle such as Pixelate
flips and scrolls to its control, and a panel such as Add songs is jumped to.
No `project-plan.md` change: it is a control on feature 86/90's existing host
panel, like features 93 and 102.

Feature 115 (Listen Mix) was added to `build-plan.md` on 2026-10-29 and is
built. A remembered Mix toggle in Listen's Display menu enables five-second
crossfades with Autoplay, for full-song or selected play-length playback,
with normal advancement when the next clip is not ready. No
`project-plan.md` change: it is an incremental playback control on the existing
Listen page.
Feature 116 (Mix fade length and curve, in two sub-features 116a-116b, both
built) was added to `build-plan.md` on 2026-10-29: remembered Listen settings for the Mix
overlap length (2, 5, 8 or 12 seconds, default 5) and its curve (Smooth equal
power, the default, or Linear). No `project-plan.md` change: it refines
feature 115's existing control.
Feature 117 (Mix video dissolve, in two sub-features 117a-117b, both built) was added to
`build-plan.md` on 2026-10-29: during a Mix overlap the outgoing picture stays
under the incoming one and the incoming picture fades in over it, behind a
remembered Dissolve toggle (default on). No `project-plan.md` change: it
refines feature 115's existing control.

Feature 122 (Listen song requests) was added to `build-plan.md` on
2026-11-02 and is built and verified. Listen has library and online catalog
search, Play now and Play next, and a session-only request queue that
returns to the existing deck without changing its order. Catalog
requests create no library cards. Amended `project-plan.md` §3
(Listen mode bullet); no persistent data or deployment change.

Feature 123 (party mode reset) was added to `build-plan.md` on 2026-11-12
to rebuild the party UI around one minimal loop, cutting players, buzzer and
scoring. It was dropped on 2026-11-22 before any code was written, in favour of
feature 127, and its number is retired, joining 18/25/32/53. The
`project-plan.md` edits 123 had made (§2 Users, the §3 party bullet, §8's party
paragraph, §9's Non-Goals bullet) were reverted the same day: party players
joining by name and buzzing are part of the product again.

Feature 124 (audio-first cards) was added to `build-plan.md` on 2026-11-17 and is
built and merged. A
card can be marked Audio first, a stored per-card flag, for openings whose
visuals the user already knows: Study and Listen then start it with the
picture hidden while the audio plays, until the answer is revealed or the user
shows the video. It amended `project-plan.md` §3's Study session bullet and
§4's Flashcards bullet, since it adds stored state on `Card`, like features 89
and 104.

Feature 125 (audio-first styles) was added to `build-plan.md` and built on 2026-11-17. An
audio-first card also stores how Study hides its picture: Blind (124's veil,
the default), Blur, Pixelate, Peephole, or Random among the last three per
showing. Study only, decided at approval: Listen keeps 124's plain hidden
picture whatever the style. It amended `project-plan.md` §3's Study session
bullet and §4's Flashcards bullet.

Feature 126 (random audio-first hotkey) was added to `build-plan.md` and built
on 2026-11-20. A Study hotkey (default `R`, rebindable) marks the current card
Audio first with the Random style, or clears that mark, without opening the
editor. It also fixes a feature 124 bug in `StudyCardEditPanel`, where the
edit form's `v-else` chained to the new badge instead of the Edit card button.
No `project-plan.md` change: it adds a key to feature 124/125's existing Study
control, like features 87 and 103.

Feature 128 (party endless online tiers, in two sub-features 128a-128b) was
added to `build-plan.md` on 2026-11-22 and is built in full. Party's outside-library endless queue
(feature 112) sends the Study filters AnisongDB can apply (OP/ED/Insert,
format, year and season, genres, tags) with its random-song request, and its
difficulty becomes a grid of AniList global popularity rank (top 500,
500-1000, the rest, from a top-1000 ranking cached daily) against AMQ guess
rate (50+, 30-50, under 30, unrated counting as 30-50), with a new Very easy
tier for top-500 shows at 50+. Catalog songs arrive in chunks of 5. Very easy
is offered only outside the library, filters AnisongDB cannot apply (AniList
score, studio, anime list, tag rank) are dropped with a note, and in-library
endless is unchanged. No `project-plan.md` change, like feature 112.

Feature 129 (Listen lyrics, in three sub-features 129a-129c) was added to
`build-plan.md` on 2026-11-29 and is built in full. `/listen` gains a remembered Lyrics toggle that
shows the playing library song's lyrics from LRCLIB in time with the clip, in
Japanese and locally generated romaji, karaoke-style. It amended
`project-plan.md` §3 (Listen mode bullet), §4 (Song lyrics bullet) and §5
(LRCLIB), since it adds a new provider and stored data.

Feature 130 (karaoke overlay on Listen) was added to `build-plan.md` on
2026-11-29 and is built. An "On video" choice under Listen's Lyrics toggle moves the lyrics
onto the picture: the current line near the bottom of the frame with a fill
sweeping across it from its start stamp to the next line's (capped for long
gaps), the next line dimmer, outlined text, Japanese and romaji per the
existing switches. It reuses 129's timings and offset, follows the Mix front
song, Hide Info, and the flip cards; untimed, none, loading and error states
stay in the slim band, and Fix is a chip on the overlay. Line-level only:
LRCLIB has no syllable timing, and kara.moe's files would need a licence and
coverage check. Amended `project-plan.md` §3 (Listen mode bullet).

Feature 131 (kara.moe karaoke lyrics, in three sub-features 131a-131c) was
added to `build-plan.md` on 2026-11-29 and is built in full. Listen's lyrics come first from
kara.moe (the Karaoke Mugen base, ODbL 1.0), whose `.ass` files time every
syllable, with LRCLIB kept as the fallback. Checked at intake:
`kara.moe/api/karas/search?filter=` is public and returns `anilist_ids`, OP/ED
type, title, singers and duration (紅蓮華: AniList 101922, OP, 91s), and
`kara.moe/downloads/lyrics/<kid>.ass` needs no login; the raw syllable timing
sits in `Comment` lines with Effect `karaoke`, the `Dialogue` lines are
generated effects. Decided at intake: kara.moe files are romaji only, so with
kara.moe the Japanese switch has nothing to show; Fix can switch a song back
to LRCLIB. Amended `project-plan.md` §3 (Listen mode bullet), §4 (Song lyrics)
and §5 (kara.moe).

Feature 132 (mobile layout) was built ad hoc in chat on 2026-12-15 and added to
`build-plan.md` afterwards, as 39 and 40 were. At 820px wide and below the
main app gets a bottom tab bar, one scrolling page per route, and bottom-sheet
pop-ups, and videos play inline on iPhone. Party mode is unchanged. It amended
`project-plan.md` §7's App layout bullet, the same bullet feature 57 amended.

Feature 133 (party endless filter pools, in two sub-features 133a-133b, both built) was
added to `build-plan.md` on 2026-12-25. Party's outside-library endless queue
draws from an in-memory pool: AniList picks random shows matching the show
filters inside the difficulty's popularity bands, and AnisongDB returns their
songs in one request. "Mix themes by amount" becomes a per-song chance in both
endless modes. No `project-plan.md` change, like features 112 and 128.

Feature 134 (party library browser, in two sub-features 134a-134b, both built) was added to
`build-plan.md` on 2026-12-25. A large pop-up in the party host's Add songs
browses artists, anime, decks and songs with search, and adds songs to the
queue. No `project-plan.md` change, like features 108 and 127.

Feature 135 (party title card blur) was added to `build-plan.md` and built on
2026-12-25. Before a party song plays, `ffmpeg` and the host computer's own
Claude Code find the anime title, song name and artist anywhere in its video, and
the display blurs them until the reveal (the whole picture for a large or moving
title, `party-title-blur-whole-song` fix). Scans are saved in
`party_clip_censor` by clip content. Off until turned on. See
`blueprint/history/features/135-party-title-card-blur.md`.

Feature 136 (party endless difficulty mix) was added to `build-plan.md` on
2026-12-25. Several endless difficulties can be ticked together, each with an
amount that sets its share of the songs, in and outside the library. No
`project-plan.md` change, like features 112, 128 and 133.

1. **Data layer** - done. SQLite schema (Drizzle ORM) for anime,
   songs/themes, cards, and review history.
2. **Media library settings** - done. `/settings` - configure local/external
   folders the app reads clip files from.
3. **Anime & song lookup** - done. `/api/lookup/*` - search AniList and
   animethemes.moe (both GraphQL) and cache metadata (EN/Romaji/JP titles,
   artist, OP/ED themes) into the local DB.
4. **Flashcard CRUD** - done. `/cards` - create/edit/delete cards from
   looked-up song data; attach a local file and/or an animethemes.moe
   reference. Originally split across `/cards` and a separate `/cards/new`
   page; feature 49 folded that page's add flows into `/cards`' own search
   box and deleted the route. A same-day fix (2026-08-31) closed a
   duplicate-card gap: `POST /api/cards` (`createCard`) now rejects a
   second card for a song that already has one, and every add flow
   pre-marks an already-added song as "Added" (via `GET
   /api/cards/by-songs`) as soon as its anime/artist/song search result
   loads, instead of showing an addable button that would just error on
   click.
5. **Decks by Artist/Title** - done. `/decks` - automatic, query-time
   grouping of cards by artist or by anime title (no separate deck table).
6. **Study session** - the headline feature, split into three sub-features:
   - **6a. Leitner queue + review API** - done. `/api/study/next`,
     `/api/study/review` - the scheduling engine (no UI).
   - **6b. Study session UI** - done. `/study` - the actual session screen:
     video/audio playback, pass/fail controls, looping through the due-card
     queue.
   - **6c. Language display toggles** - done. Independently toggleable
     English/Romaji/Japanese+Furigana display on the study screen; added a
     Japanese morphological analyzer dependency.
7. **Review stats** - done. `/stats` - guess-rate tracking (overall and
   sliced by artist / by anime title), read from `ReviewLog`.
8. **Downloadable options for Cards** - done. A default download folder
   setting (`/settings`) plus a download action on `/cards` (including its
   add-candidate result groups)
   that pulls a card's `animethemesVideoUrl`/`animethemesAudioUrl` into the
   local media library and sets the matching local path.
9. **Deck export/import** - done. `POST /api/decks/export`/`/api/decks/import`
   bundle one deck (artist or anime) to a plain directory - `manifest.json`
   always, an `audio/` folder of copied local files only when requested,
   never video. Import is self-contained (no live API calls), idempotent per
   song (re-importing skips existing cards), and falls back to the
   manifest's stored remote URLs when no local file was bundled.
10. **Study session display toggles** - done. Session-only toggles on
    `/study`: Hide Video (`v`), Hide Info (`i`, blurs the info panel rather
    than removing it), and Start at random times (except the last 15
    seconds, re-rolled on every presentation of a card - including a repeat
    after a fail, not just a fresh card id). Reset every time a session
    starts; not persisted. Play/pause also picked up an `s` hotkey here.
11. **Card preview** - done. `/cards` has a "Preview" button per row (hidden
    for a card with no source) opening a modal that reuses
    `StudyMediaPlayer`/`StudyInfoPanel` as-is - playback, scrub, and the
    language toggles, no pass/fail or study-state writes. Closes via ✕,
    backdrop click, or `Escape`. Originally deferred on the separate
    `/cards/new` page; feature 49 retired that page, and all three of
    `/cards`' add-candidate groups now emit `preview` up to this same
    single modal instance. Its
    component lives at `components/card/CardPreviewModal.vue` (singular
    `card/`, not `cards/` - Nuxt's auto-import prefix-stripping needs the
    filename to start with the folder name, so plural `cards/` would have
    registered it as `<CardsCardPreviewModal>`).
12. **Anime cover art** - done. Fetches each anime's AniList cover image on
    lookup and stores it as a hotlinked CDN URL (not downloaded); shown as a
    thumbnail on `/cards` and on anime-type `/decks` (list, detail header,
    detail card rows) - never on artist-type decks, since an artist can span
    multiple anime with no single cover to show.
13. **Manual decks + library view** - done, in two sub-features:
    - **13a. Deck CRUD** - done. `deck` table; `POST`/`PATCH`/`DELETE
      /api/decks` create/rename/delete a manual deck (name trimmed,
      duplicate-checked); a third "Created" toggle on `/decks` lists them
      with inline rename/delete. A manual deck's detail view suppresses
      the export block, which still only covers artist/anime. It also hid
      "Study this deck" until the `study-manual-deck` fix (2026-09-14)
      added `{ type: "created"; id }` to `StudyScope`, so a created deck
      can be studied on its own.
    - **13b. Card assignment** - done. `deck_card` join table (own `id` PK
      plus a `(deckId, cardId)` unique, cascading both ways); `POST`/`DELETE
      /api/decks/cards` add/remove a card from a deck (idempotent both
      ways), `GET /api/decks/memberships` returns every card's membership
      in one query. `/cards` has a per-row "Decks" checkbox panel; `/decks`
      shows real card counts and a real card list per manual deck with a
      "Remove" action. Not offered inside `/cards`' add-candidate result
      groups (feature 49) - a just-added card picks the panel up from its
      own row once the local list refreshes. A same-day fix
      (2026-08-31) stopped that checkbox panel from rendering twice on
      `/cards` when a card's "Decks" panel was left open and then its
      "Edit" form was also opened - the edit form has its own copy of the
      panel, so the standalone one now hides whenever that card is being
      edited.
14. **Ambient video glow on Study** - done. A soft, blurred, color-sampled
    glow behind the video player on `/study`, active only while a real video
    frame is showing (not audio-only, not Hide Video); covers the whole
    background and is toggleable. Feature 44 later extended the "not
    audio-only" condition: an audio-only/cover-art card now also drives the
    glow, sampled from the anime's cover image instead of turning off - see
    feature 44's entry.
15. **Home page + navigation bar** - done. `/` - a launcher hub (links to
    Study, Cards, Decks, Stats, Settings - no live data) plus a persistent
    top nav bar, via a shared Nuxt layout, present on every page.
16. **Edit card metadata from Preview** - done. `CardPreviewModal` gained an
    edit mode: song title, theme slot (validated against `Song`'s
    `(animeId, themeSlot)` uniqueness), local video/audio paths, and artist -
    either rename the `Artist` row in place (affects every card built from
    any song by that artist, since `Song.artistId` is shared) or reassign
    the song to a different/new artist (get-or-create, only affects that
    song). `PATCH /api/cards` carries the new fields; `/cards`' existing
    local-path-only row edit is untouched, a second entry point to the same
    underlying capability.
17. **Delete card cleans up orphaned files** - done. `DELETE /api/cards`
    (`deleteCard`) now removes a deleted card's local video/audio files from
    disk, unless another remaining card's local path is the exact same file.
    Best-effort: a missing file or a filesystem error is swallowed, same
    degrade-gracefully behavior as everywhere else. Remote sources
    (`animethemesVideoUrl`/`animethemesAudioUrl`) are never touched.
18. ~~**Per-scope quiz-mode preference**~~ - abandoned 2026-08-29. Built,
    then rolled back the same day. A settings table keyed by study scope
    (artist id / anime id / "all" - manual decks excluded since `/study`
    can't be scoped to one yet), each independently settable to Auto /
    Audio-only / Video-only. Rolled back because its `forcedMode`
    mechanism let `StudyMediaPlayer`'s `mediaKind` change after playback
    had already started, causing two audio streams to play at once; a
    targeted fix didn't resolve it. See
    `blueprint/history/rollbacks/2026-08-29-18-per-scope-quiz-mode-preference.md`.
    Dropped from the roadmap entirely rather than redesigned - not a build
    target, and its number is retired, not reused.
19. **Library scale-up: pagination + search** - done, two sub-features:
    - **19a. Pagination** - done. Numbered pages, ~25/page
      (`PAGE_SIZE` in `server/utils/pagination.ts`), on the top-level
      `/cards` list, top-level `/decks` list, and the card list inside a
      deck's detail view, via a `Paginated<T>` server-side return shape
      (still current) and a shared `<Pager>` UI component - later fully
      superseded by feature 35's infinite scroll on all three surfaces;
      `Pager.vue` itself was deleted in 35c once nothing called it anymore.
    - **19b. Global search** - done. An autocomplete dropdown in the
      persistent nav bar (`/api/search`), searching `Card`s only - a result
      hands off to `/cards` via a shared `pendingCardPreview` `useState`,
      pre-opening that card's Preview modal on arrival. Originally also
      searched Artists/Anime/manual Decks and jumped to their `/decks`
      pages; narrowed to cards-only by a fix (see feature 26's entry below)
      after that deck-navigating behavior turned out to be unwanted UX, not
      the search bar's job.
20. **Preview expand + ambient mode** - done. `CardPreviewModal` gained an
    expand button that grows the modal to fill the viewport (in-page
    overlay via an `expanded` class, not the native Fullscreen API) and,
    independently, a minimal ambient-mode toggle (✨) reusing
    `StudyMediaPlayer`'s existing `ambient` prop. The ambient choice
    persists across Preview opens (`localStorage` key
    `gaqSrs:previewAmbient`) - the app's first persisted UI preference;
    everywhere else (Study's toggles) resets every session.
21. **Video volume slider** - done. A volume control in `StudyMediaPlayer`,
    covering both `/study` and `CardPreviewModal` since both share that
    component. The chosen level persists across sessions (localStorage),
    unlike Study's other session-only display toggles.
22. **Preview on deck detail card rows** - done. A per-row Preview button on
    a deck's detail card list (Artist/Anime/Created), reusing the existing
    `CardPreviewModal` from `/cards` unchanged.
23. **Expand toggle on /study's player** - done. A viewport-filling expand
    control for `/study`'s own video/audio player, separate from Preview's
    own expand (feature 20) since `/study`'s layout (video + side info
    panel + pass/fail controls) needs its own expand design.
24. **Glass surface, automatic with ambient mode** - done. `/study`'s
    player, `CardPreviewModal`'s panel, `StudyInfoPanel`, and shared UI
    chrome (nav bar, search bar, toggle/answer/expand buttons) turn
    translucent and frosted (`backdrop-filter` blur, via plain
    `--glass-surface` / `--glass-border` / `--glass-blur` tokens)
    automatically whenever that surface's own ambient-mode toggle is on -
    an `ambient-glass` class bound directly to each component's existing
    `ambient`/`ambientMode` state, plus a shared `data-ambient-glass`
    attribute (via `useAmbientGlass()`) so components outside that state's
    own tree (the nav bar) can react too. No separate theme setting, no
    persistence, no `/settings` UI. Redirected mid-build from an initial
    standalone Theme picker design (built, verified working, then found to
    read as pointless since most of the app barely visibly reacted to a
    separate toggle) before that version was ever merged. Active-state
    highlights (current nav tab, an "on" toggle, the selected language)
    use a border + glow instead of a solid fill, so they stay glass too.
25. ~~**Standalone desktop packaging**~~ - abandoned 2026-08-30. Never
    started - dropped from the roadmap by user decision before any code
    was written, so there was nothing to roll back. Not a build target;
    its number is retired, not reused. The idea had been a double-
    clickable, per-OS build (no Node/Bun/Nuxt install required) that
    started the local server and opened the user's default browser to
    it, with the SQLite database and media library settings moving to an
    OS-appropriate user-data directory. `project-plan.md`'s Deployment
    section (§8) was updated to match: it now states the app runs only
    via the developer workflow, no packaged build planned.
26. **Global search: find + add shows** - done. The nav search bar
    (`NavBar.vue`) falls back to `GET /api/lookup/anilist-search` when the
    local `Cards` group is empty, showing an "Add a show" dropdown group -
    a single full-width button per AniList match, same pattern as the
    `Cards` group's own result buttons. Clicking one originally navigated
    to `/cards/new?aniListId=<id>`, which read that param on mount and
    auto-triggered the existing `selectAnime` import flow - no new server
    routes, no duplicated theme-list UI. Pressing Enter in the search box
    (2+ characters) handed off to `/cards/new?q=<query>` instead, which
    auto-ran that page's existing manual AniList search. Feature 49c
    retired that page and repointed both at `/cards?q=<text>` (see feature
    49's entry). A same-day fix
    (`blueprint/history/fixes/narrow-global-search-to-cards.md`) removed
    the dropdown's Artists/Anime/manual-Decks groups entirely (search is
    cards-only now) and moved this fallback's trigger from the removed
    `anime` group to the `Cards` group being empty; placeholder text reads
    "Search Anime".
27. **Explicit "Clear local file" action on cards** - done. A "Clear"
    button next to each local video/audio path field (in both `/cards`'
    row edit and `CardPreviewModal`'s edit mode, feature 16) PATCHes just
    that field to `null` and deletes the file via the same
    `deleteFileIfUnreferenced()` helper feature 17's card delete already
    uses. That cleanup now runs for *any* explicit clear-to-`null` through
    `PATCH /api/cards` - including the pre-existing "blank the text input,
    then Save" flow, not just the new buttons - so both ways of clearing a
    path behave the same. The existing "needs at least one source"
    validation is unchanged and still blocks clearing a card's only
    remaining source.
28. **Add existing cards to a deck from the deck page** - done. Manual
    decks only (artist/anime decks are derived, not stored). A search box
    on a manual deck's detail view (feature 13a) queries the cards-only
    `/api/search` (feature 26's fix); each result shows "Add" or an
    "Added" badge, checked against `/api/decks/memberships`'s site-wide
    map (not the deck's own paginated card list) and attached via the
    same `POST /api/decks/cards` feature 13b's `/cards`-side checkbox
    panel already uses - initiated from the other direction, no server
    changes needed.
29. **Stats refresh + clear** - done. A "Refresh" button on `/stats` re-runs
    both existing stats fetches (overall summary + the active By Artist/By
    Title list) without a full page reload. A new `POST /api/stats/clear`
    route deletes every `ReviewLog` row (stats reset to zero; `Card.box`/
    `Card.nextReviewAt` are untouched, since those live on `Card`, not
    `ReviewLog`), gated behind an inline two-step confirm (this app's first
    confirm pattern - card/deck delete are both one-click) and disabled when
    there's nothing to clear.
30. **Native Japanese song titles + split Furigana toggle** - done. Adds a
    native-Japanese `titleNative` column to `Song` (alongside the anime
    title fields that already exist on `Anime`), populated from
    animethemes.moe's `song.title.native` field on import and exposed as a
    never-null `songTitleNative` on the shared `CardWithDetails` shape
    (falls back to `Song.title`, mirroring how `Anime.titleNative` already
    behaves). Splits the old single "JP + Furigana" toggle (feature 6c) on
    Study/Preview into an independent Japanese toggle plus a Furigana
    sub-toggle, applying to both anime and song titles.
31. **Immersive expanded study mode** - done. Replaces the retired
    "settings panel" idea (a version of this feature was built, then
    explicitly rolled back after several placement attempts didn't land -
    see the `study-player-polish` fix archive). An `E` hotkey toggles an
    immersive expanded mode that overlays everything that was on the side
    info card (titles, artist, language toggles - feature 6c, as split by
    feature 30) directly on the video instead of showing it beside the
    player, with Pass/Fail also part of the overlay. Unlike the earlier
    expand toggle (feature 23), staying immersive carries across moving to
    the next card rather than resetting per card - immersive state moved
    from `StudyMediaPlayer.vue` (remounts every card) up to
    `study/index.vue` (page-level, survives card transitions) to make that
    possible. The `i` hotkey keeps its existing blur behavior (feature 10)
    outside immersive mode; while immersive, `i` instead shows or hides the
    overlaid info entirely (no blur - a plain visibility toggle). The
    display toggles (Hide Video, Hide Info, Random Start, Ambient mode) and
    language toggles stay inline on the study screen either way, with the
    `H` hotkey + icon (from the `study-player-polish` fix) to hide/show
    them together.

    **No longer on `/study` as of 2026-09-03.** After feature 53's rollback,
    a follow-on fix (`remove-study-immersive-mode`) dropped the `E` hotkey
    and expand button from `/study` entirely; the page now passes
    `:immersive="false"` and does not pass `allow-expand`. The mechanism
    itself still lives in `StudyMediaPlayer.vue` and is still used by
    `CardPreviewModal` (feature 36), reached from `/cards` and `/decks`,
    so immersive mode is a Preview-only capability now. Everything above
    describes what `/study` did between features 31 and that removal.
32. ~~**Study playback-mode option**~~ - abandoned 2026-08-30. Spec'd and
    partially implemented (a `playbackMode` prop on `StudyMediaPlayer.vue`
    plus an immersive-overlay control), then dropped by user decision
    before any commit landed on master - nothing to roll back. Not a
    build target; number retired, not reused. Original scope: in the
    immersive overlay from feature 31, a session-only choice (not
    persisted per scope, unlike the abandoned feature 18) between
    Audio-only / Video-only / Any (locals preferred).
33. **Add new anime cards from a deck page** - done. A manual deck's
    detail view can create a brand-new card straight from an AniList
    lookup, not just attach cards that already exist (feature 28's job).
    Revised after first-pass review into a single unified search box
    (merged into the existing "Add cards" box) that searches local cards
    first and falls back to an AniList search - picking an anime never
    navigates away from the deck page; closing the flow (Cancel or Done)
    always lands back on the deck page, since the user never left it.
34. **Deck assignment from card edit / Preview edit** - done. A new shared
    `components/deck/DeckMembershipPanel.vue` (the manual-deck checkbox
    list, extracted from `/cards`' pre-existing standalone "Decks" panel)
    is reused in two more places: `/cards`' row edit form and
    `CardPreviewModal`'s edit mode (feature 16) - both wired to the same
    already-loaded `manualDecks`/`membershipsData`/`toggleDeckMembership`
    state, no new fetches. `/cards`' original standalone "Decks"
    button/panel is untouched and still works exactly as before; this adds
    a second, complementary entry point rather than replacing it.
35. **Library search + infinite scroll** - done, three sub-features
    (per-page search/filter plus scroll-triggered loading, replacing feature
    19a's numbered pagination one list surface at a time):
    - **35a. Cards library search + infinite scroll** - done. A search box
      on `/cards` narrows the list by song/artist/anime title; its
      numbered `Pager` is replaced by "load more as you scroll."
    - **35b. Decks library search + infinite scroll** - done. The same two
      changes applied to `/decks`' top-level list, per active tab (Artist:
      artist name; Anime: EN/Romaji/Native title; Created: deck name).
      Switching tabs clears the search box and reloads that tab fresh.
    - **35c. Deck detail search + infinite scroll** - done. The same two
      changes applied to the card list inside a selected manual/artist/anime
      deck's detail view (matches song title, artist name, or anime title
      across all three deck types via the same `cardSearchCondition`
      `/api/cards` already used). The five existing card-list mutations on
      that view (remove/edit/download/add-existing/add-new-anime) were
      updated to mutate the loaded list in place or reload fresh instead of
      refetching, so an infinite-scrolled position survives them. `Pager.vue`
      was deleted once this landed - it had no remaining callers. A same-build
      fix also corrected a pre-existing crash on the By Title/Created tabs
      (`deckItems` referenced an undefined `data` ref instead of `rawDecks`)
      and a mobile-only bug where the new search input lost focus/closed the
      on-screen keyboard on every keystroke (it was inside the same
      pending-gated block its own results list was, so a debounced refetch
      unmounted it mid-type - fixed by hoisting the input above that gate,
      matching how 35a/35b's own search inputs are already positioned).
36. **Unify Preview's expand mode with Study's immersive overlay** - done.
    `CardPreviewModal`'s own separate expand mechanism (feature 20 - grew
    the whole modal panel, video and info stacked, scrollable) is replaced
    by passing `:allow-expand`/`v-model:immersive` into its existing
    `<StudyMediaPlayer>`, reusing feature 31's immersive/overlay mechanism
    (info card over the video, `E` hotkey) unchanged - no changes needed to
    `StudyMediaPlayer.vue` or `StudyInfoPanel.vue` themselves. No Pass/Fail
    overlay in Preview (no quiz/review state there); immersive is
    unavailable while editing a card (expand button hides, `E` no-ops).
    Escape's existing two-step behavior (collapse immersive, then close)
    carries over, with `CardPreviewModal`'s own Escape-to-close handler
    gated on `!immersive` so the two `window`-level handlers don't both
    fire the same keypress.
37. **Bulk artist import** - done, two sub-features. A "search by artist"
    mode (originally on `/cards/new`, alongside that page's anime search;
    ported to `/cards`' Artist add-candidate group by feature 49b and the
    page retired by 49c) that pulls
    in an artist's entire animethemes.moe catalog across every anime they
    have themes in, instead of one anime at a time.
    - **37a. Artist search + theme resolution** - done. Finds an artist on
      animethemes.moe by name (`artistPagination(search: ...)`) and walks
      `performances -> song -> animethemes -> anime -> resources(site:
      ANILIST)` to collect every anime that artist has themes in, resolving
      each via the existing `fetchAnimeFromAniList` +
      `upsertAnime`/`getOrCreateArtist`/`upsertSong` pipeline
      `/api/lookup/import` already uses for a single anime - looped across
      all of that artist's anime instead of one picked by the user. A "By
      anime"/"By artist" mode toggle on the then-current `/cards/new`
      gated a parallel
      artist-search form; selecting a candidate shows a read-only preview
      list of every song/theme found grouped by anime - no `Card` rows
      created yet. Only the artist's own direct `performances` are
      resolved (not `memberPerformances` - themes credited to a different
      group the artist is a member of); an anime an AniList round-trip
      fails for is skipped rather than aborting the whole import, and a
      theme with no linked AniList anime is silently skipped.
    - **37b. Bulk card creation + download** - done. Per-row "Add" (reusing
      the same `addCard()` the anime-search flow already uses, its
      parameter type widened to a small structural shape both flows
      satisfy) and an "Add all" that loops every theme across every anime
      group via `POST /api/cards`, skipping any song already added so a
      re-click after a partial add can't create duplicate cards. A
      "Download all" (shown once a default download folder is set) loops
      every added card with a not-yet-local video, downloading them
      **sequentially** via feature 8's existing per-card download
      machinery, reusing that machinery's existing per-row progress bar -
      video only, matching the original feature note's own scope; per-card
      audio download stays available individually. An artist-added card is
      otherwise identical everywhere else in the app (Preview, Delete,
      download) to one added via the anime-search flow.
38. **Auto-reveal timer for Hide Info** - done. On `/study`, when
    Hide Info (feature 10) is active, an optional persisted "Auto Reveal"
    toggle blurs each new card's info as usual but automatically reveals it
    after a short, visibly counting-down timer - re-arming on every new
    card (including after a pass/fail advances the queue), not a one-time
    reveal for the session. `/study`-only; not extended to
    `CardPreviewModal`, which has no Hide Info toggle to begin with. A
    same-day fix (2026-08-31) synced the countdown to actual playback: it
    previously started on the media element's `play` event, which fires as
    soon as playback is requested even while a remote (not-yet-downloaded)
    clip is still buffering, so the timer could burn through dead air
    before anything was audible/visible. It now starts on the `playing`
    event instead, which only fires once the browser is actually
    rendering frames/audio, on both `StudyMediaPlayer`'s `<video>` and
    `<audio>` elements.
39. **Search-by-song mode on Add card** - done, built ad hoc in chat
    (2026-08-31), not spec'd through `/feature`. A third "By song" toggle
    on the then-current `/cards/new`, alongside its "By anime" (feature
    3/4) and "By artist" (feature 37) modes, letting a card be found
    directly by song/theme title instead of going through an anime or
    artist first. Feature 49a ported this to `/cards`' Song
    add-candidate group and 49c retired the page; the server side below
    is unchanged and still backs it.
    `searchSongsOnAnimeThemes()` (`server/lib/animethemes.ts`) uses
    animethemes.moe's global `search { songs { ... } }` query;
    `GET /api/lookup/song-search` wraps it read-only, and
    `POST /api/lookup/song-import` lazily resolves one chosen result into
    real `Anime`/`Artist`/`Song` rows (reusing the same
    `upsertAnime`/`getOrCreateArtist`/`upsertSong` pipeline features 3/37a
    already use) only when the user clicks it, reporting back an existing
    card via feature 4's duplicate-prevention check instead of erroring.
    All three search modes were also unified onto one shared query field
    (previously each had its own, so switching tabs looked like it wiped
    what you'd typed even though each tab's own text was in fact
    preserved) - now the same typed text carries across all three tabs.
40. **"Cards left" counter on Study** - done, built ad hoc in chat
    (2026-08-31), not spec'd through `/feature`. `/study` shows a live
    count of due cards remaining in the active `StudyScope` (all / by
    artist / by anime) next to the existing "Card N this session"
    counter. `getDueCardCount()` (`server/utils/cards.ts`) shares its
    due/scope/daily-new-card-limit condition logic with the existing
    `getNextDueCard()` (factored into one `dueCardCondition()` helper so
    the two can't drift); `GET /api/study/next` now returns `dueCount`
    alongside the next card, so the count updates after every pass/fail
    with no extra requests. A failed card returns to box 1 with its
    0-day interval and stays immediately due, so the count holds steady
    while stuck on one card rather than decrementing - a deliberate
    choice, since "how many distinct cards still need a passing review"
    is the useful signal, not a raw review tally.
41. **Configurable local cache for streamed clips** - done. A size-capped
    local disk cache (`nuxt-app/.data/stream-cache/`, gitignored, keyed by a
    sha256 hash of the remote URL) for remote animethemes.moe video/audio
    clips played directly from the CDN (not local-file cards, which are
    already local). `GET /api/media/stream` proxies a remote URL through
    the cache with full byte-range support (scrubbing works exactly as for
    local files), fetching and saving on a miss and serving the cached copy
    on a hit; concurrent requests for the same uncached URL (a prefetch
    racing a real play) dedupe to one fetch. Caps total cache size at a
    configurable amount (`streamCacheMaxBytes` on `MediaLibrarySettings`,
    default 1GB, adjustable in Settings), evicting oldest-accessed-first
    (filesystem `atime`) once over budget - lowering the cap re-runs
    eviction immediately rather than waiting for the next write. Both the
    stream route and the prefetch route below host-allowlist their `url`
    param to `animethemes.moe` and its subdomains, so neither can be used
    as an open URL proxy. Also prefetches in the background via `POST
    /api/media/prefetch`: a card's own clip as soon as it loads (in Study
    or Preview), plus - in Study only, since Preview has no queue - the
    next 2 upcoming due cards, so clips are typically already cached by the
    time the queue actually reaches them. The lookahead is a best-effort
    snapshot, not a live prediction - a wrongly-guessed prefetch is
    harmless, just an occupied cache slot.
42. **Download fallback when playback fails** - done. When a card's
    video/audio clip fails to load during Study or Preview, `StudyMediaPlayer`'s
    error state shows a "Download video" / "Download audio" option (for
    whichever remote source exists and isn't already local), reusing the
    existing per-card download action (feature 8) instead of leaving a
    dead-end error message. A successful download's new local path flows
    back up through a `local-path-updated` event (translated, for Preview,
    into `CardPreviewModal`'s existing `updated` event) so the calling page
    patches its own card state - `/study`'s in-memory current card, or the
    same `updated` handler `/cards` and `/decks` already had
    for edits - and the error clears the instant the media source actually
    changes, no reload needed. A card whose failure is a broken *local*
    file (a path already set, but 404s or won't decode) is out of scope
    here - feature 8's download route refuses to download over an existing
    local path, so that case still needs the existing Clear-then-redownload
    flow (feature 27).
43. **Playback mode setting (Auto / Audio only)** - done. A persistent
    Settings-page default, not per-session or per-scope, that governs both
    what plays and what feature 41's cache fetches/stores. Auto (default)
    keeps today's behavior (video when available, else audio); Audio only
    forces every card to audio-only regardless of a local/remote video
    source, and stops the cache from prefetching or storing video going
    forward - trading video playback for lower local storage/bandwidth use.
    A third attempt at an idea tried twice before (see features 18 and 32) -
    resolves once, from an `await`ed fetch completed before a card's player
    ever mounts (`StudyMediaPlayer`'s `mediaKind`/`quizType`, plus
    `resolveRemotePrefetchUrl()` for both the current card and feature 41's
    2-card lookahead), and is editable only on `/settings` - never inline on
    `/study` - so nothing can change it reactively mid-playback, specifically
    to avoid feature 18's overlapping-audio rollback cause. Wired into both
    `/study` and Preview (`CardPreviewModal`, via `/cards` and `/decks`).
44. **Cover image for audio-mode cards, with a Hide Cover toggle** - done.
    For a card with no video actually playing this session - naturally
    audio-only, or forced there by feature 43's Audio Only setting -
    `StudyMediaPlayer` shows the anime's cover image (`animeCoverImageUrl`,
    already returned by `/api/study/next` but newly typed client-side) as a
    small spinning vinyl-record disk (dark disk with a groove texture and
    center spindle hole, the cover art as a circular "label" inset in it,
    rotating while playing and holding its angle when paused) rather than
    filling the whole frame, which an earlier iteration of the same step
    tried and revised away from as "stretched to fill everything." The
    ambient glow (feature 14) samples colors from that same image instead
    of turning off. A new session-only "Hide Cover" toggle (`c`, alongside
    Hide Video/Hide Info/Random Start/Ambient mode) can turn it off,
    defaulting to shown; a card whose anime has no cover image, or whose
    cover URL fails to load, always falls back to today's plain veil
    regardless of the toggle. `showCoverArt` gates on `mediaKind`
    (unaffected by Hide Video by design), not `quizType` - checking
    `quizType` would have wrongly let Hide Video suppress cover art on a
    card that never had video to hide. Deliberately does not touch the
    Hide Video toggle (feature 10) - hiding video on an otherwise
    video-capable card keeps today's exact plain veil, since real video is
    still playing underneath for its audio track in that case. Applies to
    `/study` (with the toggle) and `CardPreviewModal` (automatically,
    no toggle - Preview has no display-toggles row).
45. **Audio visualizer overlay on the spinning record** - done. A soft,
    glowing ring just outside the record disk's edge, driven by a Web Audio
    API `AnalyserNode` wired to the existing `<audio>` element
    (`getByteFrequencyData()` read every animation frame, smoothed with a
    circular moving average so real audio energy - concentrated in a few
    low bins - reads as one continuous deforming loop rather than a mostly-
    empty bar chart). The ring is filled by stamping the actual cover-art
    image into its stroked shape (`globalCompositeOperation: "source-in"`,
    revised away from an earlier flat-accent-color and a color-sampling
    design - sampling needs a second CORS-mode image load animethemes/
    AniList don't reliably grant) and then heavily CSS-blurred, so it reads
    as "glowing with the cover's color" without showing recognizable image
    detail. Shown exactly when `showCoverArt && isPlaying`; stays fully
    inside the player frame at every size, including expanded/immersive
    mode. Also added, as a same-build follow-on once the ring itself was
    approved: a mouse-driven 3D parallax tilt on the record (up to ±10°
    toward the cursor) with the visualizer ring counter-shifting a smaller
    amount the other way, both easing back to neutral on mouse-leave -
    gated on `showCoverArt`, no effect on video-mode cards. No dedicated
    toggle - tied to `showCoverArt`/Hide Cover exactly like the record
    itself. Applies wherever feature 44's cover art applies (`/study` and
    `CardPreviewModal`), automatically.
46. **Auto Reveal modes + settings popup** - done. Replaces the single
    Auto Reveal on/off toggle (feature 38) with a mode choice - Video,
    Info, or Both - moved into a small settings popup (`StudyAutoRevealSettingsModal.vue`,
    opened from a single "Auto Reveal" button) alongside the countdown
    interval, instead of extra buttons crowding the display-toggles row.
    "Video" targets whichever visual actually applies to the current card -
    Hide Video on a video-capable card, or Hide Cover (feature 44) on an
    audio-only/cover-art one - since those two already share one slot as
    far as auto-reveal is concerned. Turning on a mode (or switching modes)
    forces its target Hide toggle(s) on immediately, and again at the start
    of every new card, overriding any manual Hide Video/Hide Info/Hide
    Cover change made mid-card; switching mode or turning Auto Reveal off
    reverts whichever toggle(s) it had forced back off, without touching a
    toggle neither the old nor new mode ever targeted. Several same-day
    fixes on top of the initial redesign: Auto Reveal no longer requires
    Hide Info to be on at all (previously gated behind it, so turning on
    Auto Reveal alone did nothing without also manually enabling Hide
    Info/Video/Cover); the countdown now pauses and resumes with actual
    playback instead of a fire-and-forget wall-clock timer that could
    reveal the answer while paused; manually revealing a still-targeted
    toggle early now stops the pending timer instead of leaving it ticking
    uselessly; changing the mode or interval after a card has already
    revealed no longer re-hides that same card (the new setting applies
    starting cleanly on the next one); and the countdown pill, which
    previously never appeared at all in immersive mode (an unrelated
    `v-if`-vs-`visibility` DOM bug collapsed its container to 0x0), now
    shows dead-centered over the player, replacing the "Listening.../
    Paused" text entirely while it counts down, and scales up proportionally
    with the expanded frame instead of staying pinned at its small
    non-immersive size.
47. **Artist search + categorized results in global search** - done. Adds
    two new live-search categories to the nav bar's search dropdown
    (`NavBar.vue`) alongside today's local `Cards` group (feature 19b/26,
    untouched): an `Artists` group backed by the existing `GET
    /api/lookup/artist-search` (animethemes.moe - the same endpoint
    `/cards`' Artist add-candidate group uses) and an `Anime` group,
    which is the "Add a show" AniList fallback (feature 26) relabeled
    and always shown rather than gated behind the `Cards` group being
    empty. Both groups originally deep-linked into `/cards/new`
    (`?artistSlug=<slug>` and `?aniListId=<id>`), auto-resolving the
    catalog or theme list on arrival with no second click. Feature 49c
    retired that page, so both now navigate to `/cards?q=<name or title>`
    instead: the same result re-surfaces in `/cards`' own Artist or Anime
    group, one click from the same action. That extra click is a
    deliberate trade recorded in 49c's spec - auto-opening the Artist
    modal on arrival would cover the local/Anime/Song groups behind an
    overlay, working against the unification feature 49 exists to
    deliver.
48. **Standalone platform-agnostic packaging** - done, in three
    sub-features. A self-contained executable per OS/arch (Windows,
    macOS x64/arm64, Linux) built via `bun build --compile` (`bun run
    package`, `nuxt-app/scripts/package.ts`), bundling the Nitro server
    and opening the user's default browser on launch, so the app runs
    without a separate Node/Bun/Nuxt install. Relocates the SQLite DB
    (`nuxt-app/.data/gaq-srs.db`) and `MediaLibrarySettings` (library
    paths, default download folder, stream cache) to an OS-appropriate
    user-data directory, since a packaged executable can't rely on a
    project-relative `.data/` path the way the developer workflow does.
    `better-sqlite3` is a native addon, so this is a build/release matrix
    (one binary per OS/arch), not a single universal download. Revisits
    the idea previously scoped as feature 25 ("Standalone desktop
    packaging"), abandoned 2026-08-30 before any code was written; 48 is a
    new feature, not a reuse of that retired number.
    - **48a. User-data-directory storage relocation** - done. An optional
      `GAQ_SRS_DATA_DIR` env var overrides the project-relative
      `.data/gaq-srs.db` default (`server/db/dataDir.ts`);
      `MediaLibrarySettings` relocates automatically with it since it
      lives in the same DB.
    - **48b. Launcher entrypoint + single-platform compile proof** -
      done. `nuxt-app/launcher/index.ts` computes the OS-appropriate
      user-data directory, sets `GAQ_SRS_DATA_DIR`, starts the built
      Nitro server, and opens the default browser once it's listening.
    - **48c. Full OS/arch build matrix** - done. Extends 48b's compile
      step to every target with `nuxt-app/scripts/package.ts` and a
      documented release process; code-signing/notarization is out of
      scope, so unsigned binaries show an OS security warning on first
      run.

    Several fixes landed on top of 48c once real packaged-binary testing
    started (2026-09-02): kuromoji/furigana failed to load inside a
    compiled binary (kuromoji's own `require()` chain can't resolve from
    inside one - fixed by shipping a pre-bundled, dependency-flattened
    copy alongside the real `dict/` folder); the launcher's
    compiled-binary detection missed Windows' `~BUN`-prefixed virtual
    path (`import.meta.url` resolves to a `<drive>:\~BUN\...` path there,
    not the macOS/Linux `/$bunfs/...` one); having exactly one library
    folder configured never actually persisted it as the default download
    folder, silently hiding `/cards`' download buttons - not
    packaging-specific (reproduced under `bun run dev` too), just first
    noticed via Windows testing (archived at
    `blueprint/history/fixes/default-download-folder-single-library.md`);
    and AniList lookups returned a bare 403 in the packaged Windows build
    because `anilist.ts` sent no `User-Agent` header, fixed the same way
    animethemes.moe already required one (see feature 3's entry). A
    further addition seeds a "themes" folder next to the database as the
    default library folder on first boot when none is configured yet, so
    a fresh install can download a card immediately without a trip to
    `/settings` first.
49. **Unify card search with Add Card** - done, in three sub-features.
    `/cards`' own search (feature 35a, already matching
    song/artist/anime-title) is now the one surface for finding an
    existing card or adding a new one, replacing the standalone
    `/cards/new` page (deleted) and repointing NavBar's global search
    dropdown at it. Local matches are always shown first; Anime, Song,
    and Artist add-candidates run in parallel alongside them (ordering
    only, not gated on local results being empty - keeps feature 47's
    already-parallel approach rather than reintroducing the gated
    behavior feature 47 deliberately moved away from). Each group is its
    own component under `components/card/` (`CardAddAnimeResults`,
    `CardAddSongResults`, `CardAddArtistResults`), taking the same
    `query`/`has-default-download-folder` props and emitting the same
    `refresh`/`preview` events, with independent loading/error/empty
    states so a slow or failed AniList lookup can't block the other
    groups or the local list. No server route was added, removed, or
    changed by any of the three sub-features - every endpoint
    `/cards/new` called is still in use, now from these components.
    Built additively in phases: `/cards/new` and every entry point to it
    stayed untouched until the new surface was proven, then a final
    sub-feature retired the page and rewired callers.
    - **49a. Anime + Song add-candidates on /cards** - done. Extends
      `/cards`' existing debounced search to also run the AniList anime
      lookup and the animethemes song lookup in parallel with the local
      list fetch, at the same 2-character minimum NavBar uses, rendered
      as two groups below local matches. Anime results expand inline (no
      navigation, no modal) into a theme-picker via `POST
      /api/lookup/import`, with each theme getting a local-video-path
      input and an "Add" button (`POST /api/cards`). Song results add in
      one click (`/api/lookup/song-search` + `/api/lookup/song-import`,
      which returns an `existingCard` instead of erroring when one
      already exists). Both groups pre-mark already-added themes via
      `GET /api/cards/by-songs` before any Add button renders, and a
      successful add refreshes the local list while flipping the result
      row to an "Added" state rather than removing it.
    - **49b. Artist add-candidates + bulk preview modal** - done. Adds
      the third group, backed by `GET /api/lookup/artist-search`;
      picking a result resolves the artist's full catalog (`POST
      /api/lookup/artist-import`, which returns `{ artistName,
      animeGroups }` already grouped by anime) into a modal - a new
      interaction shape for `/cards`, since Anime and Song both expand
      inline - generalizing the `DeckAddAnimeModal` pattern from feature
      33 for an artist's multiple anime and not deck-scoped. Per-theme
      "Add", "Add all", and a sequential "Download all", the same bulk
      actions feature 37b gave `/cards/new`'s artist mode. No
      local-video-path input, matching that mode.
    - **49c. Retire /cards/new** - done. Deleted the page and rewired
      its seven entry points (the build-plan line says six; grep
      confirmed seven) - NavBar's three query-param navigations, and the
      empty-state links on `/cards`, `/stats`, and `/decks` - to the
      unified `/cards` search. `/cards` gained one optional `?q=` param
      that seeds its search, replacing the three retired `/cards/new`
      params (`?q=`, `?aniListId=`, `?artistSlug=`); it is read both on
      mount and via a `watch`, since NavBar sits on every page and a
      search submitted while already on `/cards` navigates
      `/cards` -> `/cards?q=X` without remounting. No redirect from
      `/cards/new` was added - the route 404s, deliberately, for a local
      single-user app with no external inbound links. The deck-detail
      add flow (features 28/33) never touched `/cards/new` and is
      unaffected, despite the parent feature's text listing it as an
      entry point being replaced. A same-day follow-on then removed
      `/cards`' "Add card" header button, which 49c had left in place as
      a button that only focused the search input directly below it.
50. **Visual redesign (Akiba Neon)** - done, in eight sub-features. Moved
    the app off its centered single-column layout to a persistent left rail
    plus split panes, and rethemed from the earlier purple/rounded look to
    blue-black + sakura + cyan with tight radii. Design reference:
    `blueprint/reference/design_handoff_anisong_srs_redesign/`
    (`Redesign.dc.html`, `Current UI.dc.html`, and `README.md`) - replaced the
    original single-canvas decode, `akiba-neon-canvas.html` (removed
    2026-09-03), which that folder fully superseded. Direction 1A was chosen
    for the overall app shell over the alternative 1B "Jukebox" take.

    Token deltas actually shipped (old -> new): `--bg` `#150f1c` ->
    `#07070d`, `--surface` `#1f1729` -> `#12121f`, `--border` `#392c4a` ->
    `#23233c`, `--accent` `#ff5da2` -> `#ff3e88`, `--accent-secondary`
    `#b18cff` -> `#34e7e4`, `--pass` `#7ee2b8` -> `#46e39b`, `--fail`
    `#ff6b6b` -> `#ff5470`, `--radius`/`--radius-sm` 18px/10px -> 4px/6px,
    `--font-sans` M PLUS Rounded 1c -> RocknRoll One + Zen Kaku Gothic New.
    Feature 14's ambient video glow was unaffected - it just glows cyan now
    instead of purple.
    - **50a. Theme tokens + app shell** - done. Ported the palette, type
      and radii into `main.css` and built the rail nav plus shared chrome.
    - **50b. Study screen** - done. Kept today's player + side info panel
      (1A) and collapsed the display-toggle row into one icon strip, so
      features 10/44/46's toggles changed presentation, not behavior.
      Resolved decision: kept 50a's rail on `/study` (the mockup's own
      artboard is rail-less) rather than adding a layout escape hatch;
      immersive mode (feature 31, `E`) was the distraction-free surface at
      the time. That reasoning no longer holds: `/study` lost immersive
      mode on 2026-09-03 (see feature 31's entry), so the rail is now the
      only Study layout and there is no rail-less escape hatch.
    - **50c. Cards** - done. Dense table + 400px inspector rail, row
      actions demoted out of every row. Resolved decision: restyled feature
      49's unified `/cards` search into the split-pane shape instead of
      reinstating the mockup's standalone Add-card page (Anime/Artist/Song
      tabs) - that architecture is exactly what feature 49 deleted.
    - **50d. Decks** - done. 6-column poster grid, covers carrying the
      layout instead of the earlier 640px list; applies to the top-level
      grid and a selected deck's detail view.
    - **50e. Stats** - done. KPI tiles plus a real reviews/pass-rate chart
      and by-artist/by-title breakdown with progress bars.
    - **50f. Home** - done. Dashboard replacing feature 15's five link
      cards: global search + Add-card shortcut, a due-cards hero, a 30-day
      activity card, and weakest-decks + recently-added panels, all on real
      data.
    - **50g. Settings** - done. Page-local section rail (Media library,
      Study pacing, Playback, Cache, Import & export) plus a content pane,
      matching 50d/50e's panel styling. Dropped the mockup's "Appearance"
      section - feature 24 already rejected a standalone theme toggle.
    - **50h. Narrow-window pass** - done. Extended the existing 820px
      breakpoint so every 50a-50g screen collapses the rail to icons,
      stacks split panes into one column, and drops the Cards table's
      lower-priority columns.

    One decision from the original scope note - which of the mockup's
    `1b`/`2a`/`2b` Study fullscreen/ambient-overlay candidates, if any,
    should replace or complement feature 31's immersive mode - was
    left unresolved by 50a-50h. Feature 53 below picked `#2b`, then was
    rolled back and `/study`'s immersive mode removed, so the decision is
    moot rather than resolved.
51. **Previous card navigation in Study** - done. Lets you step
    back to the single most recently reviewed card in the current session
    and review it again, view-only - does not re-submit a review or change
    that card's Leitner box/interval - via a "Previous" button + `P`
    hotkey that opens it in the existing `CardPreviewModal` (features
    11/16/36), pausing the live `StudyMediaPlayer` first so its audio can
    never overlap with Preview's (the failure class that got features
    18/32 abandoned). Builds a client-side `sessionHistory` list in
    `study/index.vue` - `SessionHistoryEntry { card: CardWithDetails;
    result: "pass" | "fail" }` - that resets on scope change and is
    load-bearing for feature 52. Today's forward-only due-card queue
    (`useStudySession`'s `fetchNext()`/Leitner scheduling, feature 6a) is
    unaffected. `ArrowLeft`/`ArrowRight` stayed bound to Fail/Pass, so this
    used a different hotkey. A same-build fix added a `--z-above-immersive`
    (70) token so the Preview modal renders above, not behind, the
    immersive layer (`--z-immersive`, 60).
52. **Study session log** - done. A small popup
    (`StudySessionLogModal.vue`, trigger button + `L` hotkey in the study
    header, always visible) listing every `sessionHistory` entry (feature
    51) newest-first - song/artist/anime title, Pass/Fail chip - distinct
    from feature 7's `/stats` (all-time, aggregate guess-rate tracking).
    Clicking a row opens that card in `CardPreviewModal`, paused, same as
    feature 51's "Previous" - both now share one `openHistoryCard(entry)` /
    `viewedHistoryEntry` mechanism and both render at `--z-above-immersive`.
    A correctness fix landed alongside it: neither overlay previously
    blocked the live `ArrowLeft`/`ArrowRight` Pass/Fail hotkeys, so
    answering while one was open silently reviewed the live card behind it
    - both now disable `StudyAnswerControls` via its existing `disabled`
    prop while open.
~~53. **Immersive study mode: bottom bar layout**~~ - abandoned
    2026-09-18. Built, then rolled back
    2026-09-03 (see
    `blueprint/history/rollbacks/2026-09-03-53-immersive-study-bottom-bar.md`).
    A follow-on commit then removed the expand/immersive mode from `/study`
    specifically (`CardPreviewModal` keeps its own, reached from `/cards`
    and `/decks`), so the `/study` overlay this feature existed to replace
    is gone and the feature's premise no longer holds there. Dropped from
    the roadmap entirely rather than redesigned a third time; not a build
    target, and its number is retired, not reused, joining 18/25/32. Added to
    `build-plan.md` on 2026-09-03, resolving the open decision noted under
    feature 50 above. Replaced feature 31's then-current immersive overlay (card
    info floated directly on top of the video) with the `#2b` "Bottom bar"
    candidate from
    `blueprint/reference/design_handoff_anisong_srs_redesign/Redesign.dc.html`:
    the video stays completely clean while playing, and everything -
    scrubber, volume, language toggles, title/song/artist/theme info, and
    Fail/Pass - moves into a horizontal bar underneath it instead.
    Reskinned to the app's shipped Akiba Neon tokens (`main.css`), not that
    mockup candidate's own Nocturne tokens (`--color-bg`/`--color-accent`
    purple mono-accent, Inter font, 8px radius) - a deliberate choice so the
    app doesn't carry two design systems, mirroring how feature 50c chose
    to restyle feature 49's real architecture over reinstating the
    mockup's own. It applied everywhere feature 31's immersive mode then
    applied: `/study` (video + bar, including Fail/Pass and feature 51's
    "Previous" button) and `CardPreviewModal` (info only, no review
    controls). It also updated `project-plan.md` §7 at the time; that
    section has since been rewritten again to record that `/study` has no
    immersive mode at all.
54. **Update checker** - done. Added to `build-plan.md` and built on
    2026-09-04. Nothing in the app carried a version before it -
    `nuxt-app/package.json` had no `version` field - so it added one
    (`1.2.0` then, `1.3.0` as of the feature-57 release; always matching the
    published release), read at build time into
    `runtimeConfig.public.appVersion` in `nuxt.config.ts` so a compiled
    binary, which has no `package.json` beside it, still knows what it is.
    `GET /api/version` (`server/api/version.get.ts`, backed by
    `server/utils/version.ts`) checks the public `wiredPuru/Anisong-SRS`
    GitHub releases API for a
    newer tag and surfaces an "update available" notice linking to the
    release page: a new Settings "About" section (rendered outside the
    settings fetch, so the version stays readable when settings fail to
    load) and a dot on the rail's Settings link, shared through
    `app/composables/useUpdateCheck.ts` so both read one fetch. Only the
    remote lookup is cached (6h on success, 10min on failure), with
    `updateAvailable` recomputed per call so a cached result cannot outlive
    the version it was compared against.
    Notify only: it never downloads or replaces the running
    binary, because a build is an executable plus three sibling folders
    (`migrations/`, `public/`, `kuromoji/`), Windows cannot overwrite a
    running `.exe`, and macOS needs re-signing after any binary swap (see
    feature 48's entry). The check is fail-quiet - a rate limit, an offline
    machine, a 404, a timeout, or malformed JSON all return HTTP 200 with
    `checkFailed: true` and no notice, never an error state. GitHub's API
    rejects a request
    with no `User-Agent`, the same trap AniList and animethemes.moe already
    required a header for (features 3 and 48). Updated
    `project-plan.md` §8. A follow-on fix
    (`blueprint/history/fixes/packaging-version-guard.md`) then made
    `bun run package` fail when the version baked into `.output` or a tag on
    `HEAD` disagrees with `package.json`, since a binary published under a
    tag it does not carry would show its users a permanent, unclearable
    "update available" notice.
55. **Bulk add-all + download-all parity for anime search results** -
    done. Added and built 2026-09-04. `/cards`' Anime add-candidate
    group (`CardAddAnimeResults.vue`, feature 49a) gained the same bulk
    actions the Artist group (`CardAddArtistResults.vue`, feature 49b)
    already had: an "Add all" button that adds every theme for the
    expanded anime in one action, and a "Download all" button that
    downloads every added card's remaining source (video and audio).
    Also extended the Artist group's own "Download all"
    (`downloadAllVideos`/`hasDownloadableAddedVideos`, renamed to
    `downloadAllMedia`/`hasDownloadableAdded`) to cover audio as well as
    video - it had been video-only since 49b shipped, silently leaving
    every bulk-added theme's audio remote-only. No server route changes;
    both groups' bulk actions are client-side loops over the same
    per-card `/api/cards` and `/api/cards/download` endpoints each
    already called one row at a time.
56. **Card notes (Migaku-style memory notes)** - done. Added and built
    2026-09-04. A free-text `notes` field per card, editable from every
    existing Edit surface - `CardPreviewModal`, `/study`'s
    `StudyCardEditPanel`, and `/cards`' inspector edit form - and shown in
    `StudyInfoPanel` during both Study and Preview as a personal mnemonic
    aid. Subject to the same Hide Info blur as the rest of the panel, and
    absent entirely (no empty "Notes" row) for a card with no notes set.
57. **Ultrawide/large-screen layout cap** - done. Added to
    `build-plan.md` 2026-09-04 after a report that `/study`'s layout grows
    unbounded dead space on ultrawide monitors: `.study-grid` is
    `1fr 480px`, so the video pane takes all remaining width, but
    `.player-frame` is height-capped at a locked 16:9 aspect ratio and
    simply stops growing past a certain window width - past that point,
    extra monitor width becomes growing empty margin rather than more
    usable layout. No breakpoint above 820px exists anywhere in
    `main.css` today (feature 50h's narrow-window pass only handles the
    small end). The fix caps and centers the app's shared
    `.app-content` wrapper (`nuxt-app/app/layouts/default.vue`) above
    roughly 2560px of viewport width, which bounds every page uniformly
    since each page renders inside that one wrapper - no per-page changes
    needed. Below that width, every screen's existing full-bleed look
    (feature 50) is completely unchanged. Amended `project-plan.md` §7's
    App layout bullet to record the exception.
58. **Import from AniList/MyAnimeList (Completed list)** - done. Added to
    `build-plan.md` 2026-09-05. Enter a public username (no OAuth,
    no stored account link) and browse that user's Completed-status anime
    list as add-candidates - title, cover, already-added check - in the
    same picking flow as the existing Anime search group on `/cards`
    (feature 49a): expands inline into a theme picker, no automatic bulk
    card creation. Reached from an "Import from AniList / MyAnimeList"
    button on `/cards`, backed by `GET /api/lookup/anilist-list` and
    `GET /api/lookup/mal-list`. AniList's `MediaListCollection` query is
    public and unauthenticated for a public list, reusing the same GraphQL
    client features 3/37a/49a already use.

    **MAL support does not use Jikan, despite what this feature was spec'd
    with.** It was built against Jikan (https://jikan.moe), the unofficial
    no-key REST wrapper over MAL's public data, because MyAnimeList's
    official API requires an OAuth2 token even to read a public list. Live
    testing on 2026-09-11 found Jikan's animelist endpoint returning HTTP
    504 "Jikan failed to connect to MyAnimeList" on every attempt, on both
    URL shapes, while Jikan's other endpoints were healthy - MAL refusing
    Jikan's scrape, not an outage to wait out. The
    `mal-list-direct-lookup` fix (2026-09-12) replaced it with a direct
    call to MyAnimeList's own public list endpoint
    (`myanimelist.net/animelist/<user>/load.json?status=2`), which is the
    page Jikan was scraping and needs no key, no cookie, and no
    browser-spoofed header. `server/lib/jikan.ts` was deleted;
    `server/lib/mal.ts` replaces it. MAL answers `400` both for a username
    that does not exist and for one whose list is private, with no way to
    tell them apart, so `MalUserNotFoundError` covers both.
59. **Auto Download setting** - done. Added to `build-plan.md` 2026-09-12.
    A persistent Settings toggle (default off, in the existing Playback
    section) that, while a card is loaded in Study or Preview, automatically
    downloads its clip into the local media library instead of relying on
    the manual per-card Download button (feature 8) or feature 41's
    streamed/cached playback - video when Playback mode (feature 43) is
    Auto and the card has a video source, audio otherwise, using the same
    `mediaKind` resolution the player already uses for playback. A no-op,
    with no error surfaced, when no default download folder is configured
    or the card already has a local file for the chosen kind. Implemented
    as a single trigger inside `StudyMediaPlayer.vue` (the component shared
    by `/study` and `CardPreviewModal`), reusing feature 42's existing
    `retryDownload` mechanism rather than a new download code path - so it
    also transparently benefits from feature 41's stream cache (an
    already-cached clip is copied locally instead of re-fetched) and from
    the `recreate-missing-download-folder` fix.
60. **AnisongDB as the primary lookup and media source** - in three
    sub-features, all done. Added to
    `build-plan.md` 2026-09-13 after
    animethemes.moe was measured answering with 1-3s media TTFB and roughly
    0.75s GraphQL search, which is what makes adding a card and first-playing
    a clip feel slow (its REST API measured slower still, at 1.4-2.2s, so
    there is no win available inside animethemes.moe itself). Adds AnisongDB
    (https://anisongdb.com, the public REST API behind Anime Music Quiz) as
    the preferred source for OP/ED metadata and clip URLs, keeping
    animethemes.moe as the fallback for anything it does not cover.
    Automatic with silent fallback, deliberately not a `/settings` choice -
    the only difference between sources is speed, so there is nothing for the
    user to decide and no setting that can be left on the slow option by
    accident. Every AnisongDB entry carries `linked_ids.anilist`, so it maps
    onto the existing AniList-keyed schema with no new ID system; a random
    15-anime sample drawn from animethemes.moe resolved 14 of 15 through
    AnisongDB by MAL id. Clip files are served from AMQ's own distribution
    hosts (`naedist`/`eudist.animemusicquiz.com`), which unlike
    animethemes.moe send `Access-Control-Allow-Origin: *` and answer a bare
    `HEAD`. Added a §3 Features amendment and a §5 Tech line to
    `project-plan.md`.
    - **60a. AnisongDB client + anime theme import** - done 2026-09-13. The
      API client (`server/lib/anisongdb.ts`, `POST /api/mal_ids_request`),
      theme-slot mapping (`"Opening 1"` -> `"OP1"`, insert songs dropped), the
      stream/download host allowlist, AniList's `idMal` carried through so an
      AniList-keyed import can address a MAL-keyed provider, a resolver
      (`server/utils/themeSource.ts`) that queries both providers in parallel,
      and `/api/lookup/import` wired to it. Two things were learned in the
      build and are load-bearing for 60b/60c. First, the providers **number
      slots differently** - BanG Dream! Ave Mujica's ED1 on animethemes.moe is
      AnisongDB's `Ending 2` - so the merge pairs on normalized **song title**,
      not slot; a 12-anime probe found 7 of 29 slots disagreeing on title, 2 of
      them genuinely different songs, which a slot merge would have turned into
      a card titled one song that plays another. A real romanization
      difference deliberately fails to match and stays on animethemes.moe
      rather than guessing. Second, `upsertSong` overwrote `titleNative` and
      `animethemesThemeId` unconditionally on conflict, unlike `upsertAnime`,
      so a re-import through the sparser provider would have wiped both; it now
      drops null keys from its update set the same way.
    - **60b. Song and artist search** - done 2026-09-13. Repoints
      `/api/lookup/song-search`, `/api/lookup/artist-search`, and
      `/api/lookup/artist-import` at AnisongDB with the same fallback.
    - **60c. Re-source existing remote-only cards** - done 2026-09-13. A
      Settings action that re-resolves cards still holding animethemes.moe
      URLs and no local file, swapping in the faster host where a confident
      match exists.
61. **Card deletion and bulk delete** - done, in three sub-features. Added to `build-plan.md` 2026-09-13 after a report that
    cards could not be deleted. `DELETE /api/cards` and feature 17's file
    cleanup already worked; the gap was that since feature 50c, Delete
    lives only in `/cards`' inspector rail, one card at a time, with no
    confirm, no bulk action, and nothing on `/decks` detail rows. Deleting
    also left the card's feature-41 stream-cache files behind until quota
    eviction. `ReviewLog` and `DeckCard` rows already cascade (foreign keys
    are on). **Decision:** orphaned `Song`/`Artist`/`Anime` rows are kept
    as a local metadata cache, not pruned, so re-adding an anime later
    skips a fresh provider lookup.
    - **61a. Stream-cache cleanup + bulk delete endpoint** - done 2026-09-13.
      `deleteCards(ids)` (`server/utils/cards.ts`) deletes rows in one
      statement, then removes local files and cached stream files
      (`removeCachedStream`, `server/utils/streamCache.ts`) that no remaining
      card references - checked after the delete, so cards deleted together
      that share a file still free it. `DELETE /api/cards` accepts `{ ids }`
      (1-500, `parseDeleteBody` in `server/utils/cardDelete.ts`) returning
      `{ deleted, notFound }`, alongside the unchanged `{ id }` form. Single
      delete was confirmed working first; the original report was that its
      only button sits at the bottom of `/cards`' inspector.
    - **61b. Multi-select + bulk delete UI on /cards** - done 2026-09-13.
      A checkbox cell beside each table row's button (not inside it), a
      tri-state header checkbox over the loaded rows, shift-click ranges, and
      a sticky selection bar with an inline two-step confirm. Deletes go
      through one page function, `deleteSelected(ids)`, in sequential batches
      of 500 (`chunkIds`, `app/utils/cardSelection.ts`); a failed batch leaves
      the undeleted cards selected with the error shown. Selection clears on a
      new search. The inspector's single Delete gained the same confirm. Known
      pre-existing issue, not addressed: between the 820px breakpoint and
      about 1100px the table's Song column measures 0px wide.
    - **61c. Delete-all-matching + deck-detail parity** - done 2026-09-13.
      `GET /api/cards/ids?q=` (`listCardIds`, `server/utils/cards.ts`)
      returns every card id matching `cardSearchCondition`, unpaged, and
      rejects a blank query with `400` (`parseMatchingQuery`), so it can
      never match the whole library. `/cards` shows a "Delete all N
      matching" bar with an inline confirm only while a search is active;
      Confirm fetches the ids and runs them through 61b's
      `deleteSelected`. `/decks` detail rows on all three deck types gained
      a per-row Delete with a one-row inline confirm; on created decks it
      sits beside Remove and its copy says it deletes from the library, not
      just the deck. A review fix made `deleteSelected` reload the first
      page whenever cards remain unloaded, since deleted rows shift later
      page offsets and an emptied list hid the infinite-scroll sentinel,
      showing "No cards yet" while cards remained.
62. **Cute/moe soft retheme** - done, in two sub-features. Added to `build-plan.md` 2026-09-14. Replaces
    feature 50's Akiba Neon arcade look with a cute, moe, lo-fi one: a
    gruvbox-inspired soft dark palette (warm charcoal-brown ground, cream
    text, muted pastel accents with rose primary and light sky blue
    secondary), playful handwritten Japanese-capable fonts (Yusei Magic for
    display, Klee One for body), and rounder corners. A retheme only, like
    feature 50: no data model, route, or behaviour changes, and no layout
    change beyond removing the rail's logo tile. Cute/moe takes priority over
    the Akihabara arcade style; decorative art or mascots are not part of it.
    The look was locked on a design canvas
    (https://claude.ai/code/artifact/5b66c1b4-df8d-40c3-af72-8125b93dd267),
    whose artboards are saved under
    `blueprint/reference/cute-moe-soft-retheme/`: the user picked Option B
    "Rose & sky" (`RoseSky*` files, `Main.dc.html` is its Study) with the
    Yusei Magic + Klee One pairing; Option A (rose and sage, rounded fonts)
    and Option C "Twilight" are kept there unchosen. Rewrote
    `project-plan.md` §7's first two bullets.
    - **62a. Palette, fonts, and radii tokens** - done 2026-09-14. Every
      color token in `main.css` took Option B's value under its existing
      name (ground `#2a2826`, text `#ebdbb2`, `--accent` `#e8a4bd`,
      `--accent-secondary` `#a3c9e2`, `--pass` `#b3c98a`, `--fail`
      `#e98a72`; glows, `--shadow-soft`, and glass colors re-derived), the
      Google Fonts link loads Yusei Magic and Klee One (400, 600),
      `--radius`/`--radius-sm` went from 6px/4px to 14px/10px, and
      `NavBar.vue`'s `歌` logo tile was removed. Klee One's heaviest face is
      600, so the app's 700-900 weights render with it. Google splits both
      families into ~120 unicode-range subsets loaded on demand, so
      `document.fonts.check()` stays false and cannot verify them - measure
      rendered width instead. Left for 62b: native checkboxes still in
      browser blue/grey, seven hard-coded `border-radius` pixel values
      (`/cards`' 3px VID/AUD `.badge`), and `--faint` on `--surface-raised`
      at 3.9:1.
    - **62b. Hard-coded color sweep + contrast pass** - done 2026-09-14.
      Every color literal left in components moved onto new `main.css`
      tokens: `--scrim` (all five modal backdrops), `--veil-paused`,
      `--veil-error`, `--veil-status`, `--record-groove`,
      `--record-hole-ring`, `--record-shadow`, and `--text-shadow-overlay`,
      all in the palette's warm brown-black or cream rather than violet or
      pure black. The visualizer ring's canvas mask reads `--accent` through
      `getComputedStyle` once per loop start. `body` sets `accent-color:
      var(--accent)` and `color-scheme: dark`, so native checkboxes are rose
      and never white; `--radius-xs` (6px) rounds cover thumbnails, and VID/AUD
      badges are pills. `--faint` rose to `#b0a08d` (4.56:1 on
      `--surface-raised`, every text token now 4.5:1+ on every surface), and
      one global `:focus-visible` ring uses `--focus-ring` (sky). The only
      follow-up left open: the active segment in segmented controls (Decks,
      Stats) is marked by a fill 1.13:1 against its surface.
63. **Mascot (Temi)** - done. Added to `build-plan.md` and built 2026-09-14.
    Temi, a pink-twintailed girl in headphones sitting at a school desk with
    a red quiz buzzer, becomes the app's face: a face-crop favicon and touch
    icon, the hero art on Home's dashboard, and a small companion on the
    "all caught up" state on `/study` and the empty-library states on
    `/cards` and `/decks`. The source is a 1254x1254 transparent PNG
    (1.35MB), saved under `blueprint/reference/mascot/`; the app ships
    resized, optimized copies under `nuxt-app/public/`, which `bun run
    package` already copies beside the binary, so they work offline. She
    stays out of working surfaces - the rail (whose logo tile 62a removed),
    the Study player and info panel, tables, and modals. No data, route, or
    behaviour changes. Added a §7 bullet to `project-plan.md`. As built: a
    `components/mascot/MascotTemi.vue` component (`size: "hero" |
    "companion"`, `alt` defaulting to `""`, fixed `width`/`height` so nothing
    shifts on load) renders `/mascot/temi-320.webp` with a
    `/mascot/temi-640.webp` 2x `srcset`; `favicon.ico` (16/32/48, 15KB, was
    285KB) and a 180px `apple-touch-icon.png` are linked from
    `nuxt.config.ts`. The hero image is 150px, 96px under 820px; companions
    are 96px. Regeneration commands are in the feature's archive.
64. **Clip source setting** - done. Added to `build-plan.md`
    2026-09-14 after clips were still being streamed and downloaded from
    animethemes.moe despite feature 60 preferring AnisongDB. 60a's merge in
    `server/utils/themeSource.ts` keeps animethemes.moe URLs for a theme
    AnisongDB has no title match for, for a kind AnisongDB lacks
    (`match.videoUrl ?? known.videoUrl`), and for every theme of an anime
    with no MAL id; 60b's song/artist search falls back wholesale on an
    AnisongDB outage; pre-60 cards and deck-import manifests still carry
    animethemes.moe URLs. A persistent Settings choice in the Playback
    section, `clipSource`: `"anisongdb"` (AnisongDB only, the default),
    `"both"` (AnisongDB preferred, animethemes.moe fallback - feature 60's
    behaviour), or `"animethemes"` (animethemes.moe only). It governs clip
    URLs only; animethemes.moe metadata (native song titles, theme ids) is
    used in every mode. Stored URLs are never deleted when the setting
    narrows.
    - **64a. Setting + fetch-time enforcement** - done 2026-09-14. The stored
      setting (migration `0015`, `getClipSource`/`setClipSource`,
      `POST /api/media-library/clip-source`) and a Settings control in the
      Playback section. `isClipUrlAllowed` (`server/utils/clipSource.ts`, the
      one host-to-provider map) is enforced by `assertClipUrlAllowed`
      (`server/utils/clipSourceGuard.ts`) in `/api/media/stream`,
      `/api/media/prefetch`, and `/api/cards/download`, which return `403`
      for an excluded host before any cache lookup, so an already-cached clip
      is refused too. `parseAllowedStreamUrl` is unchanged and still the
      open-proxy guard and the stream-cache cleanup check. Feature 64c also skips excluded playback URLs in Study and Preview.
    - **64b. Import-time clip filtering** - done. Anime, song, and
      artist import and deck import keep only allowed clip URLs; a theme
      left with no allowed clip still shows in results, disabled, with a
      note saying why.
    - **64c. Existing cards under a narrower setting** - done.
      Study and Preview skip a blocked URL (playing the other kind when it
      is allowed); a card with nothing allowed shows the existing error
      state with a hint pointing at 60c's re-source action, which honours
      the setting.

65. **Typed anime answers on Study** - done 2026-09-15. A remembered, default-off
    Study toggle enables online anime autocomplete, including anime outside the
    library. Keyboard or mouse selection followed by submission records
    Pass/Fail, then pauses on an animated result with the revealed answer,
    points, and combo feedback while playback continues. A separate Continue
    action or later Enter press advances. Search failures never grade.
66. **Multi-category typed answers** - done, in two sub-features (66a
    category settings menu plus the Opening/Ending number category, 66b the
    Song name category). See the Features paragraph above for the full
    scope; both are built and merged.
67. **Dynamic scoring feedback on Study** - done. Added to `build-plan.md`
    2026-09-19 and built the same day. Makes features 65/66's scoring feel arcade-like
    rather than a static number in the header: a "+N" burst animates over the
    player where the answer was given and travels toward the session score
    chip before fading, the chip's total counts up with a pulse, a growing
    combo gets escalating emphasis, and the result panel's bonus rows pop in
    staggered. Presentation only - point values, grading, SRS scheduling, and
    every stored shape are untouched, and all motion is suppressed under
    `prefers-reduced-motion`. No `project-plan.md` change: §7's feature-65
    bullet already describes an energetic result panel and session
    score/combo, so this sharpens a documented capability rather than adding
    a product direction, the same call feature 66 made.
68. **Deeper review stats** - added to `build-plan.md` 2026-09-19, in four
    sub-features, all built and merged. Turns
    `/stats` from three KPI tiles, one
    chart, and a By Artist / By Title breakdown into a real analytics page
    using only data already on disk. `server/utils/stats.ts` reads just
    `ReviewLog.result` and the date part of `ReviewLog.reviewedAt` today:
    `boxBefore`/`boxAfter`, `reviewedAt`'s time component, and `Card`'s
    `box`/`streak`/`nextReviewAt` are all stored and entirely unused by
    stats. Every metric is therefore retroactive over the full review
    history, with no schema change, no new logging, and no change to what
    Study records - deliberately chosen over persisting features 65-67's
    typed-answer score/combo (session-only client state today), which would
    have started empty. Sectioned single page in the existing 50e/62 panel
    styling. Goes deeper than Home's "Last 30 days" and "Weakest decks"
    panels (feature 50f) rather than restating them. No `project-plan.md`
    change: §3's "Review stats - guess-rate tracking, sliceable by artist
    and by anime" already covers this surface, so this deepens a documented
    capability rather than adding a product direction, the same call
    features 66 and 67 made.
    - **68a. Collection health + review forecast** - box 1-5 distribution,
      percent mature, never-reviewed count, and a due-cards forecast for
      today, the next 7 days, and the next 30. Box 1 shows streak-to-graduate
      progress rather than one step, since `computeNextBoxState` requires
      `boxOneStreakRequired` (default 3) consecutive passes to reach box 2.
      Pure `Card` state, no log analytics, and it establishes the section
      pattern 68b-68d follow.
    - **68b. Retention by box + trends** - pass rate per `boxBefore`, a
      7-day rolling average on the existing reviews chart, a week-over-week
      pass-rate delta, most-improved and most-declined decks by recent
      versus older rate, and an OP versus ED split by `Song.themeSlot`.
    - **68c. Activity heatmap + records** - a calendar heatmap of review
      volume, hour-of-day and weekday performance from `reviewedAt`'s time
      component, and a records panel: longest streak ever (`getStudyStreak()`
      returns only the current one today), best single day, total days
      studied.
    - **68d. Leeches and trouble cards** - worst cards by fail count,
      current fail streak, and a separate never-passed list, each row
      opening the existing `CardPreviewModal`. Last of the four because it
      is the only one adding an interactive modal to `/stats`, which that
      page has never had.
69. **Homepage study activity heatmap** - added to `build-plan.md` and
    built the same day, 2026-09-20. A GitHub-contribution-style calendar
    heatmap on Home's dashboard (`/`), showing cards studied (review count)
    per day over roughly the past year (53 weeks, calendar-aligned
    Sunday-start, ending today - future days in the current week render
    blank), colored by a 5-tier relative intensity scale, with a
    native-`title` hover tooltip giving the exact date and count, matching
    the existing "Last 30 days" bar chart's own tooltip convention (feature
    50f). Purely additive next to that existing panel - no changes to what
    it shows, no schema change, and it reads `ReviewLog.reviewedAt` through
    the same local-date grouping helpers `server/utils/stats.ts` already
    exposes (following the same DB-fetch/pure-shape-function split feature
    68a established, so the grid-building logic - week alignment,
    zero-fill, month labels - is independently unit-testable). Distinct
    from feature 68c's planned calendar heatmap: 68c is a `/stats`-page
    heatmap bundled with hour-of-day/weekday performance and a records
    panel; this is a Home-page dashboard glance, unrelated in placement and
    scope. No `project-plan.md` change, the same call features 66-68 made.
    A same-day revision defaults the panel to a single-month calendar
    highlight instead of opening on the full year grid: `app/utils/
    monthHeatmap.ts` exports a pure `buildMonthHeatmap()` that filters the
    same fetched `heatmap.weeks` days into one real Sunday-first calendar
    month (leading/trailing cells padded, `maxCount`/`totalReviews` scaled
    to that month alone rather than the year's) - no extra API call. A
    `tab-seg`/`tab-seg-btn` toggle (the same convention `/decks` and
    `/stats` already use) switches to the unchanged year view and back.
70. **Filter cards without an AnimeThemes.moe match** - added to
    `build-plan.md` 2026-09-20, in two sub-features, both now built and
    merged. AMQ's
    faster clip hosting (feature 60) means AnisongDB is now the preferred
    metadata/clip source, but its catalog is broader than AnimeThemes.moe's
    curated one, so a theme can be added to a card's library with no
    AnimeThemes.moe counterpart backing it at all. This lets a user identify
    and remove those cards while leaving Clip source (feature 64) exactly as
    configured - it is about which cards are visible/selectable, never about
    which host serves a clip.
    - **70a. Library filter + bulk cleanup** - a toggle on `/cards`
      (`missingAnimeThemes` query param, mirroring the existing `?q=`
      round-trip) narrows the list, and the existing "Delete all N matching"
      bulk action, to cards whose `Song.animethemesThemeId` is null. That
      bulk-delete bar's visibility condition loosens from "a text search is
      active" to "a text search or the new toggle is active," while
      `/api/cards/ids` still refuses to run with neither set, so it can
      never accidentally match the whole library. Deck-detail views
      (`/decks`) are unaffected - this is a `/cards`-library-only surface,
      like feature 61b/61c's bulk-select UI before it.
    - **70b. Import-time gate** - an AnisongDB-only result in the
      Anime/Song/Artist add-candidate search on `/cards` shows disabled with
      a note explaining why, mirroring feature 64b's "a theme left with no
      allowed clip still shows in results, disabled" pattern, instead of
      being addable like a fully-matched one - so 70a's filter does not
      immediately start refilling with new unmatched cards.
71. **Per-deck grading criteria** - added to `build-plan.md` 2026-09-22, in
    three sub-features, all built and merged. Today a card carries exactly one
    Leitner track (`Card.box`/`streak`/`nextReviewAt`) and only the anime-title
    guess drives it: features 65/66's Song name and Opening/Ending categories
    are bonus points that never touch scheduling. That makes a card studied for
    two different skills share one schedule, so passing the title pushes the
    song review out by days. This lets a manual deck declare what its cards are
    graded on - `title` (the default, today's behaviour), `song`, or `both` -
    and keys scheduling state by `(card, criterion)` so each skill advances
    independently. Manual decks only: artist and anime decks are query-time
    groupings (feature 5) with no row to hold a setting, and a user who wants
    an artist drilled by song makes a manual deck. Amended `project-plan.md`
    §3's Decks and Study session bullets and three §4 Data bullets, since it
    adds a deck-level configuration and a second scheduling dimension rather
    than deepening a documented capability.

    Four decisions were made before the feature was added, and the spec rests
    on them:
    - **No per-deck isolation toggle.** Tracks key on `(card, criterion)`, not
      `(card, deck)`. Two song-graded decks holding the same card share one
      track. The original request also asked for optional per-deck isolation of
      the same criterion (cram one deck without disturbing the long-term
      schedule); it was dropped as unneeded once criteria have their own
      tracks, and is not a build target.
    - **Title track only outside a configured deck.** `{ type: "all" }`,
      artist, and anime scopes keep serving the title track exactly as they do
      now, so the same clip can never appear two or three times in one session
      and `dueCount` keeps counting cards rather than tracks.
    - **Works with Typed Answers on or off.** Nothing forces feature 65's mode
      on; with it off the manual Pass/Fail prompt only re-words to name what is
      being self-graded.
    - **Stats stay title-only until 71c**, enforced by an explicit
      `criterion = 'title'` filter added in 71a rather than left to drift.

    Two smaller calls, recorded here because they are not obvious from the
    sub-feature lines: a card with no `CardTrack` row for the active criterion
    is treated as new and immediately due, so it starts fresh at box 1 (knowing
    a title says nothing about knowing the song), and changing a deck's
    criterion later keeps the old track's rows rather than deleting them.
    - **71a. Criterion-keyed scheduling tracks** - done 2026-09-22. The schema and
      server plumbing, with no way to set a criterion yet, so the app behaves
      exactly as it does today. `Deck.gradingCriterion`, the `CardTrack` table,
      and `ReviewLog.criterion`; `dueCardCondition`/`getNextDueCard`/
      `getDueCardCount`/`getUpcomingDueCards`, the daily new-card counting in
      `getNewCardsTodayInfo`/`getWithheldNewCount`, and `recordReview` all
      resolve a criterion from the study scope and operate on that track. The
      `Card` row stays the title track, so there is no backfill and every
      existing query keeps working unchanged. Stats, Home, and the deck
      pass-rate tiles filter to the title track.
    - **71b. Deck criterion setting + Study grading** - done 2026-09-22. The control
      on `/decks` that sets a manual deck's criterion, and Study grading by it:
      with Typed Answers on the criterion's categories are forced on and drive
      Pass/Fail (a blank required answer counts as a fail), with it off the
      manual prompt re-words. `StudyInfoPanel`'s box and learning-streak
      readout follows the active track.
      As built, Study names the criterion with a one-line prompt beside the
      answer controls rather than a header chip (the header had no spare
      width with Typed Answers on), and a song-graded deck replaces the anime
      box with the Song name box as the round's only answer.
    - **71c. Track-aware stats** - done 2026-09-22. Slices `/stats` and the deck
      pass-rate tiles by criterion instead of hiding non-title tracks, so song
      and combined drilling shows up in retention, leeches, and the activity
      charts. Last of the three because it is the only one that touches feature
      68's whole surface.
      As built, `/stats` gains a Track selector (Anime title / Song name /
      Both at the time; a dropdown naming any combination since 72c) kept in
      `?track=`, shown only once a non-title track has a review,
      schedule row or deck; `GET /api/stats` takes `track` on every type plus
      `type=tracks`. Collection health and the forecast count a non-title
      track's population - cards with a `card_track` row or in a deck graded on
      it - and that forecast's due-now is uncapped. A manual deck's tile reports
      its own criterion's pass rate. Home and artist/anime tiles stay
      title-only, and there is no combined "all tracks" view.
72. **Combined grading criteria** - added to `build-plan.md` 2026-09-22, in
    three sub-features, all built and merged. Extends feature 71 so a manual deck
    can grade on any combination of four categories - the anime title
    (`title`), the song name (`song`), the Opening/Ending number (`slot`),
    and the artist (`artist`) - instead of only title, song, or both. Asked
    for so that, for example, some Yui Hori cards are drilled on the show
    alone and others on the show plus OP/ED number plus artist; per-card
    criteria were considered and rejected in favour of per-deck, so mixing
    styles means one manual deck per style. Decisions made before the
    feature was added:
    - **Canonical `+`-joined strings.** A criterion is its categories joined
      by `+` in the fixed order `title`, `song`, `slot`, `artist`
      (`title+slot+artist`). Each distinct combination is its own
      `CardTrack`, exactly as 71's three were.
    - **`both` is renamed, not aliased.** A migration rewrites stored `both`
      to `title+song` in `deck`, `card_track` and `review_log`, so there is
      one naming scheme.
    - **`slot` requires `title`.** An OP/ED number is meaningless without the
      show, so 11 of the 15 non-empty subsets are valid.
    - **Artist is graded only.** It is not added to feature 66's bonus
      category menu; an artist bonus would be a separate item.
    - **Typed Answers on or off.** As with 71b, with it off the manual prompt
      names every required category.
    - **72a. Combination criteria in the data and server** - done
      2026-09-22. The canonical encoding (migration `0019`), the `both` rename migration, and validation in deck
      PATCH, review POST and the stats `track` param, rejecting `slot`
      without `title`. No UI change, so the app behaves as it does today.
    - **72b. Deck control + Study grading for OP/ED and artist** - done
      2026-09-22. `/decks` swaps the three-way toggle for four category
      checkboxes, saved per click; the last box, OP/ED without Anime title,
      and Anime title while OP/ED is ticked are locked with a reason. With
      Typed Answers on, a required OP/ED number forces the existing picker on
      (showing no pick until touched, since untouched grades as blank) and
      counts toward Pass/Fail, and a required artist shows a new free-text
      `StudyArtistAnswer` box matched like song names (NFKC, case- and
      whitespace-insensitive, no fuzzy matching); both are required 0-point
      result rows. A deck asking no anime makes the song, else the artist,
      the round's main answer. `describeCriterion`
      (`app/utils/criterionGrading.ts`) names any combination for Study's
      prompt and track label. The `typed-answers-match-criterion` fix
      (2026-09-22) made a non-title deck ask exactly its categories: feature
      66's optional Song name / OP/ED bonuses show only on the anime-title
      track (`visibleAnswerCategories`), and the answer-categories modal
      shows a non-title deck's categories as Required / Not asked with no
      toggles. The stored bonus preference is never rewritten.
    - **72c. Stats for combined tracks** - done 2026-09-22. `/stats`' Track
      control is now a labelled dropdown listing whichever tracks have data
      (`listAvailableTracks` in `server/utils/stats.ts`: title first, then
      `GRADING_CRITERIA` order), each named by `describeCriterion`, so
      `title+song` reads "Anime + song" rather than "Both"; the track note
      names what a non-title track grades. A created deck's `/decks` tile not
      graded on the title shows "Graded on <name>" under its pass rate, and
      changing a deck's criterion updates its already-loaded tile in place.
      No server query changed.
73. **Import cards from another deck** - added to `build-plan.md`
    2026-09-22, done 2026-09-23. When creating a manual deck, optionally pick
    one or more source decks (artist, anime, or another manual deck) and
    copy all their cards into it in one action; the same "Import from deck"
    action also sits on an existing manual deck's detail view. Cards are
    linked, not duplicated: only `DeckCard` rows are added, so a card's
    scheduling (`Card` and `CardTrack`) and its other memberships are
    untouched. The copy is resolved server-side from the source deck, so it
    is not bound by `POST /api/decks/cards`' 500-id `cardIds` cap. Cards
    already in the target are skipped (the insert is idempotent), and it is
    a one-time snapshot: the target does not follow later changes to the
    source. As built, `POST /api/decks/copy-cards` (`copyCardsFromDecks`,
    `server/utils/decks.ts`) takes `{ deckId, sources }` (1-50 deduped
    `{ type: "artist" | "anime" | "created", id }`, validated by
    `parseCopyCardsBody`) and returns `{ added, alreadyInDeck,
    missingSources }`. The UI is `DeckSourcePicker` inside
    `DeckCopyCardsModal`: "Import from deck" on a manual deck's Add cards
    block, and "Import cards..." on the "+ New deck" form, which creates the
    deck first and keeps it if the copy then fails.
74. **External source links** - done.
    AniList and AnimeThemes.moe links for a card's show and theme,
    in `StudyInfoPanel` (so on `/study` and every card Preview) and in
    `/cards`' inspector. Inside the info panel they follow Hide Info and stay
    hidden until a typed answer is revealed, so they never give the answer
    away. AniList is `https://anilist.co/anime/<aniListId>`, built from the
    id already stored. AnimeThemes needs two new nullable columns,
    `anime.animethemesSlug` (show page, `/anime/<slug>`) and
    `song.animethemesVideoSlug` (theme page, `/anime/<slug>/<videoSlug>`).
    Both are taken from AnimeThemes' own data on import and never built from
    `Song.themeSlot`, because feature 60a found the two providers number
    slots differently, so a slot-built link could open a different song. A
    Settings backfill fills existing rows, one lookup per anime. The link
    falls back to the show page when no theme page is known. There is no
    AnisongDB link: anisongdb.com is a single-page app with no router that
    never reads its URL, so nothing it shows can be linked to.
75. **Suggestions for every typed answer box** - done 2026-09-23. The Song
    name and Artist answer boxes on Study get the same keyboard-and-mouse
    suggestion dropdown as the anime box. Artist suggestions come from a
    redacted response carrying only a key and a name, and Song suggestions
    hide their artist subtitle when Artist is also asked, so no suggestion
    gives away another answer in the same round. A pick only fills the box;
    grading is unchanged.
76. **Study filters** - done, in three sub-features. Narrows any Study
    session, on top of its scope (all, artist, anime, or manual deck), by
    anime year range, AniList score range, format, genres and tags (include
    and exclude), OP/ED, and membership in a public AniList/MAL user's list.
    Filters narrow which due cards are served and counted (`dueCount`, the
    next card, and the prefetch lookahead) and never change scheduling.
    Decisions made when it was added: filters are remembered across sessions
    with an "N filters active" indicator; a tag counts only at or above a
    relevance rank (default 60%, adjustable), because AniList ranks each
    tag's relevance per show; insert songs are out of scope, since every
    import drops them today (feature 60a) and supporting them changes song
    storage; saved filter presets are out of scope for now.
    - **76a. Anime metadata cache + backfill** - done 2026-09-25. Season year, format,
      AniList average score, genres, and ranked tags stored on `Anime`,
      filled on every import and by a Settings backfill that batches AniList
      `id_in` queries rather than one request per anime.
    - **76b. Study filter panel** - done 2026-09-25. A Filters button in
      Study's header (with an active-count badge) opens `StudyFiltersModal`:
      OP/ED, year and AniList-score ranges, format, genres (tap to require,
      again to exclude), and a tag search with require/exclude chips and a
      min-relevance slider. Edits are a draft applied with Apply. Filters
      travel as one JSON `filters` param on `/api/study/next`, validated by
      `parseStudyFilters` and applied by `studyFilterCondition`
      (`server/utils/studyFilters.ts`) inside `dueCardCondition`, so the next
      card, "N left", withheld-new count, and prefetch lookahead agree;
      `baseDueCondition` stays filter-free, so Home, Decks, and Stats are
      unfiltered. Saved in `localStorage` (`gaqSrs:studyFilters`) and read
      during setup so the first fetch is already filtered. An active year,
      score, or format filter drops anime whose value is unknown; require
      lists need every entry; the tag rank applies to excludes too.
      `GET /api/study/filter-options` lists the years, formats, genres, and
      tags present among anime with cards. "All caught up" names active
      filters and offers Edit filters and Clear filters.
    - **76c. User-list filter** - done 2026-09-25. An "Anime list" section in
      the Filters popup takes an AniList or MyAnimeList username;
      `GET /api/study/list-anime` (`resolveListAnimeIds`,
      `server/utils/studyListFilter.ts`) fetches that Completed list once and
      returns only the AniList ids of library anime that have cards. MAL ids
      are mapped with batched `idMal_in` queries (`fetchAniListIdsByMalIds`),
      not feature 58's one request per anime. `StudyFilters` gained
      `listAniListIds` (null = off, [] = matched nothing) and `listSource`
      (site, username, fetchedAt, for display), set together; the query
      filters on `anime.aniListId`. The ids are a snapshot: anime added later
      join only after Refresh.
77. **Build a deck from filters** - done, in two sub-features.
    Reuses feature 76's filters (year, AniList score, format, genres and tags
    with include/exclude and min rank, OP/ED, and a public AniList/MAL
    Completed list) to fill a manual deck, from the "+ New deck" form or an
    existing manual deck's detail view: filter, see the matching library anime
    with cover and card count, tick the ones wanted (all ticked by default),
    and add their cards in one action. Decisions made when it was added:
    **snapshot, not a live smart deck** - it only adds `DeckCard` rows like
    feature 73, the deck does not store its filters, cards already in the deck
    are skipped, and shows imported later do not join by themselves (re-run to
    top up); **library only** - a show appears only if it already has cards,
    nothing is imported from AniList. OP/ED narrows which of a picked show's
    cards are added. Study's own saved filters (`gaqSrs:studyFilters`) are not
    touched.
    - **77a. Shared filter form + filtered anime preview** - done
      2026-09-25. The filter controls moved out of `StudyFiltersModal` into
      `StudyFilterForm.vue` (`v-model: StudyFilters`, fetches its own options
      on mount; Study unchanged). `listFilteredAnime` (`server/utils/
      deckFilterPreview.ts`) joins card, song and anime under
      `studyFilterCondition` and returns `{ anime: FilteredAnime[],
      totalCards }`, each anime's `cardCount` counting only matching cards;
      no active filter returns every anime with cards. `POST
      /api/decks/filter-preview` takes `{ filters?: string }` (the
      `/api/study/next` JSON-string format) and is POST only because a list
      filter can carry 5000 ids.
    - **77b. Pick shows + add to deck** - done 2026-09-25.
      `DeckFilterCardsModal.vue` puts `StudyFilterForm` beside a live list of
      matching shows (refetched 300ms after a change, stale answers dropped),
      each with a checkbox, all ticked by default; unticks are kept as a set so
      a newly matching show arrives ticked. Add sends the filters behind the
      list on screen plus the ticked anime ids to `POST
      /api/decks/copy-filtered` (`{ deckId, animeIds, filters? }` ->
      `{ added, alreadyInDeck }`, `copyFilteredCards` in
      `server/utils/deckFilterPreview.ts`), one INSERT ... SELECT over the same
      join and `studyFilterCondition` as the preview, so it adds exactly the
      cards counted. Reached from "From filters" on a manual deck's Add cards
      block and "From filters..." on the "+ New deck" form, whose `create` mode
      makes the deck first and keeps it if the copy fails, like feature 73.
      Unlike "Import from deck", Escape closes it even from a field.
78. **Season filter** - done 2026-09-26. Winter / Spring / Summer / Fall
    chips under Year in the shared filter form (77a's `StudyFilterForm`),
    applied on top of the year range: "Spring 2009" is year 2009 to 2009 plus
    Spring; "2009-2012 plus Fall" is every Fall show in those years. Any
    number of seasons counts as one active filter. `StudyFilters` gained
    `seasons` after `yearMax` (server and client copy; a set saved before 78
    reads as `[]`), applied by `studyFilterCondition` as `inArray(anime.season,
    ...)`, so Study, 77's preview, and 77's copy all respect it. AniList's
    `season` is stored on `Anime` (migration `0022_anime_season`), fetched by
    every AniList details query, and an unexpected value maps to null rather
    than failing an import. The migration reset `aniListDetailsCheckedAt` so
    the existing Settings backfill refilled the library: run 2026-09-26, 317
    of 319 filled, 316 with a season (AniList gives one to movies and OVAs
    too; only 3 have none). An active season filter drops anime with no
    season. AniList's season is the broadcast season, so a late-December
    premiere counts as Winter of the next year.
79. **Auto Reveal for typed answers** - done 2026-09-26. Added to
    `build-plan.md` 2026-09-26. Auto Reveal (features 38/46) runs while Typed
    Answers (feature 65) is on, using the same popup, modes, and interval.
    When the countdown runs out, the round is submitted as it stands, graded
    exactly as a manual Submit: an anime box with text but no picked
    suggestion counts as blank, and a blank required answer is a fail. The
    usual result panel, score, and combo follow. Video and Both keep the clip
    or cover veiled during the countdown and unveil it on the result panel.
    Info adds only the timer, since typed mode already hides the info panel
    until the result. The countdown pauses with playback, holds while a popup,
    the card editor, or a history Preview is open, and is cancelled by an
    early submit. Client-only: no server, schema, or scoring change.
80. **Library health check** - done 2026-09-26. A Settings section,
    Library health (`?section=health`), scans for cards that cannot play: a
    local video/audio path whose file is missing on disk (feature 42 left that
    case out of scope) or sits outside every library folder (`/api/media`
    404s both), and cards with no source the Clip source setting (feature 64)
    allows. `GET /api/cards/health` (optional `?cardId=`) returns
    `{ checked, clipSource, hasDefaultDownloadFolder, issues }`, each issue a
    card plus the `CardHealth` that `classifyCardHealth`
    (`server/utils/libraryHealth.ts`) computed. Each row offers only fixes
    that can work: Re-download (clears the stale path first, since feature 8
    refuses to download over a set path), Clear path (only when the card keeps
    another source, per feature 4), Re-source through the new card-scoped
    `POST /api/cards/resource` (60c's `refreshCardSources` with a `cardIds`
    filter), and Delete (61) behind a confirm. An outside-library file gets
    no Clear or Re-download, because clearing a path deletes its file; its
    fix is adding the folder back. Nothing changes until a fix is clicked,
    and each row re-checks itself afterwards.
81. **Deck detail uses the Cards view** - done 2026-09-26. A deck's card
    list (artist, anime, and manual) reuses `/cards`' dense table and
    inspector rail (feature 50c) in place of the row list with per-row
    buttons, through components extracted from `/cards`: `CardTable.vue`
    (optional checkbox and Due columns) and `CardInspector.vue` (player,
    details, download, deck membership, edit, delete, plus an `actions`
    slot), with the display helpers in `app/utils/cardDisplay.ts`. Manual
    decks put "Remove from deck" in that slot and keep 61c's "from your
    library" delete wording; unticking the current deck in the rail's Decks
    panel also drops the row. Search, infinite scroll (35c), Add cards,
    criterion, and export are unchanged. A manual deck graded on anything but
    the anime title hides the Due column and Due/Box tiles, since
    `/api/decks/cards` returns the title track's schedule. The Preview
    modal, and with it feature 16's song title/slot/artist edit, is no longer
    reachable from `/decks`, matching `/cards` since 50c.
82. **One-click update** - done, in two sub-features. Added to
    `build-plan.md` 2026-09-26. The packaged app installs a newer release
    itself on request instead of only linking to it (feature 54, plus the
    `direct-download-update-notice` fix, which made `GET /api/version`
    return `downloadUrl` and `releaseNotes` and Settings > About show a
    per-platform download link and the notes). The release zip is downloaded
    into the user-data directory and verified against the `sha256:` digest
    GitHub publishes on each release asset (checked 2026-09-26: present on
    every v1.4.0 asset), so the release process needs no checksum file. An
    asset without a digest is refused. Update files never touch user data,
    which already lives in the user-data directory; migrations run on boot.
    Packaged builds only; a non-writable install folder or any failure falls
    back to the manual download link.
    - **82a. Download, verify, and stage** - done 2026-09-26. Server routes
      plus a Settings progress state ending at "Ready - restart to update";
      nothing outside a staging folder changes. The compiled launcher sets
      `GAQ_SRS_INSTALL_DIR` (absent means not packaged, so no update is
      offered). `POST /api/update/download` and `GET /api/update/status`
      (`server/utils/selfUpdate.ts`) stream the asset to
      `<dataDir>/updates/`, fail only on a 30s stall, check the SHA-256 and
      size, unzip with `fflate` into `updates/staged/` behind a zip-slip and
      layout check, and write `ready.json` last; a staged build not newer than
      the running one is deleted on the next status read.
    - **82b. Swap and relaunch** - done 2026-09-26. `POST
      /api/update/restart` copies each staged item beside its target as
      `.new` (data and install dirs can be on different volumes), then renames
      the running binary (`basename(process.execPath)`, so a renamed binary
      keeps its name) and the three folders to `.old` and the `.new` copies in,
      restoring everything on any failure (`swapInstall`,
      `server/utils/selfUpdateSwap.ts`). It then responds and exits; a small
      OS shell (`/bin/sh`, or PowerShell on Windows, values passed as
      arguments or env vars) waits for the old pid and starts the new binary
      with `GAQ_SRS_SKIP_BROWSER=1`, so no second tab opens. The launcher
      deletes `.old`/`.new` leftovers only once the new server answers, so a
      build that cannot start leaves the old files for manual recovery. The
      About panel shows "Restarting...", reloads when `/api/version` reports
      a different version, and gives up after 60 seconds with a message.
      macOS binaries are already ad-hoc signed by `bun run package`, and a
      file the app downloads itself carries no quarantine flag. Proved end to
      end on macOS arm64 with two local packaged builds; the Windows path
      (renaming the running `.exe`, PowerShell's `Wait-Process`) is untested.
83. **Library scan** - done 2026-09-26. A "Recover cards from files" panel
    in Settings > Library health, below feature 80's scan, that rebuilds cards
    from clips already in the library folders after their cards were deleted.
    Feature 61 keeps a deleted card's `Song`/`Artist`/`Anime` rows and feature
    8 names downloads `<anime romaji> - <slot> - <artist>.<ext>`, so a file
    maps back to its song locally, with no network call. `planLibraryScan`
    (`server/utils/libraryScan.ts`, pure) keys both sides with
    `sanitizeSegment`, NFC, and lowercase, drops one ` (N)` copy suffix, and
    sorts each file into create (song with no card), attach (card with a null
    local path of that kind), already used, duplicate, unmatched, or ambiguous
    (a key matching two songs, never guessed). `GET /api/cards/recover`
    previews it (`loadLibraryScan` in `libraryScanLoad.ts` walks every library
    folder, not following symlinked directories, capped at 20,000 files);
    `POST /api/cards/recover` takes `{ paths }`, recomputes the plan, and acts
    only on paths it still offers (`selectRecoverActions`), in one transaction
    with an `IS NULL` guard on attaches. Created cards hold local paths only and
    start at box 1; review history, notes, and deck membership are not
    recoverable. Unmatched files are listed for re-adding through `/cards`
    search. No sidecar file is written to the library.
84. **Kai mascot overhaul** - done 2026-09-26, five sub-features. Kai (a
    pink-twintailed girl in bunny-eared headphones and a black sailor
    uniform) replaces Temi as the mascot, and her expression sheet sets the
    look everywhere: sakura pink and cream, yellow stars and music notes,
    periwinkle blue for a wrong answer, chunky rounded outlined lettering,
    and soft-outlined pill banners. Presentation only: no data, route,
    scoring, or scheduling change.
    - **84a. Kai assets** - done 2026-09-26. 13 pose cutouts
      (`public/mascot/kai-<pose>.webp`: cheer, slump, think, point, clap,
      surprised, laptop, giggle, sleepy, shy, peek, ready, wave), hero art
      (`kai-hero-1056/528.webp`), and a face-crop favicon and touch icon.
      `MascotKai.vue` (`pose`, `size`: hero 150 / companion 96 / small 56px
      tall, `alt`) replaced `MascotTemi`: Home hero `wave`, all caught up
      `sleepy`, empty `/cards` `laptop`, empty `/decks` `point`. The sheet's
      lettered banners were not cut; they become DOM text in 84d.
    - **84b. Themes and tokens** - done 2026-09-26. `main.css`'s `:root`
      (and `.theme-light-scope`) holds the light Kai palette plus every shared
      token; `:root[data-theme="dark"]` (and `.theme-dark-scope`) overrides the
      palette. New tokens `--star`, `--note`, `--outline`; veils, scrim, glass,
      and `--text-shadow-overlay` are per theme, the record stays dark. Fonts
      are Mochiy Pop One (display) and Zen Maru Gothic (body). The preference
      (`light` default, `dark`, `system`) lives in `localStorage`
      `gaqSrs:theme`; `THEME_BOOT_SCRIPT` (`app/utils/theme.ts`), inlined in
      `<head>` by `nuxt.config.ts`, sets `data-theme` before first paint, and
      `plugins/theme.client.ts` syncs `useTheme()` after hydration and follows
      OS changes under System. Picked in a new Settings > Appearance section
      (`SettingsThemeControl`, after Playback).
    - **84c. Study player** - done 2026-09-26. `StudyPlayerKai.vue` (one
      `mood` prop) puts Kai on `StudyMediaPlayer`'s veils: `ready` ("Ready?"
      until the clip first plays, via a `hasStarted` flag reset on
      `loadstart`), `paused`, `listening` (clapping, floating notes; replaced
      the equalizer icon), `loading` (peeking over an indeterminate pill bar,
      wrapping the existing `ActivityStatus`), and `error` (slumped, above the
      unchanged retry and download actions). No mascot on cover-art cards or
      with `hideListeningLabel`, as before. The card and frame take 2px
      `--outline` borders with star and note corner stickers (hidden when
      expanded); the controls are a floating outlined pill with SVG play,
      pause, and speaker icons and a pink gradient scrub fill. Motion stops
      under `prefers-reduced-motion`. Playback logic unchanged.
    - **84d. Answer feedback** - done 2026-09-26. Global `.kai-banner`
      (`-pass`, `-fail`, `-neutral`) classes in `main.css`. `StudyQuizResult`
      shows Kai (`cheer` / `slump` / `think`) instead of the check circle, a
      banner heading ("Correct!", "Wrong..." (was "Not quite"), "Answer
      revealed"), and a "Nice Guess!" sticker when a bonus row scores. A
      manual Pass/Fail shows `StudyGradeSticker` over the player for 1.1s
      (`GRADE_STICKER_MS`, riding `flashGrade`), with the player's own Kai
      hidden meanwhile. `StudyMediaPlayer`'s new `guessing` prop (a typed
      round is open) makes the playing veil read "Guess?" with Kai thinking
      and raises all veil content above the answer boxes.
    - **84e. Site-wide pass** - done 2026-09-26. Kai's head (`giggle`) is
      the rail's logo, linking Home; the rail's active item is an outlined
      sticker. Home's hero panel shows the hero illustration on its right,
      masked into the panel, with a pill "Ready to go" badge.
      `MascotState.vue` (`pose`, `size`) puts Kai beside page loading
      (`laptop`), load-error (`slump`), no-match (`surprised`), empty-deck
      (`shy`), empty-chart (`sleepy`), and empty-inspector (`point`)
      messages on Home, Cards, Decks, Stats, and Settings. All nine
      `.backdrop > .panel` modals take a 2px `--outline` border and the
      larger radius.
85. **Insert songs** - done 2026-09-26, two sub-features. Import, study, and grade AMQ insert
    songs alongside OP/ED themes, opt-in behind a persistent Settings toggle
    ("Include insert songs", default off, like AMQ's own lobby setting), so
    imports and "Add all" behave exactly as today until it is turned on.
    AnisongDB's unnumbered `"Insert Song"` entries (dropped today by
    `toThemeSlot`, the `OP_ED_ONLY` search filter, and `collectSongResults` in
    `server/lib/anisongdb.ts`) are stored with the slot `IN-<annSongId>`
    (for example `IN-21049`), so a re-import keeps them stable and a single
    search result is enough to name one. That number is
    internal only: it is never shown and never graded. No song schema
    migration, since `Song.themeSlot` is free text and `(animeId, themeSlot)`
    uniqueness still holds.
    - **85a. Setting, import, and storage** - done 2026-09-26. The "Include
      insert songs" setting (`MediaLibrarySettings.includeInsertSongs`,
      migration `0023`, `POST /api/media-library/include-insert-songs`); with it on, anime import, song search, and artist import stop
      dropping insert songs, and they show in `/cards`' add-candidate groups
      labelled "Insert" (`formatThemeSlotLabel`). AnimeThemes has no inserts,
      so `findThemeMatch`, `resolveThemes`' title pairing, and 60c's
      `matchTheme` never pair an insert with an OP/ED (`isInsertSlot`,
      `server/utils/themeSlot.ts`). The lookup routes pass `includeInserts`
      into the source helpers, and copies of one insert collapse onto their
      lowest `annSongId`.
    - **85b. Study, grading, and stats** - done 2026-09-26. The OP/ED filter (Study and
      deck-from-filters) gains Insert, the OP/ED number answer gains an
      "Insert" choice that an insert passes with no number, `/stats`' OP vs
      ED split gains an Insert bucket, and every slot label reads "Insert"
      rather than the internal `IN-<annSongId>`. `ThemeSlotType` gained `"IN"`
      (`normalizeThemeSlot` maps an insert to `{ type: "IN", number: 0 }`), the
      Study filter's `themeTypes` and stats' `ThemeKind` gained `"IN"`, and the
      Insert choice and Inserts chip always show, since hiding them per card
      would give the answer away. Card edit forms still show the raw slot.
86. **Guess the Anime party mode** - done 2026-09-26, six sub-features. A
    host-run, in-person or streamed "guess the anime" game in the style of
    https://github.com/ualkotob/guess-the-anime-playlist-tool, shipped as a
    second binary, `gaq-party`, that `bun run package` builds alongside the
    SRS and that shares its user-data directory, so the SRS's decks and
    filters feed it directly. One process runs the built Nitro server on
    127.0.0.1 behind two `Bun.serve` listeners:
    - **Display port** (loopback only) - a read-only screen for a projector,
      an OBS browser source, or a Discord screen-share. It renders what the
      server sends over server-sent events and reports playback position
      back.
    - **Control port** (LAN-reachable, so a phone can be the remote) - the
      password-locked host panel.

    The server owns the game state. The display never receives an answer
    before the host reveals it: clip URLs are opaque tokens, and the title,
    song, artist, and slot arrive only on reveal. Party play never writes
    `ReviewLog`, `Card`, or `CardTrack`, so it cannot move a Leitner box or a
    stat. Out of scope: the reference tool's OpenAI, YouTube, Google Images,
    and character modes.
    - **86a. Party server, two ports, and host password** - done 2026-09-26.
      `bun run party` (`launcher/party.ts`) runs the built app on internal
      `127.0.0.1:4002` behind a display door (`127.0.0.1:4000`) and a control
      door (`0.0.0.0:4001`), each with its own allowlist
      (`launcher/partyDoors.ts`). The doors overwrite
      `x-gaq-party-door`/`x-gaq-party-client-ip`, which the app trusts.
      `server/middleware/party.ts` 404s every `/party/**` and `/api/party/**`
      route outside the party process (`GAQ_PARTY=1`), or on the wrong door,
      and requires the `gaq_party_session` cookie on `/api/party/host/**`
      (rules in `server/utils/partyAccess.ts`).
      - **Password:** a `party_host` singleton (migration `0024`), hashed with
        `node:crypto` scrypt (`partyAuth.ts`), not `Bun.password`, since
        `bun run dev` and Vitest run under Node. It is set or replaced only
        from a loopback client (`POST /api/party/password`), which is also the
        forgotten-password path.
      - **Login:** `POST /api/party/login` allows 5 failures per IP per
        minute. Sessions are in memory for 12h.
      - **Pages:** client-rendered (`routeRules '/party/**': { ssr: false }`)
        on a rail-less `party` layout.
      - **Shared launcher setup:** `launcher/serverEnv.ts` now holds what both
        launchers need.
      - **Packaging and updates:** `bun run package` ships `gaq-party[.exe]`
        beside `gaq-srs` in every zip. The one-click update swaps it in as an
        `optional` item, added when an older install has none.
    - **86b. Game state and display sync** - done 2026-09-26. A pure model
      (`server/utils/partyGame.ts`) holds `PartyGameState`: a queue of
      `PartyQueueItem { token, cardId, clip, answer }`, `index`, `phase`
      (`idle`/`guessing`/`revealed`), `playing`, `startAt`, and
      `seekTo`/`seekSeq`. A reducer applies `PartyCommand`s (`load`, `play`,
      `pause`, `seek`, `next`, `previous`, `reveal`, `clear`), and
      `toDisplayState`/`toHostState` derive the two views.
      - **Store:** `partyStore.ts` keeps one in-memory game with listeners.
        `load` picks each card's clip the way Study does (local over remote,
        video over audio, honouring Playback mode and Clip source) and drops
        cards with none.
      - **Host routes:** `POST /api/party/host/command` plus the state and SSE
        stream routes.
      - **Display routes:** `/api/party/display/stream` (SSE), `clip?t=`
        (token to ranged file or stream cache), and `position` (host-only,
        no version bump).
      - **No leaks:** the display view never carries a path, URL, card id,
        or answer before reveal.
      - **Display page:** a click-to-start screen for autoplay, then
        `usePartyDisplay` plus `PartyDisplayPlayer` (a plain `<video>`, with
        Kai's veil for audio) and `PartyRevealOverlay`.
      - **Launcher:** the doors got a 30s idle timeout, a plain 502 on a dead
        upstream, and the launcher exits on SIGINT/SIGTERM.
    - **86c. Host panel: queue and transport** - done 2026-09-26. The
      logged-in host page (`PartyHostDashboard`) has three parts:
      - **Queue builder** (`PartyQueueBuilder`): All cards, Artist, Anime,
        or Manual deck with search; Study's filters through
        `StudyFiltersModal`/`StudyFilterForm` (which gained `apiBase`, plus
        `title`/`hint` on the modal); and shuffle. It resolves through
        `POST /api/party/host/queue-preview` (`partySources.ts`, reusing
        `cards.ts`'s now-exported `scopeFilter` and `studyFilterCondition`,
        shuffled, then capped at 2000). Host-door wrappers re-export the deck
        list, filter-options, and list-anime handlers.
      - **Now playing** (`PartyNowPlaying`, fed by `usePartyHost` over the
        host SSE stream): the answer, a Hidden/Revealed chip, a seekable
        progress bar from the display's reports, Previous/Play-Pause/Next/
        Reveal, the random-start toggle, and End game behind a confirm.
      - **Queue list** (`PartyQueueList`): tap a song to jump to it.
      - **Model:** gained `jump` and `settings { randomStart }`. Random
        start rolls a `startFraction`, which the display turns into seconds
        once it knows the duration, never in the last 15s. The toggle
        applies from the next song and survives End game.
      - **Clip fixes:** a stale local path now falls back to the stream, and
        the current and next two remote clips are prefetched on every
        move.
    - **86d. Screen effects** - done 2026-09-26.
      - **Model:** `PartyEffects { blur (0-40px), pixelate (0 or 4-64px
        blocks), decay, decaySeconds (5-120), muted, picture:
        video|blackout|cover }` lives in the game as `effects` (the current
        song) and `nextEffects` (a one-shot preset). The `effects` command
        (`{ target: current|next, effects | null }`) sets them. Moving to a
        song applies and clears `nextEffects`, otherwise `effects` carries
        over, and it survives End game.
      - **Display:** revealing lifts every effect. `PartyDisplayPlayer`
        applies CSS blur (with a slight zoom to hide soft edges), `muted`,
        blackout (Kai's veil), and cover mode. `PartyPixelCanvas` draws the
        picture small and scales it up unsmoothed each frame. Decay runs
        from the song's own start position (`app/utils/partyEffects.ts`).
      - **Cover route:** cover mode fetches through `GET
        /api/party/display/cover?t=`, so no AniList URL reaches the display.
      - **Host:** `PartyEffectsPanel` has "This song" (live, throttled) and
        "Next song" (Arm, an Armed badge, Cancel) tabs.
      - **Changed from the plan:** the plan's "cover-art record" became this
        cover picture mode, a plain cover subject to blur and pixelate
        rather than Study's spinning record, since an unobscured cover would
        give the answer away.
    - **86e. Lightning rounds** - done 2026-09-26.
      - **Config:** `PartyLightning { mode, guessSeconds 5-60, revealSeconds
        3-30 }`, set by the `lightning` command, and it survives End game.
      - **Timing:** the display reports `elapsed` play time with each
        position. On every accepted report the store runs the pure
        `lightningStep`: reveal once `guessSeconds` have played, move on
        `revealSeconds` after the reveal (`revealedAtElapsed`, so an early
        manual reveal counts), and pause at the queue's end. Every lightning
        song starts at a random point.
      - **Modes:** own the picture (only Mute carries through): regular,
        blind (veil), peek (a growing, drifting `clip-path` circle), cover
        (sharpening from 64px blocks), and clues, tags, and title.
      - **Hints:** clues, tags, and title are server-computed
        (`server/utils/partyLightning.ts`) from each song's anime details
        (year, season, format, score, genres, and tags, loaded in one query
        per load). Only what has been revealed so far is sent. Titles mask
        letters and digits in a token-seeded order.
      - **Display:** shows a countdown bar and `PartyLightningHints`.
      - **Host:** `PartyLightningPanel` (mode, times, Start/Stop), plus a
        "Lightning: mode" chip in Now playing and a note on the Effects
        panel.
    - **86f. Host polish** - done 2026-09-26.
      - **Timer:** `timer { seconds, endsAt, autoReveal }`. Any move clears
        it, and the store's server-side timeout reveals at `endsAt`.
      - **Scoreboard:** `{ players, visible }` (up to 20 players, 24-char
        names, ids from `nextPlayerId`), shown ranked on the display while
        visible.
      - **Banner:** `{ text, shownAt }`, shown for 4s.
      - **Lobby music:** `{ enabled, volume }` plays shuffled tracks from a
        `party-music` folder beside the database (`partyMusic.ts`, created
        on first use, re-read each time). It plays only while no song is
        playing, fading in and out and cutting instantly when a song starts.
        Served by index from `/api/party/display/music`, and listed at
        `/api/party/host/music`.
      - **What End game keeps:** the scoreboard and music survive it; the
        timer and banner do not.
      - **Host:** `PartyShowPanel` (timer presets and custom, banner, music)
        and `PartyScoreboardPanel`.
      - **Hotkeys:** `usePartyHotkeys` (Space, R, N/Right, P/Left, M, T, S,
        ?), ignored in text fields, with `PartyHotkeyHelp`.
87. **Delete and bury from Study** - done 2026-09-28. Study's Edit card panel
    (`StudyCardEditPanel`) gains a Delete action behind an inline two-step
    confirm, reusing `DELETE /api/cards` and feature 17/61's local-file
    cleanup, after which Study moves on to the next card. It also gains Bury,
    which skips the card for the rest of the session without a review or any
    change to its schedule. `E` opens and closes the panel (the key was free
    once `/study` lost immersive mode). Buried card ids are session-only
    client state, cleared on a scope change and never stored, and are left
    out of the next card, the prefetch lookahead, and "N left". As built,
    Bury and Delete sit in a row at the top of the edit form, since the form
    scrolls inside the side panel.
88. **Undo last review** - done 2026-09-28. An Undo action on Study (button
    beside Previous card, on the typed result panel, and on "All caught up",
    plus a `U` hotkey) reverses the most recent review of the session: it deletes that
    `ReviewLog` row, restores the track's box, streak, and due date, and serves
    the card again so it can be re-graded. Repeatable back through the session
    log (feature 52's `sessionHistory`) newest first. `ReviewLog` stores only
    `boxBefore`, and a track's streak and due date cannot be derived from it,
    so every review now also writes `streakBefore` and `nextReviewAtBefore`;
    rows logged before this feature have them null and cannot be undone. The
    server refuses an undo unless the row is the latest review for its
    `(card, criterion)`, so undos cannot apply out of order. Covers manual
    Pass/Fail and typed answers (features 65-67), where an undone round also
    takes back its session points and combo. As built: `POST /api/study/undo`
    (`undoReview`, `server/utils/studyUndo.ts`) returns 404 for a row already
    gone and 409 for a pre-88 or not-latest row; `GET /api/study/next` gained
    `prefer=<cardId>`, which serves that card first when it is still due; a
    non-title track row created by the undone review is deleted rather than
    reset.
89. **Suspend cards** - done 2026-09-28. A stored per-card `suspended` flag
    keeps a card in the library but out of Study (next card, "N left", the
    prefetch lookahead) and out of Home's and Decks' due counts, on every
    grading track, until unsuspended. Set from Study's Edit card panel beside
    Bury (Study then moves on), the `/cards` inspector, and `/cards`' bulk
    selection bar; `/cards` gains a Suspended filter and a badge on suspended
    rows. Unlike feature 87's Bury it persists. It never changes a card's
    schedule or review history. As built: the exclusion lives in
    `baseDueCondition` plus `/stats`' review forecast; `POST /api/cards/suspend`
    takes `{ ids (1-500), suspended }`; `/api/cards` and `/api/cards/ids` read
    `suspended=1` through a shared `CardListFilters` object; a suspended row
    shows "-" for Due.
90. **Party players and buzzer** - done 2026-09-28, four sub-features. Players
    join `gaq-party` from their phones and buzz in; the host panel and display
    gain scoring, queue editing, and a results screen. Party state stays in
    memory, as with feature 86: no schema change, and party play still never
    writes `ReviewLog`, `Card`, or `CardTrack`.
    - **90a. Player door and joining** - done 2026-09-28. A third `gaq-party` port,
      `0.0.0.0:4003` (`GAQ_PARTY_PLAYER_PORT`), serving only the player page
      and player API, beside feature 86a's display (`127.0.0.1:4000`) and
      control (`0.0.0.0:4001`) doors. The join address is shown on the display.
      A player enters a name (a 4-letter room code originally gated joining and
      was removed 2026-10-03 by the `remove-party-room-code` fix); the name and
      a player session are remembered on the phone, so a reload or rejoin goes
      straight back in. Joined players are scoreboard players (86f's
      `PartyScoreboard`, 20-player cap), marked connected or not, and the host
      can rename or remove them. The player door never receives an answer before the reveal. As built:
      `createPlayerRegistry` (`server/utils/partyPlayers.ts`, one instance as
      `partyPlayers` in `partyStore.ts`) holds token -> player id
      sessions (valid only while the player exists), and open-stream counts;
      `PartyPlayer` gained `phone`/`connected`, `PartyGameState` gained
      `joinInfoVisible`, `toPlayerState` builds the phone view, and
      `playerJoin`/`playerConnection` are internal commands the host route
      cannot send. Routes: `/api/party/player/{join,me,name,stream}` and host
      `GET join-info`. Page `/party/play`.
    - **90b. Buzzer rounds** - done 2026-09-28. A host toggle for buzzer mode. While a song is
      guessing, phones show a Buzz button; the first buzz, ordered by server
      receipt, pauses playback, locks the others out, and names the buzzer on
      the display and host panel. Correct gives a point and reveals; Wrong
      locks that player out for the rest of the song and resumes playback.
      Phones show whether they can buzz, who buzzed, and the reveal. As
      built: `PartyGameState` gained `buzzerEnabled` (kept across End game)
      and `buzz: PartyBuzz { playerId, lockedOut, winnerId }` (reset on every
      move); host commands `buzzer` and `buzzJudge`, internal `buzz`;
      `POST /api/party/player/buzz`; an auto-reveal timer waits while someone
      answers. The phone view carries the answer only once revealed. The
      display shows a "buzzed in!" overlay with a Web Audio chime and credits
      the winner on the reveal.
    - **90c. Host scoring and queue editing** - done 2026-09-28. After a reveal, one tap per
      player awards the point, the first buzzer highlighted. The running queue
      can have songs removed, reordered, or appended instead of a new load
      replacing it. As built: `PartyGameState.awards` (token -> player ids,
      server-side only; the host view gets `currentAwards`), host commands
      `award`, `queueRemove`, `queueMove` (upcoming songs only), and `load`
      with `append`.
    - **90d. Round summary** - done 2026-09-28. A display results screen, on demand between
      songs and automatically at the end of the queue: ranked standings and
      each played song with who scored it. As built: `summaryVisible` and a
      host `summary` command; Next on the last song and a lightning round's end
      show it; `buildSummary` counts the current song only once revealed.
91. **Party display polish: round points and a movable layout** - done
    2026-09-29, two sub-features on `/party/display`.
    - **91a. Round points** - done 2026-09-29. Every point a player gains during a song (a
      buzz judged Correct, a one-tap award, or the scoreboard's +/-) adds to a
      per-song tally shown in a small side panel until the next song starts.
      The display settles score changes, waiting until 2 seconds pass with no
      further change, then shows one prominent "+N name" pop per player and
      updates the scoreboard, so four quick +1 taps read as a single +4. The
      host panel stays instant. The reveal card no longer says "<name> got
      it!".
    - **91b. Movable, resizable display layout** - done 2026-09-29. A layout mode (`L`, or a
      button that appears with the pointer) where each floating piece (reveal
      card, scoreboard, round points, timer, song count, join chip, lightning
      hints) can be dragged and resized from a corner handle, its contents
      scaling with it. Pieces not showing appear as samples while arranging.
      Saved in that display's browser as screen fractions, with a Reset
      layout action. As built: `app/utils/partyLayout.ts` (pure) holds
      `PARTY_PIECES`, each piece's fixed anchor, defaults, and the move,
      resize, and parse math; `usePartyLayout()` shares the layout and the
      `editing` flag; `PartyLayoutFrame.vue` places each piece and handles
      dragging; `localStorage` key `gaqSrs:partyLayout` stores
      `{ v: 1, pieces }` with only moved pieces. The lightning hints card
      moves while its full-screen backdrop stays.
92. **Custom deck pictures** - added to `build-plan.md` 2026-10-03, in two
    sub-features, both built and merged. A user can give a created deck their own
    picture: they pick an image file, the app stores a copy in the user-data
    directory (so a packaged build keeps it), and the picture replaces the
    tinted placeholder on the deck's `/decks` tile and detail header. It can be
    replaced or removed, and a deck with none looks exactly as it does today.
    - **92a. Storage and routes** - done 2026-10-03. A nullable `Deck.imagePath` column
      (Drizzle migration), a `deck-images/` folder beside the database, and
      routes to upload (PNG, JPEG, WebP, about 5 MB cap), serve, and remove a
      picture, with cleanup when a deck is deleted. No UI. As built: the stored name
      is `<deckId>-<8 hex>.<png|jpg|webp>`, the format comes from the file's
      magic bytes and never the client's type, `ManualDeck` gains `imageUrl`
      (`/api/decks/image?id=&v=<name>`, `v` busts the cache only), and a replace
      writes the new file, updates the column, then deletes the old file.
      `POST`/`GET`/`DELETE /api/decks/image`; 413 over 5 MB, 415 for another
      format (`deckImage.ts`, `deckImageStore.ts`).
    - **92b. Deck picture UI** - done 2026-10-03. Upload, replace, and remove controls on a
      created deck's detail view, and the picture on its tile and detail
      header.
      As built: `DeckPictureControl.vue` (a "Picture" row above "Graded on" with
      Choose/Replace and Remove, a saving state and inline errors) and a pure
      `app/utils/deckPicture.ts` check (PNG, JPEG, WebP, 5 MB) mirror the
      server's limits. The picture rides the tile's and header's existing
      `coverImageUrl` slot, updates in place via `rawDecks`, and a picture that
      404s falls back to the monogram (`brokenCovers`).
93. **Party: Skip to end** - done 2026-10-04, added to `build-plan.md`
    2026-10-03. A "Skip to end" button in the host panel's Now playing sends the
    existing `seek` command to `duration - 3` (clamped to 0), using the
    duration the display already reports. A `skipSeq` counter in the party
    state makes the display show a short "Skipping..." overlay that carries no
    answer. Works during lightning rounds too. Host-only and in-memory: no
    schema change, and party play never writes `ReviewLog`, `Card`, or
    `CardTrack`. As built: `seek` gained an optional `skip` flag that bumps
    `skipSeq` (kept across End game); `skipTarget` (`app/utils/partySkip.ts`)
    gives `duration - 3` to 0.1s; the host button and `E` hotkey send it; and
    `PartyDisplaySkip.vue` shows "Skipping..." for 1.5s when `skipSeq`
    changes, never on a display's first state.
94. **Import the rest of an anime list** - added to `build-plan.md`
    2026-10-03, done 2026-10-04, in two sub-features. Feature 76c's list filter
    keeps only the Completed-list anime already in the library, so a 502-show
    list shows "27 in your library" and the rest are dropped. When a list is
    active in the deck-building filter form (feature 77), this offers "Import
    the rest": each missing show is imported one at a time (progress, Cancel),
    its allowed themes added as cards under the same rules as a manual "Add
    all" (insert songs follow the Settings toggle, Clip source blocks apply),
    then the list match is re-resolved so the new shows arrive ticked. A
    failing anime is skipped and counted. Deck-building modal only, not
    Study's filter popup. No `project-plan.md` change, like features 73 and
    77: it speeds up filling a manual deck.
    - **94a. Missing-anime resolution + single-anime import** - done
      2026-10-04. `resolveListAnimeIds` also returns `missingAniListIds` (list
      ids with no library anime that has cards). `/api/lookup/import`'s body
      moved to `importAnimeThemes` (`server/utils/animeImport.ts`), and
      `POST /api/lookup/import-cards` (`{ aniListId }` -> `{ aniListId, title,
      added, alreadyAdded, skipped }`) imports one anime and adds a card per
      theme via `addCardsForThemes`, skipping clip-blocked and
      themes-only-gated themes like a manual "Add all".
    - **94b. "Import the rest" UI** - done 2026-10-04. `StudyFilterForm`'s
      `importable` prop (set only by `DeckFilterCardsModal`) shows the missing
      count and "Import the rest (N)" under the list chip. `importAnimeBatch`
      (`app/utils/importAnimeBatch.ts`) runs one anime at a time with a progress
      bar and Cancel between shows, counts failures and shows with nothing
      addable, then re-fetches the list so new shows arrive ticked.
95. **Study scope quick-filters + infinite mode** - added to
    `build-plan.md` 2026-10-04, in two sub-features, both built. Feature
    76's OP/ED filter already narrows a deck session to openings, but sits in a
    small header popup; Study has no way past "All caught up".
    - **95a. Obvious session filters** - done 2026-10-04. As built:
      `StudyThemeChips.vue` (Openings / Endings / Inserts / All, with a note
      that the deck is unchanged) sits in Study's header and on "All caught
      up", driven by `activeThemeChip`/`withThemeChip` in `app/utils/
      studyFilters.ts`; `?themes=OP|ED|IN` (`parseThemesParam`) sets the same
      filter from `/decks`' "Openings only" / "Endings only" links beside
      "Study this deck". Originally: a visible "Studying: <deck>" bar with
      Openings / Endings / Inserts / All chips that apply the existing OP/ED
      filter without altering the deck, plus "Openings only" / "Endings only"
      shortcuts beside "Study this deck" on `/decks`.
    - **95b. Infinite mode** - done 2026-10-04. As built: `GET /api/study/next`
      takes `practice=true`; when nothing is due it returns `getPracticeCard`
      (`server/utils/cards.ts`: scope and filters, not suspended or buried,
      themes-only honoured, least recently reviewed first via
      `pickPracticeId`, just-answered cards last) with `practice: true`.
      `useStudySession` gains session-only `infinite` and `practice`; a
      practice `submit` skips `/api/study/review` entirely, so no `ReviewLog`
      row or schedule change, and its history entry has a null `reviewLogId`
      that undo handles without a server call. Study's header gets an
      "Infinite" toggle, "N left" reads "Infinite practice" on a practice card,
      and "All caught up" offers "Keep going (infinite mode)". Originally: an
      off-by-default Study toggle that keeps
      serving cards after the due queue or daily new limit runs out. Practice
      only: no `ReviewLog` write and no schedule change. No `project-plan.md`
      change, like features 51 and 52: additions to the existing Study screen.
96. **Browse and mass-add by filters** - added to `build-plan.md`
    2026-10-04, in two sub-features, both built. Feature 76's filters only
    search shows already in the library, so adding many new shows by genre, tag
    or era meant searching titles one at a time. A "Browse by filters" modal on
    `/cards` runs the same filter form against AniList's whole catalog, lists
    matches (in-library ones marked), and mass-imports the ticked ones with
    feature 94's one-at-a-time importer (progress, Cancel, failures counted).
    Popularity order, 50 per page, 300-show cap per run, hentai excluded; Study's
    saved filters are untouched. No `project-plan.md` change, like features 58
    and 77.
    - **96a. AniList catalog browse** - done 2026-10-04. `POST
      /api/lookup/anilist-browse` (`{ filters, page }` -> `{ results,
      hasNextPage }`; `parseBrowseBody` in `server/utils/anilistBrowseBody.ts`,
      `browseAniList`/`buildBrowseVariables` in `server/lib/anilistBrowse.ts`)
      queries AniList's catalog 50 per page by popularity with adult titles
      excluded. Years use `startDate` with the exclusive bounds widened, and
      several seasons run as parallel per-season queries merged by popularity.
      Each result carries `inLibrary`/`cardCount` (`withLibraryFlags`: at least
      one card). `GET /api/lookup/anilist-options` returns AniList's genres and
      non-adult tags behind a 24h `createTimedCache`. `requestAniList` is now
      exported. No UI.
    - **96b. Browse modal + mass add** - done 2026-10-04. "Browse by filters"
      on `/cards` opens `CardBrowseModal.vue`: `StudyFilterForm`'s new `catalog`
      prop (options from `/api/lookup/anilist-options` via
      `catalogFilterOptions`, OP/ED and list sections hidden, plain-name tag
      search) on the left, and on the right the matching shows 50 at a time with
      infinite scroll, refetched from page 1 300ms after a filter change with
      stale answers dropped. In-library shows are badged and not selectable
      (`app/utils/browseSelection.ts`); the rest are ticked by default, capped at
      300 per run. Add runs `importAnimeBatch` over `/api/lookup/import-cards`
      with progress and Cancel, then reloads the list and `/cards`. The modal
      cannot close mid-run. Proved against live AniList: a Fall 2013 "Cute Girls
      Doing Cute Things" browse listed Non Non Biyori, importing it added 2 cards,
      and the next browse flagged it in library.
97. **Add to a deck while bulk importing** - added to `build-plan.md`
    2026-10-04, in two sub-features, both built. After a bulk import (96's
    "Browse by filters", 94's "Import the rest") the new cards had to be found
    again in `/cards` and added to a deck by hand. Both imports gain an optional
    manual-deck target (existing, or a new deck by name); each show's cards,
    including ones it already had, join the deck as that show is imported, so
    Cancel keeps what finished. Deck links only: no schedule change. Defaults to
    no deck. No `project-plan.md` change, like features 73 and 77.
    - **97a. Deck target on the import route** - done 2026-10-04. `POST
      /api/lookup/import-cards` takes an optional `deckId` (400 if not a
      positive integer, 404 for a missing deck before any lookup runs).
      `addCardsForThemes` also returns `cardIds` (created and already-present
      cards; skipped themes have none), and `linkCardsToDeck`
      (`server/utils/decks.ts`) adds them, returning `addedToDeck` and
      `alreadyInDeck`, which the route adds to its counts only when a deck was
      given.
    - **97b. Deck picker in the browse modal** - done 2026-10-04. Scope
      narrowed at build time: "Import the rest" needs no picker, since it lives
      inside `DeckFilterCardsModal`, which already has a target deck, and the
      shows it imports arrive ticked there and join that deck through the
      modal's own Add. `DeckTargetPicker.vue` (No deck / an existing manual deck
      / New deck... with a name; first page of decks only) sits in
      `CardBrowseModal`. `app/utils/deckTarget.ts` (`deckTargetProblem`,
      `resolveDeckTarget`) creates a new deck once before the first import and
      switches the picker to it, so a retry never creates it twice; a failed
      create stops the run with the error shown. Every `import-cards` call then
      carries `deckId`, the summary adds how many cards joined the deck, and
      `/cards` refreshes its cards, deck list and memberships afterwards.
98. **Compact, resizable Cards table** - added to `build-plan.md` and built 2026-10-05.
    On smaller screens `CardTable.vue`'s fixed Anime (200px),
    Sources (140px) and Due (92px) columns left the Song column only the
    remainder, cutting song and artist text to "H..". The table (shared by
    `/cards` and `/decks`, features 50c and 81) drops its Sources and Due
    columns, which `CardInspector.vue` already shows as a Sources block and a
    Due tile, and keeps the cover, the song with its artist stacked beneath
    it, and the anime. The Song and Anime columns can be dragged wider at the
    cost of each other, a double-click resets them, and the widths are
    remembered in the browser (`localStorage`, the way the inspector
    width is). Decided at intake: the artist stays stacked under the song
    rather than becoming its own column. Presentation only: no data, route,
    or server change, and no `project-plan.md` change, like features 50h and
    81.
99. **Search your library from Browse by filters** - added to
    `build-plan.md` and built 2026-10-05, in two sub-features, both done. Feature 96's "Browse by
    filters" modal on `/cards` only searches AniList's catalog and can only
    add, so there was no way to ask the library itself a question such as "which
    insert songs have I downloaded". The modal gains a switch between Add from
    AniList (today's behaviour) and Search my library. Library mode reuses the
    shared filter form (year, season, score, format, genres, tags, OP/ED with
    Insert; feature 85b) plus a Downloaded toggle (a local video or audio
    file), and "Show N cards" narrows the `/cards` list itself, with a
    clearable "Library filter" chip, so the inspector, Play, and bulk actions
    work on the results. Searching adds and changes nothing. The Anime-list
    filter (76c) is left out of this mode: its ids can run to thousands and a
    `GET` list route cannot carry them (feature 77 used `POST` for that
    reason). Decided at intake: results show in the normal list rather than
    inside the modal, and Downloaded means any local file. No
    `project-plan.md` change: it deepens §3's existing "Flashcard CRUD"
    bullet, like features 70 and 96.
    - **99a. Library filters on the card list routes** - done. `GET /api/cards` and
      `GET /api/cards/ids` take the filter set and a `downloaded` flag,
      reusing `studyFilterCondition` (feature 76b), and "Delete all matching"
      counts them as an active filter. No UI.
    - **99b. Mode switch + apply to the list** - done. The modal switch, the
      Downloaded toggle, "Show N cards", and the clearable chip on `/cards`.
100. **AniList matches in the deck filter window** - added to `build-plan.md`
    2026-10-05 and built 2026-10-06, in two sub-features, both done. Feature 77's "Add cards from filters" window
    searches only the shows already in the library, by design (an anime with no
    cards would add nothing to a deck), so a user filtering a deck by genre could
    not find the matching shows they had not imported yet; that path existed only
    on `/cards`, in Browse by filters (feature 96) with its deck picker (97).
    The deck window gains a "Not in your library yet" section: after a Search
    AniList press, the same filters run against AniList's catalog through feature
    96a's route and list the shows with no cards. Genre, tag, year, season, score
    and format apply; OP/ED and the Anime list do not, since AniList has neither.
    Add puts the ticked library shows' cards into the deck, then imports the
    ticked AniList shows one at a time with feature 94's importer and links their
    cards to the deck (97a's `deckId`), under the same rules as "Add all", capped
    at 300 shows per run. Decided at intake: AniList is searched only on request,
    so filter changes do not hit it every time; the filter options stay the
    library's own lists; library cards are added first so a cancelled run keeps
    them. No `project-plan.md` change, like features 73, 77 and 96.
    - **100a. AniList section in the deck filter window** - done. The Search AniList
      button and a read-only list of shows not in the library, with infinite
      scroll that loads until enough unowned shows are listed. Fetching moves into
      a shared composable that `CardBrowseModal` also uses. No ticks, no import.
    - **100b. Import and add to the deck** - done. Ticks and the 300 cap; Add runs both
      parts with one combined summary, keeping what finished on failure or cancel.
101. **Listen mode** - added to `build-plan.md` 2026-10-07, done 2026-10-07. A
    `/listen` page paired with `/study` for hosting a guess-the-anime session
    from a deck without the party server (feature 86). It plays every song of a
    scope (all cards, artist, anime, or manual deck, narrowed by Study's filter
    set, saved separately from Study's own) in deck order or shuffled, with Study's player, info panel and
    display toggles (Hide Video, Hide Info, Random start, Auto Reveal), and
    Next/Previous with a "N / total" position. No Pass/Fail, typed answers,
    score, undo, bury or suspend, and nothing is written: no `ReviewLog`,
    `Card` or `CardTrack` change. Reached from a "Listen" button beside "Study
    this deck" on `/decks` and from the rail. Decided at intake: a separate
    page rather than a mode inside `/study`, since `study/index.vue` is
    SRS-and-typed-answer heavy; shuffle default on; the playlist stops at its
    end with a Play again action rather than looping.
102. **Party kick and IP ban** - added to `build-plan.md` 2026-10-10, in two
    sub-features, both built. A kick revokes a player's session and shows their
    phone a "removed by the host" screen; a ban also refuses that IP at join and
    stream on the player door until unbanned. IPs come from the door-stamped
    `x-gaq-party-client-ip` header, are recorded at join, and live in memory only.
    Phones behind one shared IP (a hotspot) are banned together, which the host UI
    says before confirming. An IP ban is a deterrent, not a guarantee: a banned
    person can switch networks.
    - **102a. Kick** - revoke the session, notify the phone, drop the player.
    - **102b. IP ban** - done 2026-10-12. `normalizeIp` (`server/utils/partyIp.ts`)
      lowercases and unwraps `::ffff:a.b.c.d`; the player registry records each
      player's door-stamped address at join, and `ban(playerId)` bans it and kicks
      every player recorded from it. `isBannedPlayerRequest` (`partyAccess.ts`),
      checked in the party middleware, answers `403` to every
      `/api/party/player/*` call from a banned address while `/party/play` still
      loads. Host routes `GET /api/party/host/moderation`, `POST .../ban`
      `{ id }` (`404` unknown, `409` no address) and `POST .../unban` `{ ip }`;
      the scoreboard panel gets Ban with a confirm naming the address and how many
      others share it, plus a Banned list with Unban. A banned phone shows "You
      can't join this game" with no form. Bans live in memory and clear on a
      `gaq-party` restart; addresses are only ever sent to the host panel.
103. **Configurable hotkeys + Space to play/pause** - added to `build-plan.md`
    2026-10-11, in three sub-features, all built. Every Study, Listen and
    Preview hotkey becomes a named action with a default key and an optional
    alternate (play/pause defaults to Space and S; the rest have one default).
    Bindings are plain keys only (no Ctrl/Cmd/Alt), unique across actions, and
    saved in `localStorage` (`gaqSrs:hotkeys`), never the database. Enter,
    Escape, Tab and the typed-answer box keys stay fixed. Tooltips, Study's
    hotkey legend and Listen's button hints read the current key. Rebinding
    lives in Settings > Hotkeys, linked from the Display menu on Study and
    Listen. Party mode's host-panel hotkeys are out of scope. Space must not
    double-fire with a focused button or scroll the page.
    - **103a. Hotkey registry** - done 2026-10-11. `app/utils/hotkeys.ts`
      (pure: 16 actions with per-page scopes, defaults, key normalisation,
      validation, `parseStored`/`serializeOverrides`, `actionForEvent`,
      `hotkeyHint`, `resetBinding`) plus `useHotkeys()`. Conflicts count only
      between actions sharing a page; a taken key is refused, never stolen;
      saved bindings are checked as a set. No UI and no existing handler
      changed.
    - **103b. Wire Study, Listen and Preview** - done 2026-10-12. Registry
      lookups (`useHotkeys().actionFor(scope, event)`) replace every hard-coded
      key check in Study, Listen, Preview and the `/cards` inspector; Space and
      S play/pause; tooltips, the Study legend and the Reveal/Next/Missed/Got it
      hints read the current keys and hide when unbound. `StudyMediaPlayer` takes
      a `hotkeyScope` prop (default `preview`). `app/utils/hotkeyTarget.ts`
      decides when Space keeps its native job: Study and Listen claim it even
      from a focused page-level button, `/cards` and Preview yield to a focused
      control unless a dialog is open behind it, and a control inside a dialog
      always keeps it. `claimSpace` suppresses the key-up too, for Firefox
      (unchecked). Known, not fixed: with a Preview open over Study, Study's
      player stays mounted so S and Space toggle both players.
    - **103c. Settings > Hotkeys** - done 2026-10-12. A Hotkeys section in
      Settings (`/settings?section=hotkeys`, `SettingsHotkeys.vue`, outside the
      settings fetch) lists every action in five page groups with Primary and
      Alternate key buttons: click, press a key, Esc cancels, Backspace or Delete
      clears, Ctrl/Cmd/Alt is refused. A key another action holds, a reserved key
      and the same key in both slots each get a plain message and change nothing
      (`describeBindingFailure`); Reset per action (refused if its default was
      taken since) and Reset all behind a confirm. `captureKey`,
      `describeBindingFailure` and `hotkeyGroups` live in
      `app/utils/hotkeyEditor.ts`. The Display menu on Study and Listen gets a
      "Hotkeys..." link that opens the section in a new tab, and a change there
      reaches an open Study tab with no reload.
104. **Learning status (Known / Learning / New)** - added to `build-plan.md`
    2026-10-11, in two sub-features, both built. Every card shows a
    status chip: New (never reviewed), Learning (in rotation), Known (marked by
    the user), or Suspended (feature 89). Mark known keeps a card the user
    already knows, such as a bulk-imported playlist, out of the Leitner queue;
    Mark unknown returns it. Known cards stay out of Study (next card, "N
    left", prefetch lookahead, infinite mode) and out of Home's and Decks' due
    counts, on every grading track, and marking changes no box, streak, due
    date, or review history. Decisions made at intake: Known and Suspended are
    mutually exclusive (setting one clears the other); unmarking does not reset
    the schedule; New and Learning are derived from review history, not stored;
    Known is per card, not per grading track, like Suspend; feature 87's Bury
    is unchanged and gets no chip.
    - **104a. Known flag + server** - done 2026-10-11. `Card.known` (migration `0035`), excluded
      wherever `suspended` is, `POST /api/cards/known` `{ ids (1-500), known }`,
      a derived status on the card shape, and a Known count in `/stats`
      collection health (its only UI). As built: `status` is one SQL `case`
      expression (`cardStatusExpr`, `server/utils/cardStatus.ts`) in the shared
      card selection, suspended beating known beating reviewed; `setCardsKnown`
      and `setCardsSuspended` each clear the other flag; known cards leave the
      box figures, mature %, and never-reviewed count. Party and Listen never
      read `suspended`, so they ignore `known` too.
    - **104b. Status UI + bulk** - done 2026-10-11. `CardStatusChip.vue` shows
      the status on `/cards` rows, the inspector and Study's info panel (not
      Preview or Listen). Mark known / unknown sits in the `/cards` inspector and
      bulk selection bar; Study's Edit card panel has Mark known, which moves on.
      A Status dropdown replaces the Suspended toggle (`CardListFilters.status`;
      `status=` on `/api/cards` and `/api/cards/ids`, `suspended=1` kept as an
      alias), and "Mark all N matching known" has an inline confirm. `POST
      /api/cards/known` and `/suspend` now also return `statuses`, since
      unsetting a flag lands on New or Learning depending on review history the
      client lacks (`getCardStatuses`, `cardStatusLookup.ts`).
105. **Artist link opens deck + catalog search** - added to `build-plan.md`
    2026-10-11, in two sub-features; 105a is built, 105b is not. Clicking the artist's name
    on a card in Study or Listen opens a new tab at that artist's `/decks` page,
    which gains an "Other songs by this artist" section below the card list: the
    same animethemes/AnisongDB catalog search `/cards` runs for an artist
    (`CardAddArtistResults`), with Add and Add all, so songs the library lacks can
    be added without leaving the page. Preview and the `/cards` inspector keep
    their same-tab artist link, and the Study session is untouched since nothing
    navigates away. Decided at intake: new tab, deck page plus search section
    (not a `/cards?q=` page, not two tabs), Study and Listen only. Artist decks
    only; the search uses the artist's stored name, so a differently spelled
    credit upstream may return nothing.
    - **105a. Catalog section on the artist deck page** - done 2026-10-11. An
      "Other songs by <artist>" block above an artist deck's card list reuses
      `CardAddArtistResults` with the deck's stored name, hidden for anime and
      manual decks and when `artistCatalogQuery` (`app/utils/artistCatalog.ts`)
      returns null (blank, under 2 characters, or `Unknown Artist`). Moved above
      the list from the spec's first placement, since the infinite list buries
      it. The page's `refresh` reloads the first card page with `{ quiet: true }`,
      because the pending state unmounts the detail body and would close the
      catalog modal mid-add; `preview` splices a missing card to the front as
      `/cards` does, and `loadMoreDeckCards` skips ids already loaded.
    - **105b. Open it from Study and Listen** - the artist in `StudyInfoPanel`
      becomes a `target="_blank"` link with `noopener` on `/study` and `/listen`,
      still following Hide Info on Study so it never reveals an answer early.

106. **Anime title opens a Cards search** - added to `build-plan.md` 2026-10-12, done 2026-10-12.
    Clicking the anime title in `StudyInfoPanel` on `/study` and
    `/listen` opens `/cards?q=<romaji title>` in a new tab (`target="_blank"`,
    `noopener`), so the user can trim the pre-filled search (for example to
    "Higurashi") and see every season. Decided at intake: romaji, because it is
    always present and matches the search; the title no longer links to the
    anime deck page from Study and Listen, while Preview and the `/cards`
    inspector keep that same-tab link. Follows Hide Info like the artist link.
    No server change and no `project-plan.md` change.

107. **Offline-first library** - approved 2026-10-12, built in full 2026-10-17. Saved anime
    metadata and local assets remain usable without external providers; new
    discovery and deliberate metadata refresh remain online operations. Uses
    the existing SQLite library, downloaded clips, and local cover support,
    not a catalog mirror or expanded data collection.
    - **107a. Local-first metadata resolution** - built and verified 2026-10-12.
      Uses stored anime metadata before provider lookups, preserves it, and
      offers explicit online refresh. Archived in
      `history/features/107a-local-first-anime-metadata-resolution.md`.
    - **107b. Offline mode** - done. A persisted Settings toggle suppresses external
      provider requests from both server and browser, including backfills,
      remote images, and media. Local app and party LAN requests still work.
    - **107c. Offline notices** - done 2026-10-17. Every online-only surface (discovery, list
      imports, browse, artist catalog, Settings backfills, update checks,
      Party catalog) says it needs online mode instead of erroring.
    - **107d. Offline play** - done 2026-10-17. Study, Listen, and Party explain undownloaded
      clips; an opt-in "Playable offline only" choice, shown only offline;
      library-only typed-answer suggestions offline; verified end to end.
      Split from 107c on 2026-10-17.
    Backup/restore, internal-identity migration, catalog mirroring, and provider
    permissions are not part of this feature. Existing storage-policy
    compliance needs separate review; this plan does not claim permission.

108. **Host command bar** - added to `build-plan.md` 2026-10-16, done
    2026-10-16. Shift+P (outside a text field) on `/party/host` opens a searchable command palette over
    every host action, setting, and panel, with typo-tolerant matching, arrow
    keys or the mouse to pick, and Esc to close. A toggle (Pixelate, Blur, Mute,
    Buzzer mode, ...) flips and then scrolls to its control with a brief
    highlight; a one-shot action (Next song, Reveal, Skip to end) runs and
    closes; a panel ("add songs", "scoreboard", "lightning") switches tab if
    needed and scrolls there, focusing its first field. Results show their
    On/Off state and hotkey, and the last few picks are listed first when the
    bar opens empty, kept in that browser's `localStorage`. It sends only the
    commands the panel's own buttons and hotkeys already send: no server or
    party state change. It first shipped on Cmd/Ctrl+P, then moved to Shift+P
    the same day so the browser's Print shortcut is left alone. Decided at intake: toggle and jump together; scope is every
    hotkey action, the panels' on/off settings, and every panel as a jump
    target, with player names left for later.

109. **Japanese breakdown panel** - added to `build-plan.md` 2026-10-17, in
    three sub-features, all built. A second flip card for learning the kanji in
    a card's native titles, behind a persistent Settings toggle (default off).
    On Study and Listen, J flips the picture to it as D flips to Details
    (unchanged; opening one closes the other). It covers the song's and the
    anime's native titles; each kanji gets a primary English keyword,
    component parts, on/kun readings and stroke count, from KANJIDIC2 and
    KRADFILE bundled locally (works offline, no provider calls). These are free
    approximations, not Heisig's copyrighted RTK keywords. A Normal | All
    Hiragana | All Katakana switch re-renders the text via the existing
    kuroshiro/kuromoji stack, remembered in the browser. It follows Hide Info
    and stays hidden until a typed answer is revealed. Presentation only.
    Amended `project-plan.md` §3 (Japanese breakdown bullet) and §5 (data
    sources and CC BY-SA attribution). Specced after 107c.
    - **109a. Kanji data and server** - done 2026-10-17. `server/data/kanji.json`
      (6,355 kanji, 1.2 MB, from KANJIDIC2 + KRADFILE, bundled into the server
      build) generated by `scripts/build-kanji-data.ts`; `GET /api/kanji?text=`
      returns `{ kanji: KanjiEntry[], unknown }` (keyword, alternates, parts, on,
      kun, strokes, grade, jlpt, freq, and `rtk`, the Heisig frame number as a
      pointer into the user's own book). CC BY-SA notice in
      `server/data/KANJI-LICENCE.txt`.
    - **109b. Breakdown panel and J flip** - done 2026-10-17. On Study, J (the
      rebindable `flipJapanese` action) flips to `StudyJapaneseBreakdown`, a second
      `StudyDetailsCard` showing each native title's kanji with keyword, parts,
      readings, strokes and RTK frame, plus a Normal | All hiragana | All katakana
      switch (`GET /api/japanese-script`, kuroshiro, remembered in
      `localStorage` `gaqSrs:japaneseScript`). Blurred and inert while the answer
      is hidden. Enabled by the new `japaneseBreakdown` setting (migration `0039`,
      Settings > Playback), which moved here from 109c.
    - **109c. About attribution and Listen parity** - done 2026-10-17. `/listen`
      gets the same J flip and 漢 button (`flipJapanese` is now a Study and Listen
      action), and Settings > About has a Kanji data panel crediting KANJIDIC2
      and KRADFILE (EDRDG, CC BY-SA 4.0).

110. **Kanji parts viewer and stories** - added to `build-plan.md` 2026-10-17, in
    two sub-features, both built. In the Japanese breakdown panel (feature
    109) every kanji tile and part chip becomes clickable and opens an inline
    detail view with a back stack: keyword, alternates, readings, strokes, RTK
    frame, and its own clickable parts (drill 魔 into 鬼 and back). 247 of the
    253 distinct parts KRADFILE produces are kanji with their own entries; the
    six bare stroke shapes (ノ ハ ｜ ユ ヨ マ) say they have no entry. Each
    character also gets a personal story, saved locally. Decided at intake:
    inline expand with a back stack (not a modal), SQLite storage (not
    `localStorage`), viewer and stories split. Amended `project-plan.md` §4
    (Kanji stories bullet).
    - **110a. Clickable parts + detail view** - done 2026-10-17. Tiles and chips open the detail
      view, on Study and Listen. No storage, no server change.
    - **110b. Personal stories** - done 2026-10-17. `kanji_story` table (migration
      `0041`), `GET`/`PUT`/`DELETE /api/kanji/story` plus `GET /api/kanji/story/chars`,
      a Your story editor in the detail view (1-2000 characters, Remove to clear),
      and a dot on every tile and part chip that has a story.

111. **Kanji Study** - added to `build-plan.md` 2026-10-17, in three
    sub-features, all built. Kanji from the Japanese breakdown (109/110) can be
    added to a personal kanji deck and studied with the same Leitner boxes as
    cards, as a fun mode with random library clips playing in the background.
    Everything is hidden while Settings > Japanese breakdown is off. Kanji have
    their own schedule: no `Card`, `CardTrack`, `ReviewLog` or stats change.
    Amended `project-plan.md` §3 (Kanji Study bullet) and §4 (Kanji cards
    bullet). Decided at intake: kanji shown, keyword recalled, reveal then
    self-graded Pass/Fail (no typed answers); `computeNextBoxState` reused with
    the same intervals and box-1 streak setting; background clips are random
    library cards looping, audio on with the volume slider, subject to Clip
    source and offline settings; a kanji or part can be added only if it has a
    dictionary entry; no daily new-kanji limit at first; independent of 110b
    (a story is shown on reveal if one exists).
    - **111a. Kanji deck + scheduling** - done 2026-10-17. `kanji_card` table, add/remove/list/
      next/review routes. No UI.
    - **111b. Add from the breakdown** - done 2026-10-17. An "Add to Kanji Study"
      button (Added when in the deck, click removes) on breakdown tiles and the
      detail view, an in-deck border on part chips (a part is added by opening it,
      and a bare stroke shape gets no button), and a "Kanji" rail link to `/kanji`,
      all gated on Settings > Japanese breakdown (`useJapaneseBreakdownSetting`).
      `/kanji` has no page until 111c.
    - **111c. Kanji Study page** - done 2026-10-17. `/kanji` shows the next due
      kanji, Reveal (Space or Enter) then keyword, readings, strokes, RTK frame,
      parts, box and the user's story, and Missed or Got it (Left or Right Arrow)
      through `POST /api/kanji/cards/review`, with "N left" and a session tally.
      Beside it, random library clips (`POST /api/listen/queue`, shuffled,
      filtered by Clip source) play in `StudyMediaPlayer` and advance on end or
      Skip clip. Gated on Settings > Japanese breakdown. Hotkeys are fixed, not
      in the rebindable registry.

112. **Difficulty for outside-library endless songs** - added to
    `build-plan.md` 2026-10-19, done 2026-10-19. Party's endless queue (built
    ad hoc in commit `40b7c07`, before this entry existed) keeps a few songs
    ready ahead of the current one, with Easy / Medium / Hard / Random
    difficulty taken from the AniList popularity of library shows
    (`server/utils/partyEndless.ts`). Its "Songs outside my cards and
    decks" option (`outsideLibrary`) instead draws random songs from
    AnisongDB's whole catalog (`fetchRandomSongs`, `get_n_random_songs`), but
    ignores difficulty. This applies Easy / Medium / Hard / Random to those
    songs using AnisongDB's per-song `songDifficulty` (AMQ guess rate, so
    higher is easier) through the endpoint's difficulty range: Easy 50-100,
    Medium 30-50, Hard 0-30, Random any. The catalog skews hard (about 31% of
    songs are 30+, 8% are 50+). A song with no difficulty value is drawn only
    under Random. In-library endless keeps its popularity bands. Online only.
    No `project-plan.md` change: it extends party mode's existing endless
    queue, like features 93 and 102.

113. **Kanji plays its source song** - added to `build-plan.md` 2026-10-19, in
    two sub-features. A kanji added from the Japanese breakdown remembers the
    card it was added from, and `/kanji` plays that card's clip in the
    background (the exact song on screen when it was added, so an ending plays
    if that is what it was) in place of feature 111c's random clips. A kanji
    with no source, or whose card was deleted or cannot play, keeps random
    clips. Decided at intake: the exact card rather than any opening of the
    show; first source wins if a kanji is added from two cards; a part added by
    drilling in uses the card on screen; no backfill of kanji added earlier.
    Amended `project-plan.md` §3 (Kanji Study bullet) and §4 (Kanji cards
    bullet).
    - **113a. Remember the source** - nullable `kanji_card.sourceCardId`, set
      null on card delete; the add route accepts it and the breakdown's Add
      button sends the card being viewed. No visible change.
    - **113b. Play it** - `/kanji` starts the background with the current
      kanji's source card, honouring Clip source and offline settings.

115. **Listen Mix** - done 2026-10-29. A remembered Mix toggle in `/listen`'s Display
    menu, off by default. With Autoplay enabled, video-backed and audio-only
    songs crossfade over five seconds before the current full song or selected
    play length ends. Pause and skip controls remain predictable; if the next
    clip is not ready, the playlist advances normally. This extends feature
    101 without changing review state, the stack, or deployment.

116. **Mix fade length and curve** - added 2026-10-29, in two sub-features,
    both built. Both settings are browser-only (`localStorage`), shown under
    Listen's Mix toggle while Mix is on.
    - **116a. Fade length** - done 2026-10-29. 2, 5, 8 or 12 seconds (default 5). The overlap
      planner, the handoff window and the "Next in" countdown read it; the
      one-second floor and the half-of-either-song cap stay.
    - **116b. Fade curve** - done 2026-10-29. Smooth (equal power) or Linear. The fade's gain
      helper learns a curved shape, including holding and resuming it.

117. **Mix video dissolve** - added 2026-10-29, in two sub-features,
    both built. Listen only; the audio crossfade of 115/116 is unchanged.
    - **117a. Stacked frames** - done 2026-10-29. Both pictures share one frame during an
      overlap with a stable measured size, only the foreground has controls,
      and the outgoing picture keeps its revealed state. No fade yet.
    - **117b. Dissolve** - done 2026-10-29. The incoming picture's opacity follows the
      overlap's progress (the outgoing one stays fully visible beneath, so
      there is no dark dip), freezes on pause, and covers cover-art songs;
      plus the Dissolve toggle (default on) and reduced-motion handling.

118. **RTK stories on Kanji Study** - added to `build-plan.md` 2026-10-29, built, in
    two sub-features, built (118a, 118b). `/kanji` shows the user's own story, or
    else the top Koohii story for the kanji fetched from
    hochanh.github.io/rtk (one page per kanji, stories pre-sorted by votes), with
    its author. An editor on `/kanji` is pre-filled with the default; saving
    writes feature 110b's `kanji_story`, which then wins everywhere, and Remove
    restores the default. Fetched on demand and cached in `kanji_default_story`,
    never bundled, since the stories are community-written and not licensed for
    redistribution. Online only, via `assertOnline`; offline with no cache the
    default is absent. Amended `project-plan.md` §3 (Kanji Study bullet) and §4
    (Kanji default stories bullet).
    - **118a. Default story fetch** - client, cache table and route. No UI.
    - **118b. Story on /kanji** - display, in-place editor, Use this story, Remove.

119. **Explore kanji parts on /kanji** - added to `build-plan.md` 2026-10-29,
    in two sub-features, both built. The parts on `/kanji` after Reveal
    open the Japanese breakdown's `StudyKanjiDetail` view in place, with a back
    stack, so an unknown part can be drilled into its own parts (parts are
    pruned of nested shapes since the 2026-10-29 `kanji-prune-nested-parts` fix,
    so e.g. the spoon under 花 is reached through 化). A search box looks up any
    kanji or part by character or English keyword and opens the same view. All
    from the bundled KANJIDIC2/KRADFILE data: offline, no schema change. A kanji
    added from a part or search result has no source card and plays random
    clips. Amended `project-plan.md` §3 (Kanji Study bullet).
    - **119a. Clickable parts** - done, client only.
    - **119b. Search** - done. `GET /api/kanji/search` matches characters and
      keywords from the bundled dictionary; the search box opens the same detail view.

120. **Quick deck creation from card edit** - added to `build-plan.md`
    2026-11-02, done 2026-11-02. The Decks list in every card edit surface (the `/cards` and
    `/decks` inspector, Study's Edit card panel, and the Listen/Preview edit
    modal) gains a "New deck" field. Create (or Enter) makes a manual deck
    through the existing `POST /api/decks` and ticks the current card into it,
    so a deck can be made without leaving the edit. A blank or duplicate name
    shows the server's message inline. No schema or route change and no
    `project-plan.md` change: §3's Decks bullet already allows manual decks, so
    this only speeds up making one, like features 73 and 77.

121. **Studio filter** - added to `build-plan.md` 2026-11-02, done 2026-11-02. A Studio section
    in the shared filter form (feature 77a's `StudyFilterForm`): a search over the
    studios in the library, with chips for the ones picked; a show matches when
    any picked studio animated it. It works in Study's Filters popup, "From
    filters" when building a deck, and `/cards`' library search. It reads
    `Anime.studios` (main animation studios, already stored from AniList and
    filled by the existing details backfill), so there is no schema change,
    migration or new lookup. A show with no studio recorded is dropped while the
    filter is on, like the year and score filters. Not offered in Browse by
    filters' AniList catalog mode. No `project-plan.md` change: §3's Study
    session bullet already covers filtering by anime metadata, as with feature
    78.

122. **Listen song requests** - done 2026-11-02. Search the library
    and online song catalog from Listen, play a result now or queue it next,
    then resume the existing deck in its current order. Requests are session-
    only.
    Catalog requests do not create library cards, deck memberships, or
    review progress. Library playback remains available offline; online
    discovery follows the existing Offline mode and Clip source settings.

~~123. **Party mode reset**~~ - dropped 2026-11-22 before any code was
    written. Planned 2026-11-12 as a minimal single-column host and plain
    display with players, buzzer, scoring, effects and lightning cut; replaced
    by feature 127's three-column revamp, which keeps all of those. Not a build
    target; number retired, not reused.

124. **Audio-first cards** - added to `build-plan.md` and built 2026-11-17. A
    remembered per-card "Audio first" mark. On `/study` and `/listen` a marked
    card starts with its picture hidden (as Hide Video) while the audio plays,
    and shows it once the answer is revealed (typed result panel, Hide Info
    revealed by `I` or Auto Reveal, Listen's reveal) or when Show video / `V`
    is pressed, for that showing only. Set or cleared from Study's Edit card
    panel, the `/cards` inspector and bulk selection bar, and Listen's edit
    modal, with a small badge. Stored as `Card.audioFirst`; no schedule, review
    history, or session Hide Video change, and Preview is unaffected. Decided
    at intake: on manual Pass/Fail the picture returns when the info is
    revealed, since grading moves straight to the next card; named "Audio
    first" because "Listen" already names a page.

125. **Audio-first styles** - added to `build-plan.md` and built 2026-11-17.
    `Card.audioFirstStyle` (`blind` default, `blur`, `pixelate`, `peephole`,
    `random`) chooses how `/study` hides an audio-first card's picture; Random
    picks Blur, Pixelate or Peephole anew on every showing. Fixed strengths, no
    sliders. Reveal rules, `V`, and session Hide Video (which still forces the
    blind veil) are unchanged from 124, and the ambient glow stays off while the
    picture is obscured. Picked wherever the mark is set, and named on the
    badge. `/listen` keeps 124's blind veil whatever the style; Preview and
    Party are unaffected.

126. **Random audio-first hotkey** - added to `build-plan.md` and built
    2026-11-20. A Study-only `audioFirstRandom` hotkey action (default `R`) sends
    `POST /api/cards/audio-first` `{ ids: [id], audioFirst: true, style:
    "random" }`, or `{ audioFirst: false }` when the card is already Random,
    and shows a brief note (`StudyFlashNote`) on the player pane, visible on
    either side of the card. A late-added action's default yields to a saved
    binding of the same key (`LATE_ACTIONS` in `app/utils/hotkeys.ts`). Also
    fixes the 124 template bug that showed Study's edit form outside edit mode.

127. **Party host three-column revamp** - added to `build-plan.md`
    2026-11-22, in two sub-features, both built. Rearranges `/party/host`
    after `blueprint/reference/party-host-revamp/` (`layout-main.png`,
    `layout-more-options.png`), restyled with the app's own tokens. Left: up
    next, the queue, a grid of pinned controls, and the transport (previous,
    play/pause, next, skip to end, progress). Middle: the scoreboard as the
    main surface, with -1/+1/+2/+3 per player and add player. Right: the
    current song's answer and stored anime details (cover, slot, song,
    artists, titles, season and year, format, AniList score, genres, tags,
    studios), host only. A "More options" pop-up lists every host action by
    section (Queue, Toggles, Reveal, Playback and session, Scoreboard), and
    the user picks which are pinned to the left grid (kept in the browser).
    Only existing party commands and stored data: no server change, no new
    data, no MAL score, member counts or play counts. The display is
    unchanged. Decided at intake: the reference's "Submitted answers" and
    "Question" have no backend here and are left out. Amended
    `project-plan.md` only by reverting feature 123's edits.
    - **127a. Three-column layout** - done 2026-11-22. Left: a folding Add
      songs, the queue (its existing Up next box is the column's Up next), and
      `PartyNowPlaying`, now the transport only, pinned at the bottom. Middle:
      `PartyRoundJudge` (buzz Correct/Wrong, buzz log, award chips) above the
      scoreboard, whose rows read -1/+1/+2/+3, score, name. Right:
      `PartySongInfo` (chips, cover, slot, song, artist, titles, and
      `songInfoRows(facts)` from `app/utils/partySongInfo.ts`) above the
      unchanged settings tabs. No genres: they are not in `PartyHostState`.
      Grid `minmax(270px, 400px) minmax(460px, 1fr) minmax(290px, 440px)`;
      below 1100px the panels stack transport, song info, scoreboard, queue,
      settings. Client only.
    - **127b. More options and pins** - done 2026-11-22. The catalogue is
      feature 108's `PARTY_PALETTE_COMMANDS`; `app/utils/partyHostPins.ts`
      maps each command to a section (Queue, Toggles, Reveal, Playback and
      session, Scoreboard) and holds the pin rules (`parsePins`, `togglePin`,
      12 at most, defaults Reveal, Blur, Pixelate, Hide picture, Mute, Start
      15s timer (removed by 154), Show scoreboard, Buzzer mode). Pins live in `localStorage`
      `gaqSrs:partyHostPins` through `usePartyHostPins()`.
      `PartyMoreOptions.vue` lists every command by section with On/Off
      (`commandStatus` in `partyPalette.ts`, shared with the command bar) and
      an Edit pins mode; `PartyPinnedControls.vue` is the left column's grid,
      ending in "More...". The tab strip left the right column: the four
      tabs now open in a Settings dialog (`PartyHostDialog.vue`, also the
      pop-up's shell) from More options panels, Shift+P jumps, and 1-4; with
      no game the right column shows New game inline. The transport's three
      options share one line (Random start, Auto-next, Buzzer mode).

128. **Party endless online tiers** - added to `build-plan.md` 2026-11-22, in
    two sub-features. Extends feature 112's outside-library endless queue.
    Grid (rows AniList global popularity rank, columns AnisongDB
    `songDifficulty`, an unrated song counting as 30-50):

    | Rank | 50+ | 30-50 | Under 30 |
    |---|---|---|---|
    | Top 500 | Very easy | Easy | Medium |
    | 500-1000 | Easy | Medium | Hard |
    | Rest | Medium | Hard | Hard |

    Random ignores the grid. Catalog songs arrive in chunks of 5; in-library
    endless keeps its 10-song batches and popularity bands, and Very easy is
    offered only outside the library. Online only.
    - **128a. Filters for catalog songs** - done 2026-11-22. The endless filters are translated
      into AnisongDB's `SongFilterOptions` (`song_types`, `anime_types`,
      `season` range, `genres`, `tags`) on `get_n_random_songs`; a season
      subset is applied after fetching from the song's `animeVintage`. AniList
      score, studio, anime list and tag rank are not sent, and the panel says
      so.
    - **128b. Popularity x guess-rate grid** - done 2026-11-22. A top-1000 ranking (AniList id,
      MAL id, rank) cached daily, the Very easy tier, and per-cell picking:
      top-1000 cells pick random shows and fetch their songs through
      `mal_ids_request` with the cell's difficulty range and 128a's filters;
      "rest" cells use `get_n_random_songs` and drop top-1000 shows.

129. **Listen lyrics (pseudo karaoke)** - added to `build-plan.md` 2026-11-29,
    in three sub-features. A remembered Lyrics toggle on `/listen` shows the
    playing song's lyrics in time with the clip: the current line highlighted
    with the lines around it, each in Japanese and romaji (each switchable),
    the romaji generated locally by kuroshiro (`server/utils/furigana.ts`'s
    instance). Lyrics come from LRCLIB (`lrclib.net`, free, no key), fetched
    when a song first plays and cached in SQLite, so a song played before
    works offline; fetching is online only. Anime clips are usually TV size
    (about 90s) while most LRCLIB entries are timed to the full song, so the
    version closest to the clip's length is preferred, a wrong match can be
    swapped for another version, and the timing shifted, both saved per song.
    Entries without timestamps show as plain text. Library songs only:
    feature 122's catalog requests have no `Song` row and show none. Follows
    Hide Info. Decided at intake: Listen only (Study would give answers
    away), no furigana over lyrics at first, cached like feature 118's
    default stories rather than bundled.
    - **129a. Lyrics fetch and cache** - done 2026-11-29. `server/lib/lrclib.ts`
      searches by romaji and native title, merged by id; `pickLyricsVersion`
      (`server/utils/lyrics.ts`) prefers synced, then Japanese script, then the
      length closest to the clip; `getSongLyrics` (`songLyrics.ts`) caches the
      pick in `song_lyrics` (migration `0047`), and `GET
      /api/lyrics?songId=&duration=` returns `LyricsReply { songId, status
      (synced|plain|none|offline|unavailable), lrclibId, durationSec, offsetMs,
      lines: { timeMs, japanese, romaji }[] }`. Romaji from `toRomaji` in
      `furigana.ts`; offline and outages are statuses, never cached. The clip
      length only matters on a song's first fetch. No UI.
    - **129b. Karaoke panel on Listen** - done 2026-11-29. A Lyrics toggle in
      Listen's Display menu (`gaqSrs:listenLyrics`) with Japanese and Romaji
      switches (`gaqSrs:listenLyricsLang`, the last one on locks) shows
      `ListenLyricsBand.vue` between the picture and the Now playing bar:
      previous, current (Japanese and romaji), and next line. `useListenLyrics`
      fetches once the clip knows its length (10s fallback without one), keeps
      found and not-found replies per visit, and runs a rAF loop only while
      the band shows, reading `ListenMediaPlayer.mediaTime(cardId)` (the plain
      player or the non-tail Mix slot) over `StudyMediaPlayer.getMediaTime()`.
      Pure rules in `app/utils/listenLyrics.ts`. Hide Info blurs and inerts the
      lines; Details and the Japanese breakdown hide the band; untimed lyrics
      show a "Not timed" scroll box; failures offer Retry. Below 820px Listen
      already scrolls and the band scrolls with it.
    - **129c. Fix a bad match** - done 2026-11-29. A Fix button on the band
      (hidden under Hide Info) opens `ListenLyricsFixModal.vue`: a live
      version list (`GET /api/lyrics/versions`, ranked by `rankLyricsVersions`,
      title mismatches last and flagged), `PUT /api/lyrics` `{ songId,
      lrclibId | null }` to choose one (fetched via LRCLIB `/api/get/<id>`,
      offset reset to 0; null stores none, online only), and Earlier / Later /
      Reset in 0.5s steps via `PUT /api/lyrics/offset` (+-30s, works
      offline), applied at once and saved debounced.

130. **Karaoke overlay on Listen** - added to `build-plan.md` 2026-11-29,
    done 2026-11-29. An "On video" toggle under Listen's Lyrics
    (`gaqSrs:listenLyricsPlace`) puts timed lyrics on the picture:
    `ListenKaraokeOverlay.vue` covers the frame via `--frame-*`, a yellow
    (`--star`) fill sweeps each line (`lyricSweepFraction`, next stamp capped
    at 8s, last line 5s) written as `--sweep` from its own rAF loop, and long
    lines scale to one row. `lyricsBandMode` decides when the band still shows
    (plain in full; none/catalog/offline/errors slim). Client only.

131. **kara.moe karaoke lyrics** - added to `build-plan.md` 2026-11-29, in
    three sub-features; see the Features paragraph above.
    - **131a. Fetch, parse and cache** - done 2026-11-29. Server only:
      `server/lib/karamoe.ts` (search, `.ass` download), `parseKaraokeAss` /
      `karaokeLyricsLines` (`server/utils/karaokeAss.ts`, gap lines after >2s
      breaks), `pickKaraoke` (`karaokeMatch.ts`: AniList id, OP/ED/IN type,
      folded title, closest length). `getSongLyrics` asks kara.moe once per
      song (`karamoe_checked_at`, migration `0048`), stores a match as
      `source: "karamoe"` with the raw `.ass`, and falls back to LRCLIB;
      choosing an LRCLIB version in Fix keeps the song there. Replies gain
      `source`, `karamoeKid` and per-line `syllables`.
    - **131b. Syllable sweep** - done 2026-11-29. The overlay and band sweep
      kara.moe lines per syllable against measured syllable spans
      (`syllableSweepFraction`, `characterEdges` as the pre-measure fallback,
      `karaokeSweepFraction` in `app/utils/listenLyrics.ts`); the frame loop
      moved into `useLyricSweep`. LRCLIB keeps the overlay's line sweep and no
      fill in the band.
    - **131c. Fix lists both sources** - done 2026-11-30. The Fix window lists
      kara.moe karaokes filed under the song's anime (`rankKaraokeVersions`,
      mismatches last and flagged) above LRCLIB's versions, each source failing
      on its own (`lrclibStatus`/`karamoeStatus`). `PUT /api/lyrics` also takes
      `{ songId, karamoeKid }`, looked up in the song's own kara.moe search
      (`chooseKaraokeVersion`, offset reset to 0). The timing shift already
      applied to either source.

132. **Mobile layout** - done 2026-12-15, built ad hoc and logged afterwards.
    The main app (not party mode) on a phone, presentation only.
    - **Breakpoints:** `max-width: 820px` for the phone layout (extending
      feature 50h), `max-width: 640px` for bottom sheets, `(min-width: 821px)
      and (max-height: 560px)` for a phone on its side, and `hover: none` /
      `pointer: coarse` for touch (keyboard hints hidden, 16px inputs).
    - **Shell:** `viewport-fit=cover`; tokens `--tabbar-height`,
      `--tabbar-surface`, `--safe-bottom`, `--tabbar-space`. `NavBar` becomes a
      bottom tab bar (Home, Study, Listen, Cards, Decks, More for Kanji, Stats
      and Settings), and `.app-content` scrolls with its page.
    - **Player:** `playsinline` stops iPhone's automatic fullscreen; pointer
      scrubbing, tap to wake the controls, and the volume slider hidden where
      `volume` is read-only. Also fixed a feature 125 bug where a Pixelate
      audio-first card played its audio twice.
    - **Pages:** Cards and Decks open the inspector as a full-screen sheet
      with Back; Settings' sections become a pinned sideways strip; Study and
      Listen scroll on a short window so the picture fills it.
    - **Pop-ups:** bottom sheets on a phone; Browse by filters and Add cards
      from filters pin Add in a `.sheet-footer` (`display: contents` above
      820px).
    - **Desktop:** the Cards header's side columns keep their content width,
      so the search box no longer covers the title below about 1320px.

133. **Party endless filter pools** - added to `build-plan.md` 2026-12-25, in
    two sub-features. AnisongDB cannot filter by AniList score or tag relevance
    and has no theme mix, so 128 dropped those filters with a note.
    - **133a. Show pool and theme mix** - done 2026-12-25. AniList picks shows by every show
      filter, AnisongDB returns their songs, songs are drawn from that pool, and
      the theme mix is rolled per song in and outside the library.
    - **133b. Studio and anime list** - done 2026-12-25. Both become a set of show
      ids (`partyShowIds.ts`) that narrows the AniList page query, using the user's
      whole Completed list. When AniList is unreachable the old picker runs and the
      host panel names the filters it skipped.

134. **Party library browser** - added to `build-plan.md` 2026-12-25, in two
    sub-features. Decided at intake: a large pop-up on `/party/host`, with both
    add buttons and checkboxes. Library only; no card, deck or schedule change.
    - **134a. Browse and add** - done 2026-12-25. `PartyLibraryBrowser.vue` over
      `POST /api/party/host/library` (`partyLibrary.ts`, 50 rows a page): artists,
      anime, decks and songs with search, opening one to see its songs, and Cue next
      and Add per row. `usePartyQueueAdd` holds the add logic the Add songs search
      shares.
    - **134b. Tick several and filter** - done 2026-12-25. Checkboxes whose ticks
      survive searching and switching tabs, added in one go through `POST
      /api/party/host/library/pick`, and a Filters window (kept until reload) that
      narrows lists, song counts and what Add all queues.

136. **Party endless difficulty mix** - done 2026-12-25.
    `PartyEndless.difficulties` holds a weight per ticked tier (null is Random)
    in place of the single `difficulty`. Each song rolls its tier, then its theme
    type; an empty tier's share goes to the others and `dryTiers` names it on the
    host panel. In-library mixes use separate bands. One tier or Random picks as
    before, and a difficulty change keeps the songs already queued.

137. **New cards per deck** - done 2026-12-26. Replaces the library-wide daily
    new-card limit. `Deck.newCardsPerDay` (default 0) is how many never-studied
    cards a created deck adds to Study each day; a card in no such deck stays
    out until asked for, while started cards always come back. Study all adds
    up every anime-title deck's number, and a deck graded on anything else only
    adds to its own sessions. "Study new cards" goes past the number, across the
    library only within decks that have one. "New" also needs box 1 and streak 0,
    so clearing the stats history does not hide cards in progress
    (`server/utils/newCards.ts`). Set on the deck page, Settings > Study pacing,
    and Study's "new N/M" chip.

138. **Party multiple choice questions** - done 2026-12-26. A dropdown (pinned
    controls, More options, Settings > Round, and the command bar) asks the
    phones and the display one question about the current song: anime title, song
    name, artist, studio, year or AniList score. Year and score have no options:
    the display shows only the question, and phones enter the number with a
    slider, -/+ or typing, changeable after locking in until the reveal; right on, closest, and optionally near enough each score their own points (`numberResult`,
    `PartyNumberAnswer.vue`). Phones listed who got points on the song until 149 moved that to the song log. Wrong names come from the local Claude Code
    (`choiceWriter.ts`, Sonnet at low effort, one request a song, the next song's
    written ahead), topped up or replaced by library names when it is offline or
    fails. Right picks score on the reveal; the right index stays on the server
    until then. Shift+G locks all buzzers for this song. Press it again to reset them (buzzer rules: 154).
    B, X, O and L switch this song to blur, pixelate, bubbles or the music player, with Shift for the next song. One effect
    hides the picture at a time, so each replaces the last (`setStrength`, `setPicture`, `oneEffect`); Mute is apart. These keys
    and their buttons change one song only, even with Keep for every song; the Effects panel changes the kept ones. Shift+M mutes
    the next song (`partyNextEffects.ts`), and Shift with any other letter no longer acts on the current song. V clears this song's effects.

139. **Party AMQ mode and point values** - done 2026-12-26. AMQ mode
    (`typingEnabled`, never on together with the buzzer) gives phones boxes for the
    anime, song and artist, plus Opening / Ending / Insert with a number (an insert has none),
    offering only the kinds the game's filters or queue can play (`slotTypes`). They save as they are typed (`POST
    /api/party/player/answer`, with the song's number so a late one is refused) and
    are graded at the reveal by `typedIsRight` (`server/utils/partyTyping.ts`): any
    of the show's titles, case, spacing, punctuation and Latin accents ignored, and
    one of several credited artists is enough. Opening, ending and insert guesses earn points only with a correct anime guess. Submit marks a
    player ready on the host scoreboard (`typedReady`) until they edit again; an
    unsubmitted answer still counts at the reveal. Suggestions (`GET
    /api/party/player/suggest`) come from the library plus the queue, no provider
    calls. A multiple choice question replaces typing on its song. The scoreboard
    marks each player for Anime, OP/ED number, Song, Artist and Multiple choice
    (`score` op `mark`); a mark remembers the points it gave (`marks`, by queue
    token), so taking it back returns exactly those. Giving a mark to whoever is answering a buzz makes them right (144).
    The +/- buttons moved under the player's name. The display's scoreboard tags each player
    with what they were marked for (`MARK_ICONS`), and Settings > Screen can keep it (and the
    rules) hidden until the reveal (`party_settings.scoresOnReveal`, migration `0055`). `PartyPoints` (0-100 each, 0 leaves an
    answer category out) is set in Settings > Round and saved in
    `party_settings.points` (migration `0054`): answers, multiple choice by
    question, year and AniList score (`numbers`: right on 2, closest 1, near
    enough 0 within a set distance; a guess gets the best one it fits), and
    `other` (the +/- step and video cooldown).
    2026-12-31: in these boxes the top suggestion is highlighted, so Enter fills it in, saves it and goes to the next text box
    (the OP/ED picker is skipped, as before); Esc keeps the typed text.

140. **Party vote to skip** - done 2026-12-26. A host toggle (Now playing, More
    options, Shift+P; kept across End game, not saved). Once a song is revealed,
    phones get a Vote to skip button that can be taken back (`POST
    /api/party/player/skip`). More than half of the connected phones moves on like
    the host's Next (`settleSkipVote`, applied in the store's `commit`, so a phone
    leaving can settle it too). ">>" marks voters on the display, host and phone
    scoreboards.

141. **Party session log, thanks screen and wide player page** - done 2026-12-26.
    `PartyGameState.session` (`server/utils/partySessionLog.ts`, in memory) keeps
    every song played since the server started: net points, marks, typed answers,
    question picks and buzzes per player. `recordSession` runs after each command.
    It survives End game; Reset scores starts a new `game` number in it. Never
    streamed: the host view carries only `sessionSongs`, and "Export session"
    (queue header, More options, Shift+P) downloads `GET
    /api/party/host/session-export`, a CSV with a line per player per song, which
    replaced "Export played CSV". Since 2027-01-01 it opens a window (`PartyExportDialog.vue`) that offers the same data as a
    web page too (`?format=html`, `partySessionPage.ts`): scores, highlights and every song of each game, in one file without
    scripts that opens or saves. The results screen is now "Thanks for playing!":
    a podium for the top three with points, the rest right below it, and five fun stats
    (`partyFunStats.ts`: longest streak, voice detective, most played artist, most
    played anime, longest drought) from the current game's revealed songs, honouring
    `revealFields`; one with nothing to say is left out.
    Its layout pieces are `thanks`, `podium`, `standings` and `funStats`. A song
    in the phone's log opens `GET /api/party/player/song?number=` (played songs
    only) with the host's facts and openings and endings list. `/party/play` has
    two columns from 860px and three from 1240px.
    Same day: scoreboard, phone and results icons are Solar's two-tone set
    (`app/utils/partyIcons.ts`, CC BY 4.0, credited in Settings > About), and a score
    pop names what its points were for ("+3 Mika", Anime, OP/ED). Changes within 2
    seconds share one pop, a later one shows only its own marks, and plain +/- points
    carry no tag (`scorePops`).

142. **Party YouTube videos** - done 2026-12-26. "YouTube" beside Browse library on the
    host panel saves a video from a pasted link and lists the saved ones with Play now,
    Add to queue and Delete. `yt-dlp` (`server/lib/youtube.ts`) downloads up to 1080p
    H.264 into `party-videos/` beside the database, as `<id>.mp4` plus an `<id>.json`
    with its title, channel and length (`partyVideos.ts`, no migration); live streams and
    videos over 6 hours are refused. Downloads run in the background and the panel polls.
    A video is one queue item (`PartyQueueItem.video`) holding many questions: `round`
    counts them. It never reveals (the video shows its own answers), so R and Reveal
    become "Next question" (`newRound`), which clears that question's marks, buzzes and
    lockouts but keeps the points. The store also sends it 5 seconds after the last points
    (`scheduleVideoMarks`), so a click lights up, fades, and can be given again. A buzz has no
    Correct or Wrong on a video: points for whoever is answering play it on, and so does Play,
    at no cost. No typing, multiple choice, lightning, title
    scan, random start or kept effects on a video; -10/-5/+5/+10s buttons replace Skip to
    end. The session log has a line per scored question ("Question 3").

143. **Party set lists** - done 2026-12-26. "Set lists" beside YouTube on the host panel
    (also More options and Shift+P) opens a window of fixed, ordered playlists: create,
    rename, delete, and edit one by searching the library and AnisongDB and dragging songs
    into order. Play replaces the queue in list order and turns endless off; Play next and
    Add to end queue it. Songs need no card, and no study data changes. Tables
    `party_set_list` and `party_set_song` (migration `0056`; each song keeps its own copy of
    its titles and clip, so it survives its card being deleted), `partySetLists.ts`,
    `queueSetList` in `partyStore.ts`, routes under `/api/party/host/set-lists/`.
    Same day: clicking a score on the host scoreboard edits it (`score` op `set`; "8+4" adds
    up), players who buzz move to the top of it highlighted, and each has a repeatable +N
    button (the Points step). An edited score is a correction, so it counts for no song, pop, or fun stat.

144. **Set list from a YouTube video** - done 2026-12-26. "Make a set list" on a saved
    video, or beside Save video for a pasted link (it downloads first), reads the answers the
    video shows and saves the songs as a set list in its order. `readVideoAnswers`
    (`server/lib/videoAnswerReader.ts`) takes a still every 2 seconds in 2-minute pieces, two
    at once, and the host's Claude Code (Sonnet, low effort) copies out title, OP/ED number,
    song and artist; the reading is kept as `party-videos/<id>.answers`, so a second list costs
    nothing. `pickMatch` (`server/utils/partyVideoAnswers.ts`, pure) needs the song title plus
    the show or artist, or the exact show and number, library first and AnisongDB after; the
    rest are never guessed but kept in `party_set_list.missing` (migration `0057`) and listed
    under "Not found yet", where Look up fills the search and the song added goes where the
    video had it. One video at a time, up to 2 hours, online only (`partyVideoReads.ts`, polled
    by the panel, with Stop).
    Same day: the Correct and Wrong buttons are gone from normal songs too (`buzzJudge`,
    `PartyRoundJudge.vue` and the "correct buzz" points value removed). Points for whoever is
    answering reveal the song and play on; Play means wrong: they are locked out for the song,
    and the next in line answers. Only Hyper Risk deducts points.
    A video goes through its line the same way, at no cost, and once the line is empty it plays
    on and everyone can buzz again (`video-buzz-line` fix).

145. **Party online join link** - done 2026-12-26. The host panel's header and "Players
    join at" show the online link's state with Start, Cancel and Stop (also More options and
    Shift+P). `createPartyTunnel` (`server/utils/partyTunnel.ts`) runs `cloudflared` as a
    Cloudflare quick tunnel to the player port only, gives the link out once Cloudflare is
    connected, and reports a missing `cloudflared`, a failed start or a link that dropped.
    `POST`/`DELETE /api/party/host/tunnel`; start is refused in Offline mode. With a
    `party-domain.json` beside the database the link is always the host's own domain, through a named tunnel (`partyDomain.ts`). Stop asks first,
    since every start gives a new link, and closes at once. A link started here ends with the
    party server; one already running is found, shown, and can be stopped too, but is not
    closed on the way out. Never started on its own.
    2027-01-01: with a domain set up, the control offers "Use my domain" and "Temporary link" (a new trycloudflare.com address, also in More
    options and Shift+P); `POST .../tunnel` takes `{ temporary: true }`.

146. **Party song popularity** - done 2026-12-26. Endless playlists have a Song popularity
    choice (`PartyEndless.popularity`, saved with a setup): Any, Liked (in 20+ AnimeThemes
    playlists, about 5,900 themes) or Favorites (100+, about 1,400), since AnisongDB has no
    likes. `fetchPlaylistThemes` (`server/lib/animethemesPlaylists.ts`) reads them a page at a
    time, up to a minute the first time, and keeps them two weeks in `api_cache`. Songs match
    by show and title, never slot (`songPopularity.ts`); library cards also by AnimeThemes id.
    Online songs go through 133's show pool, narrowed to shows with a popular song. Songs wait
    for the first lookup, and a failed one plays any song, both said on the panel
    (`popularityNote`). Few insert songs have a count.

147. **Party host video copy** - done 2026-12-27. On a YouTube video the song panel shows
    `PartyVideoCopy.vue`, a private copy for checking a buzz against an answer the video only
    shows later. It follows the display until one of its controls (play, bar, -10/-5/+5/+10s,
    2x) is used, then runs on its own, says how far ahead or behind it is, and Sync puts it back
    in step. Muted until Sound is pressed; nothing it does reaches the display. Songs keep the
    uncensored view. Client only (`app/utils/partyVideoCopy.ts`).

148. **Party title scans by difficulty** - done 2026-12-27. Settings > Title cards has Easy
    (AniList's 500 most popular shows), Medium (the next 500) and Hard (the rest, and any
    unknown show) checkboxes, Medium and Hard by default, saved in
    `party_settings.censor_levels` (migration `0058`). Automatic scans only take shows at a
    ticked difficulty, by the show alone and never the song's guess rate (`scanLevels.ts`,
    `partyScanLevel.ts`); a saved scan or one the host asks for ignores it. Same day: the
    YouTube jump buttons became -10/-5/+5/+10s in both places.

149. **Party player page: big buzzer and points** - done 2026-12-27. `/party/play` no longer
    shows the scoreboard, the round's points or who voted to skip. Under the player's own name a
    line that is always there says what they got on this song and what for
    (`PartyPlayerState.earned`), until the next one. One large square buzzer is the same element
    for every state (ready, in line, answering, locked out), and the reveal takes its place at the
    same size, so it never moves. Panels are lifted greys tinted by job, like the host panel. Each
    song in the log lists who got what ("+2 Anime, Mika") without opening it (`songScorers` in
    `partySessionLog.ts`): this game's points only, wrong buzzes included, a video's questions
    added up, and none for a score the host typed in, which belongs to no song. On a phone the log
    comes before the show's openings and endings.

150. **Party remove everyone** - done 2026-12-27. "Remove everyone" beside Reset scores on the
    host scoreboard asks first, then resets the scores and takes every player off (`kickAll`,
    `POST /api/party/host/kick-all`), so phones have to join again and what follows counts as a
    new game. Kick is called Remove for everyone, phone or typed in; Ban is unchanged.
    Same day: score pops on the display are see-through in the Christmas and Moe themes too.

151. **Party failed song fixes** - done 2026-12-27. A song that failed to load says so in the
    host queue's Now playing and Up next boxes, with Retry download and Switch source right there
    (`PartyClipFix.vue`); the same buttons are in every song's menu, songs already played included.
    Retrying a failed song drops its cached copy first, so a broken file is not played again. A
    local file looks at both providers.
    Same day: each scoreboard row has a -N button beside its repeatable +N.

152. **Party wider scoreboard, buzzer reset and phone view** - done 2026-12-27. The display's
    scoreboard starts about half again as wide, and while arranging the screen (L) side bars change
    its width without changing its text size (`PartyPlacement.width`, `resizeWidth`), kept in that
    browser. "Reset buzzers" on the host scoreboard (also More options and Shift+P) clears every buzz
    on the current song so everyone can buzz again; scores stay, and a song stopped for an answer
    plays on (`buzzReset`). "Phone view" in the host header opens a panel with a player's phone, live
    and look-only, for any player or a sample one: `/party/phone` on the host port, framed at phone
    size, fed by `GET /api/party/host/phone?player=` (`toPhonePreview`), sharing
    `PartyPlayerScreen.vue` with `/party/play`.
    Same day: points for whoever is answering a buzz no longer reveal the song. It plays on with the
    answer hidden until the host reveals it, others may buzz meanwhile, and the first one right stays
    the winner.

153. **Party video answer key** - built 2026-12-27. On a YouTube video the song panel shows
    `PartyVideoAnswerKey.vue`, for the host only: the answer to the question now playing with a
    countdown to when the video shows it, over a list of every answer and its time. It follows the
    display; a click on a row shows that moment in the host's own copy (147). Claude reads each
    answer's first and last frame along with its text (144's reader, 2-second steps), so times are
    good to about 2 seconds. A new video is read once it is saved, one video at a time; "Make an
    answer key" reads one saved earlier. Kept in `<id>.answers`; a reading without times still
    makes set lists. `GET`/`POST /api/party/host/videos/answers`.
    2027-01-02: "To display" on a row moves the display to the start of that question, and "Move display here" on the host's copy moves it to the exact
    spot the copy is at, after which the copy follows the display again. Both are the ordinary `seek` command.
    The host's copy can also stay a set number of seconds ahead of the display (0-120, kept in that
    browser, `usePartyCopyAhead`), following its play, pause and jumps, for a quiz without a key.
    Same day: on a video, everyone who just answered waits before buzzing again (`points.other.cooldown`,
    4 seconds, 0 for none, Settings > Round) from when it plays on; phones count it down
    (`buzzCooldowns`, `cooldownOver`). Reset buzzers ends it.
    Same day: clicking a name on the host scoreboard also offers "Reset buzzer" for that player alone
    (`buzzReset` with an `id`): their buzz, wrong answer or wait is taken back at no cost, and the next
    in line answers or it plays on.

154. **Party fixes and live options** - done 2026-12-27.
    - **Skip:** a passed vote seeks to the song's last 3 seconds under "Skipping to next...", as
      the host's skip does, then moves on (`skipping`, 9-second fallback if the display never
      reports the end).
    - **Reveal:** an opening or ending of a later season also shows its number across the series,
      "OP1 · 15th overall", and "3 versions" when it has several (`partyThemeNote.ts`, from the series
      history, so only once that list has loaded: see 156); never sent before the reveal.
    - **AMQ mode:** the parent series is enough ("Mob Psycho 100" for its third season), a wrong
      season by name is not; several artists go in one box with commas, and a wrong one loses the
      point; the overall number counts too. Every multiple choice pick can change until the reveal.
    - **Options** (`PartyOptions`, `party_settings.options`, migration `0059`): buzzer lock (Settings > Round). Whoever
      buzzes, right or wrong, is done until the next song (the default), or waits a set 1 to 120 seconds (`buzzLock`). On the
      scoreboard the host can also lock one player's buzzer for this song (`manualLocks`) or until the host unlocks it (`heldLocks`),
      which outlasts songs, Reset buzzers, Shift+G and End game, but not a restart. Also: an automatic
      effect per difficulty by AniList popularity (`partyAutoEffects.ts`, Settings > Screen, off by
      default), which anything the host sets for a song beats; bubble speed, size, count and
      pulse, changed live in Effects, and still while the song is stopped (a buzz or a pause); song and artist colors on the display and host panel (off by
      default).
    - **Text shadow** (2027-01-02): Settings > Themes sets how strong the shadow behind the display's panel text is, colored rules
      included (`PartyOptions.textShadow`, 0 to 100, off by default; `--panel-shadow`). Study's answer card keeps its own.
    - **Queue:** Clear queue removes every song still to come (`queueClear`), and endless builds new
      ones; changing endless settings mid-game replaces the endless songs still to come. "Downloaded
      clips only" sits in Endless filters.
    - **Also:** pixelate's top level is 96 (64 at first, then 77); a quiet live connection reconnects after 15
      seconds and covers are keyed by song, against stuck song info; Rules moved into Settings >
      Screen, with a text size for the display (`rulesSize`, 40 to 150%); the header's Display and Player page links, the phone's "Song x of y" and the
      15-second timer action are gone (Settings keeps its timer).
    Next day: phones can vote to skip before the reveal ("Skip after the reveal"). Nothing happens
    until the answer is out; if more than half want it then, the song plays its last 5 seconds with
    the answer up and moves on (`settleSkipVote`; a paused song or a lightning round holds the answer
    for 5 seconds instead). Not on YouTube videos, which never reveal.
    The phones' Vote to skip is a large yellow button at the very top of `/party/play`, kept in view
    while scrolling. Under it a bar shows how far into the song the screen is, with the time left
    (`partyClock.ts`, `PartySongProgress.vue`); in a lightning round it counts to the reveal, then to
    the next song. It travels as its own small stream event, once a second.

155. **Party lab** - done 2026-12-27. `bun run party:lab` (`launcher/partyLab.ts`, `lab.html`) is a
    developer tool: one page at `127.0.0.1:4200` framing the display, a signed-in host panel and up
    to 20 phones, on a temporary copy of the database that is deleted when it stops. Browsers share
    cookies between ports, so each phone gets its own port and the launcher holds its cookies
    (`cookieJar.ts`), with an address of its own so a ban removes one phone. Any player can play
    itself (`labBot.ts`: buzzes, typed answers, multiple choice, skip votes, by accuracy and think
    time), and buttons make everyone buzz at once, answer right or wrong, or vote to skip. The host
    still judges. No app route changed; `serveDoor.ts` is shared with `party.ts`. Not packaged.
    2027-01-02: the display, host panel and phones can be dragged by their title bars to any side of each other and resized by the gaps
    between them (`labLayout.ts`), kept in that browser with the phone size; Reset layout puts them back. They are only repositioned, since
    moving a frame in the page would reload it.

156. **Party show list on screen** - done 2026-12-28. The host song panel uses the title languages selected
    under Settings > Layout (English and Romaji by default). Song lists start folded on each
    song and load when the host opens a group or requests the list on screen. In AMQ mode they
    load by themselves for this song and the next few, since grading needs them (a parent show's title,
    the number across the series). "Show song list" in Quick controls puts the list on
    the display and scrolls it as the host scrolls theirs. It appears only once the answer is
    revealed, and not at all while the reveal leaves out the anime, song or OP/ED number. The host
    sends the row being read (`showListScroll`, `app/utils/partyShowList.ts`), since the two lists
    differ in size; every song starts at the top. The toggle (`showList`) is a quick check: the
    host can only turn it on after the reveal, and it goes off with the next song. It can also be
    scrolled on the display itself, until the host scrolls again. A movable, widenable layout piece (`showList`).
    Same day: "Random part" with a number of seconds (5 to 300, `options.songPart`, remembered) in the
    transport. From the next song, a random part that long plays and then the song counts as over:
    the reveal, auto-next, Skip to end and the phones' time left all go by the part (`partySongPart.ts`,
    `PartyPosition.part`). The host jumping outside it plays the rest of the song. Not for videos.
    Same day: lightning rounds are off the host panel for now, at the user's request. Their code stays
    (`PartyLightningPanel.vue` is not mounted), so putting the panel and its palette entry back
    restores them.

157. **Party resizable host panels** - done 2026-12-28. On `/party/host`, a column that runs out of
    room shrinks its panels to a usable minimum and they scroll inside, like the song info; the queue's
    list is always at least 320px tall. Every panel has a bottom edge to drag up or down (arrow keys
    too, double-click or Home to fit), kept in that browser (`gaqSrs:partyHostHeights`,
    `partyPanelHeights.ts`, `usePartyPanelHeights`); Reset layout clears the heights as well. Below
    1100px the panels stack at full height and heights are ignored.
    The desktop host grid uses 90% scale with tighter panel spacing and queue rows.
    Dialogs and the single-column touch layout stay at their normal scale.
    Settings → Layout (6) controls which panels stay visible in this browser
    (`gaqSrs:partyHostHiddenPanels`). Open once and panel shortcuts open hidden panels
    in a dialog. Show all restores visibility without moving panels. Edit pins opens
    the Quick controls editor. With Quick controls hidden, More options moves to the header.
    Same day: a thin line along the bottom of `/party/display` fills as the song, or its random part,
    plays (`playedFraction`, `partySongPart.ts`). A lightning round keeps its own countdown there.
    The phone's name card is one slim row: small name, this song's points, total, and a Settings button
    that holds the name change.
    A failed offline-mode check keeps the last confirmed answer (`latestNetworkMode`): losing it made the
    display drop its clip and restart the song. The host's loading box opens only after 4 seconds, below
    the controls.
    Next day: an open party page reloads itself within about 5 seconds when the server comes back with a new
    build (`newerBuild`; the three party `network-mode` replies carry the build id), at most once per build.
    The display still needs its click to start.
    Same day: with several displays open, one tells the time and the rest are ignored
    (`nextDisplayLead`, `partyDisplayLead.ts`), until it goes quiet, or is hidden or stuck while another is
    not. Two reporting at once made the host's time flash 0:00.
    Same day: a library song with an unknown artist has "Find the artist" in the host's song panel
    (`POST /api/party/host/artist-fill`, `artistFill.ts`). An exact AnisongDB title match is saved at once;
    otherwise the host's Claude Code picks from that show's AnisongDB list or its own memory, and the host
    accepts it or not. "Fill all" (`artist-fill-all`) saves every exact match in the library at once.
    Same day: on a year or score question the closest guess that is not right on still gets the closest
    points when someone else is right on. Random start is gone from the party (Random part covers it).
    The display's ambient glow fills only the empty bars; the picture's edges no longer fade into it.

158. **Party looting mode** - done 2026-12-28, in six sub-features. Before a
    quiz, phones drop into one shared box scattered with mystery cards, one random matching song per
    show. Players can preview visible titles by hovering or tapping; the first to grab it owns it, and a full bag drops
    one to take another. The host sets how many titles, how many each player can carry, the time and the
    bonus, starts the timer, and alone sees who holds what: players never see each other's picks. When
    the host starts the quiz, only the collected songs play, in random order, and an owner who scores on
    their own song gets the bonus by itself, with the owner named to everyone at the reveal. Songs come
    from the same choices as endless. Amended `project-plan.md` §3 (party mode bullet).
    - **158a. Box and movement** - done 2026-12-28. `partyLootWorld.ts` holds the box rules and `partyLoot.ts` the open box; only `loot.phase`
      is in the game state. A phone posts its position to `/api/party/player/loot` about 8 times a second and gets back who is where
      (`usePartyLootWalk`, `PartyLootScreen.vue`). The game underneath stays paused. The lab has a box button, and its bots walk.
    - **158b. Songs and bags** - One random song per series from the endless choices (`partyLootSongs.ts`), as cards players can hover or tap to preview within sight. The player view covers 2,325,000 square units (three times the first version; cards and names stay readable on a phone), and the host's Phone view moves as smoothly as the player's own screen. The box is half the area it was (460 units a side per root title, 1,300 at least). Titles appear automatically within 200 units and pickup requires 120 units or less. First to grab owns it; a full bag swaps. The host route runs `open` (setup saved in `party_settings.loot`, migration `0060`), `start`, `finish`, `end`. Phones never learn what others hold.
      A card is a whole series, named without a season, and its song can come from any season, film or sequel. Shows belong together when AniList links them and they share a name (`franchises.ts`), so Boruto is apart from Naruto.
    - **158c. Host panel and big screen** - "Looting" in Game modes (also More options, Shift+P) opens `PartyLootPanel.vue`: setup, Start, Stop now, and every player's bag, polled once a second (`usePartyLootRound`). `PartyLootStage.vue` covers the display with the whole box, two updates a second, without titles, counts or players. Endless and looting share `PartySongPicks` and `PartyDeckPicker`.
    - **158d. Quiz and bonus** - "Start the quiz" (op `quiz`) plays the collected songs next, in random order: songs already played stay, anything still waiting is dropped and the box closes (`lootQuiz`). Endless stays on, so its next picks follow the looted songs (2027-01-01; it used to turn off). `PartyQueueItem.loot` holds the owner and bonus; `settleOwnCard` gives the automatic `own` mark ("Own card", never multiplied by a stake) at the reveal, or on leaving an unrevealed song, while the owner has net points on it, and takes it back otherwise. The host sees `lootOwner` in the queue and song panel at once, the display and phones at the reveal.
      While a box is open, a banner under the host header shows where the round is and opens the looting window (`PartyLootBanner.vue`). The window lists the settings in use, and "Change settings" edits them there (a new box with new songs; not while players are collecting). Looting's own "Music player only" was removed 2027-01-01: Music player with Keep for every song does it, and on looted songs Keep beats the automatic effects (`withAutoEffects`).
    - **158e. Towers** - `LootSetup.towers` (0-40, default 3) places each offer five of the map's songs in one spot (`LootCard.tower`, `scatterCards`), never more than the songs can fill. Standing at one lists its songs on the phone (tap, or keys 1 to 5); a taken one keeps its row, marked Taken without saying by whom. The bag limit still applies, and a dropped song lies on its own. `groupTowers` draws them on phones and the display.
    - **158f. Terrain** - done 2026-12-28. Every box has rivers crossed only on bridges, plus ponds and rocks. `shared/lootTerrain.ts` draws the map from a seed (one to three rivers by size, every side reachable) and holds the walking rules the phone, the server and the lab bots share; a phone gets the map once, by id. The display shows the map with its cards and towers but never where players are; each phone has a small map with only its own player.
      Same day: eight layouts (winding, side by side, crossing, corners, fork, lake, island, ponds) in five colour themes
      (night, meadow, desert, snow, volcano), never the same layout or theme twice in a row (`terrainLook`, `newMapSeed`).
    2027-01-02: `LootSetup.quiz` (0 plays everything) limits how many collected songs the quiz plays, in the setup and again beside
    Start the quiz. `evenShare` takes one random song from each bag in turn, so 30 songs from 5 players is 6 each.
    The movable Game modes panel holds Looting and Team event. It starts below Add songs.
    Both modes are also available in More options and Shift+P.

159. **Party random effects** - done 2026-12-28. Random in the Effects panel picks blur, pixelate or bubbles. The
    `random` flag stays on the song, so with Keep for every song each one rolls again (`partyEffectRules.ts`). Every
    song also rolls a bubble look (`bubbleLook`), used under Random or with "Random look for every song"
    (`options.randomBubbles`). Clear over now works for bubbles (they grow until they
    cover the picture, `swollenRadius`), the music player (at full until the time is up, then gone at once) and mute too, counts from when an
    effect was turned on (`clearFrom`), and applies to a song's own queue effects when kept for every song.
    Same day: Keep for every song outlives a restart (`party_settings.kept_effects`, migration `0061`), and the host's number
    boxes keep what is being typed while the page updates (`PartyNumberInput.vue`).
    Same day: with Keep for every song on, a change made for the next song (the panel or the Up next chips) lasts for the
    songs after too; the Shift letter keys still change one song only (`once`), and Reset for the next song turns Keep off.
    2026-12-30: with a random look the sliders start from what the song rolled and change that song only (`bubbleLook`); fast
    circles are mostly small and slow ones big.

160. **Party end of the game** - done 2026-12-28. "End game" replaces Show results: it reveals the song, shows the
    results, and lets the song play to its end, where it pauses (a YouTube video pauses at once). Nothing moves on
    after that: no auto-next, skip or endless refill. Keep playing takes it back; New game clears to the start
    screen. "Save screenshot" on the host panel has the display draw itself to a PNG (`displayShot.ts`,
    `shotSeq`, `partyShot.ts`, `POST /api/party/host/shot`); the display has the same button. Phones show a
    thank-you with the player's or team's place (`PartyPlayerState.over`) and "Save the song list".

161. **Party team event** - done 2026-12-28. "Team event" beside Looting (also More options, Shift+P) starts a short
    event mid-game: a category or Surprise me, a number of songs and people per team, songs from Endless's own choices
    with the category replacing its genre, tag and year filters (`partyTeamSongs.ts`). `partyTeamDraw.ts` draws random
    teams balanced by points, nobody alone from 4 players up; a captain per team names it on their phone. The rules are
    in `partyTeamEvent.ts` and `PartyGameState.teamEvent`: a right answer counts once for the team and in full for each
    member, held back until the end; a wrong buzz only locks that player out of the song. The host scores by team
    (`PartyTeamEventPanel.vue`), the display shows the draw, team scores, winners and "12 + 8 = 20", and then the queue
    carries on. In memory only. Route `POST /api/party/host/team-event` (`open`, `reshuffle`, `start`).
    Same day: the host queue, Now playing and Up next tag each song from a loot round (with its owner) or a team round (`specialRound`).
    The winners and final scores wait for the host: a box in the playback controls, Next, Play, N or Space moves on (`teamEventStep`).

162. **Party endless spacing** - done 2026-12-28. Endless picks by even shares instead of a dice roll: difficulties follow
    their amounts and never put two hard songs side by side while another is ticked, and theme types follow their mix
    (`endlessSpacing.ts`). A series, all seasons and movies together, sits out for 100 songs and an artist for 10; when a
    small pool runs out, the one that waited longest comes back. A show is picked before its song, so long shows do not
    come up more often. The last 100 endless songs outlive a restart (`party_endless_play`, migration `0062`). Series come
    from AniList relations kept in `anime_relation` (`animeSeries.ts`), and from titles until those are known
    (`seriesIndex.ts`). Loot and team event picks are unchanged. Auto effects (154) also offer "Random effect, muted".

163. **My decks** - done 2026-12-28. `/study` is now an overview of the decks the user added (artist, anime or created), each
    with New, Learning and Review counts, a new-cards-a-day number (5 when added) and Remove; `/study?type=` opens a session.
    Only these decks count as due anywhere (Study, Home, tiles, the `/stats` forecast). Study all covers the ones graded on the
    anime title. An artist or anime always covers all its cards. Replaces 137's per-deck number and its settings. `myDecks.ts`,
    `/api/my-decks`, migration `0063`. Listen and Party still use the whole library.
    Same week: when songs started today are in another of My decks too, the deck says so ("3 already started today, also in
    Want To Learn") and lists them (`sharedToday.ts`), since they use up new cards in both.

164. **Grading per deck in My decks** - done 2026-12-29. What a deck is graded on is chosen in My decks, not on the Decks page
    (replaces 71b/72b's control), for artist and anime decks too. The same deck can be added once per grading, each with its own
    new-cards number, counts and progress; `/study?type=&id=&track=` opens one. Progress stays per card and grading, so decks with
    the same grading share it. A session shows `new + learning + review` with the current card's kind underlined
    (`StudyDueCounts.vue`; `dueCounts` and `cardKind` from `/api/study/next`). Migration `0064`.

165. **Each skill learned on its own** - done 2026-12-29. Anime title, song name, OP/ED number and artist each have their own
    track; a combination is only what a deck asks for, not a schedule of its own (replaces 72's combined tracks and 71c/72c's
    combined stats tracks). A song due for several plays once and marks each part by itself (`asks` on the served card, `results`
    per category on `/api/study/review`), without Typed Answers one Missed / Got it per part. Counts are things to learn, split per
    part in My decks (`dueBy`). OP/ED number can be learned alone, with the show's title on screen. Study all asks anime titles, from
    every deck that includes them. Migration `0065` split the combined tracks. The right arrow now gives up from inside an answer box.

166. **Hidden picture per deck** - done 2026-12-29. Each My decks entry can hide its picture while studying (hidden, blur,
    pixelate, peephole, random: 125's styles) without marking a card; set under the gear on each deck in My decks
    (`StudyDeckSettings.vue`, which also holds its grading, new cards a day and Remove) or beside its name in Study. A deck that learns the anime title hides it only on songs asking for that; any other hides it on
    every song (`pictureStyleFor`). Cover art hides too. The deck's setting wins over a card's own Audio first mark, which only counts when the anime is asked (`deck-picture-wins` fix, 2027-01-01), 124's reveal rules apply, and
    Study all is unaffected. Migration `0066`. Also: the deck's name in Study's header opens its deck page in a new tab.

167. **Music player on Listen** - done 2026-12-29. A remembered toggle in Listen's Display menu (`gaqSrs:listenMusicPlayer`)
    covers the picture with party mode's bars (`PartyMusicVisual.vue`), driven by the clip's own sound, Mix included. It stays
    on through a reveal, and lyrics show over it. The sound is only routed through Web Audio once the context is running
    (`tapForMusicPlayer`). Also: a browser with no saved volume starts at full volume instead of silent.
    Same day: on Study the bars play whenever the picture is hidden (a deck or card set to Blind, Hide Video, Hide Cover, Auto Reveal),
    with no toggle of their own. Blur, pixelate and peephole keep their own look.

168. **Random start and Auto reveal per deck** - done 2026-12-29. Both sit under each My decks entry's gear (`StudyDeckPlayback.vue`),
    in My decks and in Study, and Study's Display menu changes the same saved value (`MyDeck.randomStart`, `MyDeck.autoReveal`,
    migration `0067`). A deck whose Auto reveal was never chosen, and Study all, use the browser's own setting
    (`useBrowserAutoReveal`); Study all's Random start lasts for the visit. Turning Auto reveal off leaves song details hidden.

169. **Christmas theme** - done 2026-12-29. Settings > Appearance picks Christmas (the default) or Midnight, saved in the browser
    (`gaqSrs:appTheme`, `useAppTheme`, `app/utils/appTheme.ts`). A boot script sets `data-theme` before the first paint;
    `app-christmas.css` overrides `main.css`'s variables under it, and `AppThemeDecor.vue` draws the snow and lights
    (`xmas-sky.css`, shared with party's Christmas display). Party pages never take it (`themeForPage`).

170. **Openings and endings on Study and Listen** - done 2026-12-29. Party's series list, in Details and in a popup (`themeHistory`
    hotkey, H), hidden until the answer is shown. Each show's list is saved in `series_themes` (migration `0069`), used first, and
    refreshed in the background after 30 days (6 hours if a site didn't answer); offline uses the saved one. A row opens a preview
    in place, which pauses the song and resumes it on closing, with Add to library and Download (`StudyThemePreview.vue`,
    `POST /api/theme-history/song`). A song whose slot another library song holds cannot be added.

171. **Own schedule per deck** - done 2026-12-29. Under a My decks entry's gear, off by default: the deck keeps its own progress
    (`deck_track`, migration `0068`), copied from the shared one or from zero. It is left out of Study all, but counts on Home
    and in the forecast. Reviews say which schedule they were for (`ReviewLog.schedule`), so undo restores the right one.
    Same day: such a deck wears an "Own schedule" tag in My decks and in Study, and the gear in Study has the option too.

172. **Change a slow song at once** - done 2026-12-29. Audio only and Switch source show as soon as a remote clip is loading or
    downloading, and when it fails. Switch source tries the other site, then another of AMQ's three servers
    (`cardSourceSwitch.ts`, `POST /api/cards/switch-source`). Downloads give up after 30 seconds with nothing arriving, not 30
    seconds in all (`stallLimit.ts`), are not fetched twice while also playing, and stop cleanly when the page is closed.

173. **Halloween and Pastel themes** - done 2026-12-29. Two more choices beside Christmas (still the default) and Midnight
    (`app-halloween.css`, `app-pastel.css`, `app-skies.css`, drawn by `AppThemeDecor.vue`). Pastel is the only light theme: it swaps
    `--lift-rgb` and `--shade-rgb`, which hover fills and shadows use instead of plain white and black, and gives buttons a paler
    `--accent-fill` than the accent used for text.
    "Classic" (2000s fan site) and "Late Night" (a city at 1 a.m.) were tried and dropped.

174. **Discover in Listen** - added to `build-plan.md` 2026-12-30, in two sub-features, both built 2026-12-30. A Discover choice in Listen
    plays online songs that are not in the library, without end, by party's difficulty mix (136) or Random. Decided at intake:
    inside Listen rather than its own tab; difficulty is the only control (no popularity, show filters or theme mix); a song from
    a show in the library is fine; a song rests for 500 songs, a series for 100 and an artist for 10, kept apart from party's
    history. Online only; nothing becomes a card unless asked.
    - **174a. Endless new songs** - done 2026-12-30. `/listen?type=discover`, from the deck picker. `useDiscoverQueue` keeps 4 songs
      ahead through `POST /api/listen/discover/next` (`discover.ts`, over party's `pickCatalogSongs`), and `played` saves each song
      that starts in `discover_play` (migration `0070`, newest 500). A song counts as owned by show and title, or by title and
      artist in any show (`discoverRules.ts`). The mix is saved in `gaqSrs:discoverDifficulties`; party and Listen share
      `DifficultyMixPicker.vue`. Not available offline or with Clip source on AnimeThemes only.
    - **174b. Keep, hide and look back** - done 2026-12-30. Under the player, `ListenDiscoverBar.vue`: Add to library with an optional
      deck that stays picked (`gaqSrs:discoverDeck`), and Not interested, which moves on with an Undo and keeps that song out in any
      show (`discover_dismissed`, migration `0071`). "Recently played" opens `ListenDiscoverHistory.vue`: played songs and the Not
      interested ones, with Play again, Add and Take back; the current song has no name there while it is hidden
      (`useDiscoverKeep`, `GET /api/listen/discover/history`, `POST .../dismiss`). Adding a song whose slot another library song
      holds is refused (`keepExisting` on `/api/lookup/song-import`), since the import would overwrite that song.

175. **Answer card on Study** - built 2026-12-30. Settings > Study pacing asks what to show after each answer: Full details
    (the default), Answer card, or Just the bar. The card (`StudyAnswerCard.vue`) is a see-through strip nearly as wide as the
    video: cover, show, facts and tags on the left, song and artist on the right. It carries party's reveal class names, so
    party's display themes style it, or whichever suits the app's own (`answerReveal.ts`). It stays until the next song and D
    still opens the details. Dragging a top corner (or arrow keys on it) resizes it: inward shrinks the strip, up makes its text
    bigger; double-click resets; kept in that browser (`gaqSrs:answerCardSize`). At 820px and below the same facts sit in the
    bar under the video instead (`StudyAnswerPanel.vue`), with no resizing.

176. **Type missed answers** - built 2026-12-31. A choice behind the gear beside Typed Answers, off by default and kept in the
    browser (`gaqSrs:retypeMissed`). After a typed round with a miss or a give up, Next stays locked until each missed part is
    typed in full (`StudyRetype.vue`, `retypeAnswer.ts`): any of the show's titles counts, and case, spacing, punctuation and
    accents don't matter. Only graded parts are asked, not bonuses. The grade, score and schedule are unchanged.

177. **Enter picks the top match** - built 2026-12-31. A choice behind the same gear, off by default (`gaqSrs:enterPicksTop`). The
    first suggestion is highlighted as you type an anime, song or artist (`useEnterPicksTop`), so Enter fills it in and Enter again
    submits. Anime suggestions then come most popular first, so "kaguya" gives Kaguya-sama. A name typed in full is left alone, Esc keeps the typed text, and Enter pressed while suggestions load picks once they arrive.

~~178. **Thin quick controls and pinned section**~~ - built 2026-12-31, taken back 2027-01-01 at the user's request: one row hid most of the
    controls. Quick controls wraps again so every pin shows, and its height can be dragged. Number retired, not reused.

179. **Snow on/off** - built 2026-12-31. The Christmas theme's falling snow can be turned off; the lights stay. In the app it is under
    the theme cards in Settings > Appearance, kept in the browser (`gaqSrs:appSnow`, read by the boot script so it never flashes). For
    the party display it is in the host's Settings > Themes, More options and Shift+P (`PartyOptions.snow`, on by default).

180. **Big panel view** - built 2026-12-31. On `/party/host`, Shift+Q (queue), Shift+I (song info), Shift+S (scoreboard) and Shift+C
    (quick controls, now playing and effects) open that panel in a large pop-up, as does double-clicking its title or empty space; never
    a button or a player's row. The same key or Esc closes it. It is the same panel, moved there (`partyBigViews.ts`), so nothing in it
    is lost. This also fixed "Open once" for hidden song info and controls.

181. **Better snapping on the display** - built 2026-12-31. Arranging the party display (L) has a Fine (1%, the default), Medium (2.5%) or
    Large (5%) grid, remembered in that browser (`gridStep` in `gaqSrs:partyLayout`). A dragged piece snaps by whichever edge or its
    center is nearest (`snapAxis`): to other pieces and the screen's middle and edges within 8 pixels, otherwise to the grid, with a
    line showing what it lined up with. The side bars snap too; Alt places freely.

182. **Phone view: join and grid** - built 2026-12-31. In Phone view on `/party/host`, "Add a player" joins someone the host plays right there
    (`joinSeat` in `partyPlayers.ts`, `/api/party/host/seats`). Their phone is the real one, sending `?as=<player id>` with the host's login
    (`seat` in `partyRouteAccess`); every other phone stays look-only. One phone or a Grid of everyone or the players picked; Shift+F or "Open
    large" gives it the window. Grid phones ask for the game instead of streaming, since a browser allows six connections to one address. "Hide
    answers while I play" (on by default, only while the host has a player) keeps song info, queue names and the others' answers hidden until
    the reveal (`partyHideAnswers.ts`).

183. **Party sessions and stats** - added to `build-plan.md` 2026-12-31, in three sub-features.
    - **183a. Save a session** - built 2026-12-31. A game is saved by itself on reaching "Thanks for playing", and any time with "Save session" (queue
      header, More options, Shift+P; `POST /api/party/host/sessions`). One row per game in `party_session` (migration `0075`), updated by later
      saves of the same game: its songs as the session log holds them, with what it takes to play them again (`replay`), and everyone's score
      (`partySavedSessions.ts`). Resetting the scores starts a new game. A failed automatic save is only logged.

    - **183b. Past sessions** - built 2026-12-31. "Past sessions" (Add songs, More options, Shift+P) lists saved games with the date, songs, players
      and winner (`PartyHistoryPanel.vue`, `/api/party/host/sessions`). One opens to its final scores and who got what on every song, and can be
      renamed or deleted. Replay, Play next and Add to end queue the same songs in order (`queueSavedSession`): a song whose card is gone plays
      from where its clip was, and one with no clip left is skipped and counted.

    - **183c. Stats sheet** - built 2026-12-31. Players and Songs tabs in Past sessions (`PartyStatsSheet.vue`): sessions, points, average and songs played
      per player, and how often each song has played. Worked out from the saved sessions on every read (`partyStats.ts`). A number typed over is
      kept as a difference (`party_stat_change`, migration `0076`), so later games add to it and clearing the cell goes back to the count. Players
      match by name; typing another player's name combines the two, in later games too, and can be undone (`party_stat_name`).

184. **New "Thanks for playing" screen** - built 2027-01-01. One large scoreboard (`PartyRoundSummary.vue`, piece `finale`) fills in from last place to
    first, slower for the top three, ties together (`partyFinale.ts`); the winner lands last in gold with confetti (`PartyConfetti.vue`), and nobody
    wins without a point. More than 10 players go in two columns. Fun stats take turns along the bottom (`PartyFunTicker.vue`, piece `funTicker`),
    and a saved picture shows them all. Players with an earlier saved game show their all-time points, and the fun stats add the all-time leader,
    most games and most played song (`partyAllTime` in `partyStats.ts`, kept by the store, sent with the results). Replaces 141's podium, so any
    place saved for the old podium, standings and fun stats pieces is dropped.

185. **Cleaner party host panel** - built 2027-01-01. A second panel style, Focused, chosen in Settings > Layout and kept in that browser
    (`gaqSrs:partyHostStyle`, `partyHostStyle.ts`); Classic, the panel as it was, stays the default. In Focused, playback left the columns
    for one bar along the bottom (`PartyHostBar.vue`) with a large button for the likely next step (`hostMainStep`, `partyHostBar.ts`), which ignores clicks for 0.6 seconds after it changes. Buzz points, a song that
    will not load, team event steps and the end of the game show above it. The scoreboard, effects and game modes start off screen and open in a
    pop-up (Shift+S for the scoreboard); "Keep on screen" and "Take off screen" move any panel, and an empty column folds away. The queue starts at
    the next song, quick controls are grouped with every pin visible, and rare actions sit in the header Menu, "Song options", a player's options and
    Settings > Screen. Classic keeps 127's transport panel; older saved pins and hidden panels carry over (`partyHostPins.ts`, `partyHostLayout.ts`).

186. **Import a whole list** - built 2027-01-01. "Import list" on Cards and Decks opens one window (`CardListImportModal.vue`, replacing 58's panel on
    `/cards`): a loaded AniList or MyAnimeList Completed list comes up with every show ticked, and Import all adds the songs. Openings, Endings and
    Inserts in any mix, whatever Settings says about inserts. Skip repeats keeps one card per song in each show and Skip other versions leaves out
    TV ver., remixes and the like when the normal one is there, both on (`pickSongs`, `server/utils/songVersions.ts`). A finished show is unticked, so
    a stopped run carries on. Shows are looked up 50 at a time (`/api/lookup/import-prepare`), and when a site is busy the run waits and tries the
    same show again (`retryWaits` in `importAnimeBatch.ts`; `requireAll` makes `import-cards` fail rather than lose a site's songs).

187. **Import a list as a deck** - built 2027-01-01. A choice in 186's window, on when opened from Decks: the list's songs also go into a created deck
    named after it ("Yui's AniList") that joins My decks at 5 new a day. `deck.listKey` (migration `0077`) remembers which list made it, so importing
    that list again tops up the same deck even after a rename (`listDeck.ts`, `/api/decks/from-list`). A deck taken out of My decks since stays out.

188. **Keep a song as audio** - built 2027-01-01. Audio only on a slow or failed video (172) now holds for that song until the page is refreshed
    (`audioCards.ts`, in memory) and asks "Always play this song as audio?". Yes sets `Card.playsAsAudio` (migration `0078`, `POST
    /api/cards/plays-as-audio`); No or no answer keeps it for now only. Covers Study, Listen, Preview and the `/cards` player, including what is
    fetched ahead. "Always play as audio" / "Play as video again" is in every card edit surface, for a song with both clips, and never swaps the
    clip already playing. Unlike Audio first (124), the video is not loaded at all. Party mode ignores it.

189. **AnimeThemes preferred** - built 2027-01-02. A fourth Clip source (64), `animethemesFirst`: AnimeThemes' clip when it has the song, AnisongDB's
    for the rest and for every insert. New cards take the preferred site's clip (`preferredClips`, `server/utils/themeSource.ts`); cards already in the
    library change only through Move cards in Settings > Media library, which now works in both directions (`cardSourceRefresh.ts`). A saved AnimeThemes
    id is trusted only while the two titles agree (`findThemeClips`), since an old one can belong to another song. In party mode songs still waiting
    switch over, never the one on screen, and a clip the host switched by hand stays. Discover and song previews still play AnisongDB's clips.

190. **Movie credits standings** - built 2027-01-02. "Thanks for playing" (184) no longer covers the clip: no panels, the scores sit bottom left with a
    large winner's name (`winnerSize`, smaller for long names or a tie) and two columns past 10 players, and every fun stat rolls up the right side
    like film credits, in a new random order each time, on a loop without a seam (`PartyCredits.vue`; pieces `finalScores` and `credits`, so places saved
    for the older pieces are dropped). A saved picture, and reduced motion, show all the stats at once. 15 new player stats (`partyPlayerStats.ts`): best comeback,
    the only one who knew, older and newer songs, endings, inserts, song names, full answers, wrong buzzes, buzz accuracy, strong start and finish,
    biggest song, closest places and fastest right buzz. The session log now keeps `rightBuzzes` and `buzzedAt`, so the fastest buzz counts only from
    games played since; the exported web page shows the new stats too.

## Data model

### Listen request queue (session-only)

- Original deck playlist and its position, kept in memory so requests
  can finish and the same playlist can continue in its existing order.
- Requested songs in playback order: either an existing library card
  reference or temporary online catalog metadata and clip sources.
- No persisted queue, catalog-card creation, migration, scheduling, or
  review-history write. See `blueprint/history/features/122-listen-song-requests.md`
  for the playback contracts.

### DiscoverPlay and DiscoverDismissed

Feature 174 (migrations `0070`, `0071`). Songs Discover played (newest 500) and songs it never plays again. Both hold the whole
online song as JSON (`DiscoverSong`), unique by `annSongId`, with a timestamp; neither refers to a card.

### Anime

- `id` (integer, PK)
- `aniListId` (integer, unique) - external AniList reference
- `animethemesId` (integer, nullable) - external animethemes.moe reference
- `titleEnglish` (string) - falls back to `titleRomaji` if AniList has no
  English title
- `titleRomaji` (string)
- `titleNative` (string, Japanese) - falls back to `titleRomaji` if AniList
  has no native title
- `animethemesSlug` (string, nullable) - feature 74. AnimeThemes'
  own anime slug, used to link the show's page.
- `season` (nullable, `"WINTER" | "SPRING" | "SUMMER" | "FALL"`, AniList's
  `MediaSeason` as sent) - feature 78. Written alongside the 76a fields
  below; its migration reset `aniListDetailsCheckedAt` so the existing
  backfill refilled anime imported earlier.
- `year`, `format`, `averageScore` (nullable), `genres` (JSON `string[]`),
  `tags` (JSON `{ name, rank }[]`), and `aniListDetailsCheckedAt` (nullable
  timestamp) - feature 76a. AniList metadata for Study filters: `year` is
  `seasonYear`, falling back to `startDate.year`; `format` is AniList's
  `MediaFormat` as sent; a tag's `rank` is AniList's 0-100 relevance. Written
  by any import with fresh AniList data and by a Settings backfill (batched
  `id_in`, 50 per request); `aniListDetailsCheckedAt` null means never
  fetched, so an anime AniList does not return is stamped and not re-probed.
- `studios` (JSON `string[]`, default `[]`) - AniList's main animation studios,
  written with the details above. Feature 121 filters on it.

### Artist

- `id` (integer, PK)
- `name` (string, unique) - uniqueness added in feature 3 so lookups can
  get-or-create without duplicating an artist across imports

> Feature 16 added two ways to change an artist after creation: rename the
> row in place (global, affects every song by that artist) or reassign a
> single song to a different/new artist via the same get-or-create helper
> the lookup flow uses. Reassigning away from an artist can leave it with
> zero songs - nothing prunes that row automatically.

### Song

A specific OP/ED theme track.

- `id` (integer, PK)
- `animeId` (FK -> Anime)
- `artistId` (FK -> Artist)
- `title` (string) - as sourced from animethemes.moe/AniList
- `themeSlot` (string) - e.g. `"OP1"`, `"ED2"`; feature 85 adds
  `"IN-<annSongId>"` (e.g. `"IN-21049"`) for insert songs, never shown or
  graded
- `animethemesThemeId` (integer, nullable) - external reference, used to
  re-fetch or re-link media later
- `animethemesVideoSlug` (string, nullable) - feature 74.
  AnimeThemes' page slug for this theme's video (e.g. `OP1-NCBD1080`), used
  to link the exact theme page. Never derived from `themeSlot`.
- Unique on `(animeId, themeSlot)`

### Card

The flashcard itself. Quiz type (video vs audio-only) is **derived**, not
stored: video if any video source is present, audio-only otherwise.

- `id` (integer, PK)
- `songId` (FK -> Song)
- `localVideoPath` (string, nullable) - within the configured media library
- `localAudioPath` (string, nullable)
- `animethemesVideoUrl` (string, nullable)
- `animethemesAudioUrl` (string, nullable)
- `box` (integer, default `1`) - current Leitner box
- `streak` (integer, default `0`) - consecutive box-1 passes toward
  graduating to box 2
- `nextReviewAt` (datetime, default now) - when the card is next due
- `suspended` (boolean, not null, default `false`) - feature 89 (migration
  `0026`).
  Applies to every grading track of the card; `CardTrack` has no flag of its
  own.
- `known` (boolean, not null, default `false`) - feature 104a (migration `0035`).
  Marked by the user as already known; out of Study on every grading track,
  never set together with `suspended`.
- `audioFirst` (boolean, not null, default `false`) - feature 124 (migration `0044`).
  Study and Listen hide the picture until the answer is revealed. Independent
  of `suspended` and `known`.
- `audioFirstStyle` (text, not null, default `"blind"`, values `"blind" |
  "blur" | "pixelate" | "peephole" | "random"`) - feature 125 (migration `0045`). How
  Study hides an audio-first card's picture; ignored when `audioFirst` is off
  and on Listen.
- `playsAsAudio` (boolean, not null, default `false`) - feature 188 (migration `0078`). Plays the audio clip even when there is a video.
- `createdAt` (datetime)

> A card must have at least one non-null source across the four
> local/remote fields (enforced by feature 4's create/update validation). A
> card can hold a local reference, a remote reference, or both. Feature 8
> adds a way to turn a remote-only source into a local one (download into
> the default download folder) without changing this shape. Feature 17
> means deleting a card also deletes its local file(s) from disk, unless
> another remaining card's local path points at the exact same file.

**`CardWithDetails`** (load-bearing shared shape, returned by `/api/cards`,
`/api/decks/cards`, `/api/study/next`, `/api/study/review`,
`/api/cards/download`):

```ts
interface CardWithDetails {
  id: number;
  songId: number;
  localVideoPath: string | null;
  localAudioPath: string | null;
  animethemesVideoUrl: string | null;
  animethemesAudioUrl: string | null;
  box: number;
  streak: number;
  nextReviewAt: string; // ISO timestamp
  createdAt: string; // ISO timestamp
  songTitle: string;
  songTitleNative: string;
  themeSlot: string;
  artistId: number;
  artistName: string;
  animeId: number;
  animeTitleEnglish: string;
  animeTitleRomaji: string;
  animeTitleNative: string;
  animeCoverImageUrl: string | null;
}
```

The server-side declaration (`server/utils/cards.ts`) types `nextReviewAt` and
`createdAt` as `Date`, not `string`; the client-side copy above is the
post-JSON wire shape. See F-09 (or its archived resolution once closed) for
why these are two hand-maintained declarations rather than one shared type.

### ReviewLog

Backs the guess-rate stats feature (7) and is written by every
`POST /api/study/review` call (feature 6a).

- `id` (integer, PK)
- `cardId` (FK -> Card, cascades on delete)
- `reviewedAt` (datetime, default now)
- `result` (`"pass"` | `"fail"`)
- `boxBefore` (integer)
- `boxAfter` (integer)
- `criterion` (text, not null, default `"title"`, values `"title" | "song" |
  "both"`, widened by feature 72a to any canonical combination such as
  `"title+slot+artist"`, with `"both"` migrated to `"title+song"`) - added in
  feature 71a. Which scheduling track this review advanced.
  Every pre-71 row defaults to `"title"`, which is what they all were. Stats
  and the daily new-card count filter on it.
- `streakBefore` (integer, nullable) and `nextReviewAtBefore` (datetime,
  nullable) - feature 88 (migration `0025`). The reviewed track's streak and due date
  before this review, so it can be undone. Null on rows logged before 88.
- `schedule` (text, nullable) - feature 171 (migration `0068`). The deck whose own schedule it advanced, such as
  `"created:90"`; null is the shared one.

### CardTrack

Feature 71a. One Leitner scheduling track per `(card, criterion)`, for
**non-title criteria only**. The `Card` row itself is the `title` track, so
this table starts empty, nothing is backfilled, and every query written before
feature 71 keeps working untouched.

- `id` (integer, PK)
- `cardId` (FK -> Card, cascades on delete)
- `criterion` (text, `"song" | "slot" | "artist"`; combinations were split
  into these by feature 165) - never `"title"`; that track lives on `Card`
- `box` (integer, default `1`)
- `streak` (integer, default `0`)
- `nextReviewAt` (datetime, default now)
- Unique on `(cardId, criterion)`

A card with no row for the criterion being studied is new and immediately due,
so it starts at box 1 rather than inheriting the title track's progress.
Changing a deck's `gradingCriterion` leaves existing rows in place; nothing
prunes a track whose deck no longer uses it.

### KanjiStory

Feature 110b (built, migration `0041`). A personal mnemonic per character, independent of cards.

- `char` (text, PK) - a single kanji or part
- `text` (text, not null)
- `updatedAt` (datetime)

### KanjiCard

Feature 111a (built, migration `0040`). One Leitner track per added character, independent of
`Card`, `CardTrack` and `ReviewLog`.

- `char` (text, PK) - a single kanji present in the bundled dictionary
- `box` (integer, default `1`), `streak` (integer, default `0`)
- `nextReviewAt` (datetime, default now)
- `createdAt` (datetime)
- `sourceCardId` (FK -> Card, nullable, set null on delete) - feature 113a. The
  card the kanji was added from; `/kanji` plays its clip. Null plays random clips.

### KanjiDefaultStory

Feature 118a (built, migration `0043`). A fetched, cached default story; never edited by the user.

- `char` (text, PK)
- `text` (text, nullable) - null means the site was checked and has no story
- `author` (text, nullable)
- `fetchedAt` (datetime)

### SongLyrics

Feature 129a (built, migration `0047`). One cached LRCLIB result per song.

- `songId` (FK -> Song, PK, cascades on delete)
- `lrclibId` (integer, nullable) - the chosen LRCLIB version
- `syncedLyrics` (text, nullable) - LRC text with `[mm:ss.xx]` line stamps
- `plainLyrics` (text, nullable)
- `duration` (real, nullable) - the version's length in seconds
- `offsetMs` (integer, default `0`) - user timing shift (129c)
- `fetchedAt` (datetime)

Both text columns null means LRCLIB was checked and had nothing.
Feature 131a (built, migration `0048`) adds `source` (`lrclib` or `karamoe`,
default `lrclib`), `karamoeKid`, `karaokeAss` (the raw file, parsed per reply),
and `karamoeCheckedAt` (null means kara.moe not yet asked).

### MediaLibrarySettings

Singleton row (`id` always `1`).

- `id` (integer, PK)
- `libraryPaths` (JSON array of strings) - local/external folders the app
  reads clip files from
- `defaultDownloadFolder` (string, nullable) - added in feature 8; must be
  one of `libraryPaths`. Where a downloaded card source is saved. Cleared
  automatically if its folder is removed from `libraryPaths`.
- `streamCacheMaxBytes` (integer, not null, default `1073741824` = 1GB) -
  added in feature 41. Caps the local disk cache
  (`nuxt-app/.data/stream-cache/`) of remote animethemes.moe clips; lowering
  it re-runs eviction immediately.
- `playbackMode` (text, not null, default `"auto"`, values `"auto" |
  "audioOnly"`) - added in feature 43. Editable only on `/settings`; see
  feature 43's entry above for why.
- `autoDownload` (boolean, not null, default `false`) - added in feature 59.
- `clipSource` (text, not null, default `"anisongdb"`, values `"anisongdb" |
  "both" | "animethemesFirst" | "animethemes"`) - added in feature 64a (`"animethemesFirst"` in 189). Which providers' hosts
  clip files may be streamed or downloaded from.
- `includeInsertSongs` (boolean, not null, default `false`) - added in
  feature 85a. Whether imports keep AnisongDB insert songs.
- `japaneseBreakdown` (boolean, not null, default `false`) - added in feature
  109b (migration `0039`). Turns on Study's Japanese breakdown card.
- `playableOfflineOnly` (boolean, not null, default `false`) - added in
  feature 107d (migration `0038`). Only effective while `offlineMode` is on:
  Study, Listen and Party then leave out cards with no usable local file and no
  complete cached clip.
- `afterAnswer` (`"details" | "card" | "bar"`, default `"details"`) and `answerCardTheme` (`"match" | "neutral" | "glass" |
  "moe" | "christmas"`, default `"match"`) - feature 175 (migration `0074`). They replace `showDetailsOnReveal` (migration
  `0073`), whose column stays but is unused; "off" there became `"bar"`.
- `themesOnly` (boolean, not null, default `false`) - added by the
  `themes-only-mode` fix (2026-09-21). Off: any AnisongDB song can be added
  and studied. On: Study and due counts only serve cards whose
  `Song.animethemesThemeId` is set, and feature 70b's import gate applies;
  otherwise that gate is inactive. Imports still record the AnimeThemes match
  either way.

`Song.animethemesCheckedAt` (nullable datetime, added by the
`animethemes-match-backfill` fix, 2026-09-22) - separates "AnimeThemes.moe
was probed and has nothing" from "never checked", since `themesOnly` and
feature 70a's library filter both read `animethemesThemeId IS NULL` as
absent. Cards imported before feature 70b's match lookup existed had a null
id nobody had ever checked; an explicit Settings action (mirroring the
cover-art and clip-source backfills) probes them once, one AnimeThemes
lookup per anime, and stamps checked-at whether or not a match is found so a
genuine miss is never re-probed. Run once against the live library on
2026-09-22: 103 unchecked songs, 73 matched, 30 genuinely absent.

> **Artist/Anime decks stay derived** - query-time groupings of `Card` joined
> through `Song` by `artistId` or `animeId`, not a stored entity. Manual
> decks (feature 13) are the one deck type that *is* stored, via the
> `Deck`/`DeckCard` shapes below.

### Deck

Feature 13a. A user-created, flat (no parent/child) named deck.

- `id` (integer, PK)
- `name` (string, unique) - trimmed and duplicate-checked before insert, not
  relying on the DB constraint as the primary validation path
- `gradingCriterion` (text, not null, default `"title"`, values `"title" |
  "song" | "both"`; feature 72a widens this to any valid canonical
  combination of `title`/`song`/`slot`/`artist`, `slot` only with `title`) -
  added in feature 71a. What a card is graded on while
  studying this deck, and therefore which `CardTrack` its reviews read and
  write. Since feature 164 this is
  only the grading a manual deck starts with when added to My decks;
  `MyDeck.gradingCriterion` decides.
- `newCardsPerDay` (integer, not null, default `0`) - feature 137 (migration `0053`).
- `listKey` (text, unique, nullable) - feature 187 (migration `0077`). The AniList or MyAnimeList list it was made from, such as `anilist:yui`.
- `imagePath` (text, nullable) - feature 92a (migration `0027`). File name of the
  deck's custom picture inside `deck-images/` beside the database; null means
  the existing tinted placeholder. Manual decks only.
- `createdAt` (datetime)

### MyDeck

Feature 163 (migration `0063`). A deck chosen for Study; no row means its cards are never due.

- `type` (`"artist" | "anime" | "created"`) and `refId` (that artist, anime or deck)
- `gradingCriterion` (text, default `"title"`) - feature 164 (migration `0064`), unique together with `type` and `refId`
- `newCardsPerDay` (integer) - replaces `Deck.newCardsPerDay`, which is unused since
- `pictureStyle` (text, nullable) - feature 166 (migration `0066`). An `audioFirstStyle` value; null shows the picture
- `randomStart` (boolean, default `false`) and `autoReveal` (JSON `{ mode, seconds }`, nullable) - feature 168 (migration `0067`). Null uses the browser's own setting
- `ownSchedule` (boolean, default `false`) - feature 171 (migration `0068`). The deck's progress lives in `deck_track`, one row per
  `(schedule, cardId, criterion)` shaped like `CardTrack`

### SeriesThemes

Feature 170 (migration `0069`). A show's finished openings and endings list, saved so it is not looked up each time.

- `aniListId` (integer, PK), `shows` and `names` (JSON), `complete` (false when a site didn't answer), `fetchedAt`

### DeckCard

Feature 13b. Many-to-many join between `Deck` and `Card` - a card can belong
to zero or more manual decks, independent of its Artist/Anime grouping.

- `id` (integer, PK)
- `deckId` (FK -> Deck, cascades on delete)
- `cardId` (FK -> Card, cascades on delete)
- Unique on `(deckId, cardId)`

**Deck / study scope shapes** (load-bearing, shared across features 5, 6a,
and 6b):

```ts
type DeckRef = { type: "artist"; id: number } | { type: "anime"; id: number };
type StudyScope = { type: "all" } | DeckRef | { type: "created"; id: number };
```

`created` is a manual deck (feature 13), added to `StudyScope` by the
`study-manual-deck` fix (2026-09-14) and filtered through `DeckCard`
membership in `dueCardCondition`. It is deliberately not part of `DeckRef`,
which deck export still uses and which still covers only artist/anime.

### Study scope playback preference (abandoned, feature 18)

Built as a `studyScopeSetting` table (one row per study scope, plus a
`forcedMode` prop threaded into `StudyMediaPlayer`), then rolled back
2026-08-29 - the table was dropped from the live database and its
migration removed, so it is **not** part of the current schema. Abandoned
outright the same day rather than queued for a redesign: it is not a
build-plan target and its number (18) is retired, not reused. Full detail
lives in
`blueprint/history/rollbacks/2026-08-29-18-per-scope-quiz-mode-preference.md`
and the original archive at
`blueprint/history/features/18-per-scope-quiz-mode-preference.md`.

### Leitner scheduling (locked in feature 6a)

5 boxes. Pass advances one box (capped at 5); fail resets to box 1.
`nextReviewAt = now + interval[newBox]`:

| Box | Interval before next due |
|---|---|
| 1 | 0 days (immediately due again) |
| 2 | 1 day |
| 3 | 3 days |
| 4 | 7 days |
| 5 (max) | 14 days |

A card is due from the start of the study day its date falls in, not from the exact time
(`study-day-start-hour` fix, 2026-12-30). A study day starts at `dayStartHour` in
`MediaLibrarySettings` (integer, default `4`, migration `0072`, Settings > Study pacing), which daily
new cards, My decks, Kanji Study, streaks and stats also follow (`server/utils/dayStart.ts`).

Box 1's 0-day interval is what lets a failed card resurface later in the
same study session purely by calling `/api/study/next` again - there is no
stored session queue.

Feature 71a (built 2026-09-22) does not change any of the above. It changes
only *where* that state is stored: the same 5 boxes and intervals, applied per
`(card, criterion)` track instead of once per card. `computeNextBoxState` is
already pure and takes box/streak as arguments, so it is reused unchanged.

## Tech stack

- **Nuxt (TypeScript)** - application framework; `nuxt-app/` is the only
  package
- **SQLite + Drizzle ORM + better-sqlite3** - local data persistence,
  migrations applied automatically on server boot
- **AniList GraphQL API** - anime metadata lookup (`graphql.anilist.co`)
- **animethemes.moe GraphQL + media CDN** (`graphql.animethemes.moe`,
  `v.animethemes.moe`, `a.animethemes.moe`) - OP/ED theme video/audio and
  metadata, and the files feature 8 downloads. Requires a non-default
  `User-Agent` header (blocks Node's bare default with a `403`) - see
  feature 3's archive.
- **AnisongDB REST API** (`anisongdb.com`) plus **AMQ media hosts**
  (`naedist.animemusicquiz.com`, `eudist.animemusicquiz.com`) - in use as of
  feature 60 for anime import (60a), song and artist search (60b), and
  re-sourcing existing remote-only cards (60c). Unofficial,
  no-key public API behind Anime Music
  Quiz; preferred over animethemes.moe for OP/ED metadata and clip URLs on
  latency grounds, with animethemes.moe kept as the fallback. OpenAPI spec at
  `https://anisongdb.com/openapi.json`. Media entries are bare filenames
  (`byvisp.webm`, `qi299l.mp3`) resolved against a distribution host, so the
  client owns host selection and fallback. Since feature 64a, the Clip source
  setting defaults to AnisongDB as the only host clips may stream or
  download from; animethemes.moe clips are fetched only in its two Both choices or
  animethemes.moe-only modes. Import still stores animethemes.moe URLs until
  64b.
- **MyAnimeList public list endpoint**
  (`myanimelist.net/animelist/<user>/load.json?status=2`) - added in feature
  58, used only to read a public username's Completed anime list. Not an
  official API: MAL's official one requires OAuth even for a public list,
  and Jikan (`api.jikan.moe`), the unofficial wrapper feature 58 was
  originally built on, was dropped on 2026-09-12 after MAL began refusing
  its scrape with a permanent `504`. This is the same page Jikan was
  scraping, called directly. Requires the project's `User-Agent`; returns
  `400` for both a missing user and a private list.
- **Japanese morphological analyzer** (e.g. kuroshiro/kuromoji) - added in
  feature 6c for furigana generation
- **KANJIDIC2 + KRADFILE** (EDRDG, CC BY-SA) - planned for feature 109,
  bundled locally for kanji keywords, readings and component parts.
- **LRCLIB** (`lrclib.net`) - feature 129. Free, no-key lyrics API with
  line-timed (LRC) lyrics, searched by track and artist. Fetched on demand,
  cached in `song_lyrics`, never bundled.
- **kara.moe** (Karaoke Mugen base) - feature 131. Public search
  (`kara.moe/api/karas/search?filter=`) and `.ass` downloads
  (`kara.moe/downloads/lyrics/<kid>.ass`), syllable-timed romaji, ODbL 1.0.
  Fetched on demand before LRCLIB, cached locally, never bundled.
- **Node `fs`** - reads the user-configured local media library and writes
  files downloaded by feature 8, and removes files feature 17 cleans up
- **Vitest** - added 2026-09-04 alongside feature 54. Run with
  `bun run test` from `nuxt-app/`. Two test files written for feature 48
  already existed and imported from `vitest`, but the runner had never been
  installed, so neither had ever run. The logic-test gate in
  `coding-standards.md` is on as a result: a build step adding in-scope
  logic ships a passing test in the same diff.

## Monetization

Non-profit. No monetization planned.

## UI/UX

- **Feature 65:** Study has a remembered Typed Answers toggle,
  off by default. Its online anime suggestions and submission control replace
  manual review controls while enabled. A saved answer reveals an energetic
  result panel and session score/combo, keeps the song available for listening,
  and waits for a separate Continue action. Ordinary manual review remains
  available when switched off.

**Current look (feature 62, 2026-09-14):** cute and moe first - soft,
playful, a little cartoony, read through a lo-fi gruvbox-inspired palette: a
warm charcoal-brown ground, cream text, and muted pastel accents (rose
primary, light sky blue secondary) in place of neon, with playful handwritten
Japanese-capable type (Yusei Magic display, Klee One body) and rounded
corners on panels and controls, full pills kept for buttons and badges. The
rail has no logo tile. Cute/moe takes priority over the Akihabara arcade
signage style feature 50 introduced. Every color a component uses comes from a
`main.css` token, including modal scrims, the player's veils and record, and
native form controls; keyboard focus shows one sky-blue ring everywhere.
Temi, the mascot (feature 63), appears on Home's hero, on `/study`'s
all-caught-up state and the empty `/cards` and `/decks` states, and as the
favicon, never on working surfaces. Feature 84 (2026-09-26) replaced Temi with Kai
and supersedes the paragraph above: a light Kai theme (default) on a
pink-and-cream ground and a dark theme retuning this gruvbox palette, chosen in
Settings > Appearance; Mochiy Pop One and Zen Maru Gothic type; 2px `--outline`
sticker borders; and Kai on the rail, Home's hero, the Study player and answer
feedback, and page empty, loading, and error states.

**Before 62a (feature 50):** Akihabara arcade signage - the same
otaku-culture reference, read through neon storefronts and game-centre
panels. Dark blue-black ground, sakura pink primary accent, cyan secondary;
tight radii on panels and controls, with full pills kept for buttons and
badges.

Unchanged by either: a persistent left rail navigates, and content sits in split panes using the
full window width instead of a centered single column. Past roughly 2560px
of viewport width, the main content column caps and centers itself instead
of continuing to stretch (feature 57) - full-bleed below that
width is unchanged; the cap only prevents unbounded dead space on
ultrawide/super-ultrawide monitors. On a phone (820px wide and below, feature
132) the rail becomes a bottom tab bar instead. Japanese text renders
as real, selectable DOM text (never baked into an image or video) so the
Migaku browser extension can attach to it. Theme tokens (colors, fonts,
radii) live in `nuxt-app/app/assets/css/main.css`.

**Feature 50's shipped state** (2026-09-03), whose token values feature 62a replaced on 2026-09-14:
tight radii, the blue-black ground, cyan `--accent-secondary`, RocknRoll One
+ Zen Kaku Gothic New, and the left rail replacing the earlier top nav bar
(`NavBar.vue` is now the rail - same component, restyled by 50a, not
renamed). The design reference is
`blueprint/reference/design_handoff_anisong_srs_redesign/Redesign.dc.html`;
token deltas actually shipped are in feature 50's entry. The one decision
left open by that feature's original scope note - which Study
fullscreen/ambient-overlay candidate, if any, should replace feature 31's
immersive mode - was answered by feature 53 with the `#2b` "Bottom bar"
candidate, which was then rolled back. `/study` has had no immersive or
expand mode since 2026-09-03; the mechanism survives only in
`CardPreviewModal`. Study is the rail plus player plus side info panel,
with no fullscreen surface.

Established conventions across every page/route built so far: `useFetch` for
the initial load (with explicit loading/error states, never just the happy
path), `$fetch` for mutations, scoped `<style>` blocks using `var(--token)`.
A list row whose only control is one button fires that action when the row
itself is clicked (shared `.row-clickable` class in `main.css`, the button
keeping `@click.stop`), and stops once the row has more than one action -
the `click-single-action-rows` fix (2026-09-14).
No dynamic route segments (`[id].ts`) exist anywhere yet - every route uses
query-string parameters (`/decks`' `?type=&id=`, `/cards`' `?q=`) or a
body-carried `id` for mutations, and that convention should continue rather
than mixing in a new one. A page reading a query param should handle both
first mount and a later same-route navigation (a `watch`, not just
`onMounted`), since the nav bar is on every page and can navigate a page to
itself with new params without remounting it.

Routes:

- `/listen` - feature 101's deck player, with feature 115-117 Mix controls
  and (feature 129b) a synced lyrics band.
  Feature 122 adds song search, Play now / Play next, and a
  temporary request queue that returns to the original deck; catalog
  playback does not import cards.
- `/` - done (feature 15). A launcher hub with links to Study, Cards, Decks,
  Stats, Settings - no live data, no dashboard stats, plus a persistent nav
  bar in a shared Nuxt layout, present on every page. Feature 50f (2026-09-03)
  replaced the five link cards with a real dashboard - global search +
  Add-card shortcut, a due-cards hero, a 30-day activity card, and
  weakest-decks + recently-added panels - and 50a restyled the nav bar into
  the persistent left rail. Feature 69 (2026-09-20) added a GitHub-style
  calendar heatmap of cards studied per day, additive next to the existing
  30-day activity card, defaulting to a single-month calendar highlight
  with a Month/Year toggle back to the full 53-week grid.
- `/settings` - done. Media library folder configuration, plus (feature 8) a
  default download folder picker shown once 2+ folders are configured, plus
  (feature 9) an "Import deck" form (source path -> created/skipped summary
  or per-entry errors) - this is where feature 9 resolved its own
  then-undecided placement question. Feature 41 added a stream-cache size
  control (MB input, default 1024) for the local disk cache of remote
  animethemes.moe clips. Feature 43 added a Playback mode control (Auto /
  Audio only) - the only place this setting can be changed, deliberately
  not exposed on `/study` itself. Feature 59 added an Auto Download toggle
  in the same Playback section, where feature 64a added the
  Clip source choice.
- `/cards` - done. Flashcard list/management, plus (feature 8) a per-source
  download action shown when a card has a remote reference and no local
  file yet. Feature 11 added a per-row "Preview" button opening a modal
  (playback + info, reused from `/study`'s components) - feature 16 later
  gave that modal an edit mode (song title, theme slot, artist, local
  paths). Feature 12 added an anime cover thumbnail per row (absent, not
  broken, when that anime has none). Feature 13b added a per-row "Decks"
  panel (checkbox per manual deck, toggling calls the assignment API
  immediately - no save step). Feature 17 made the existing Delete button
  also remove the card's now-unreferenced local file(s), with no added
  confirmation step. Feature 35a replaced numbered pagination with a search
  box (song/artist/anime title) plus scroll-triggered "load more." Feature
  49 extended that same search box into the app's one add-a-card surface:
  Anime, Song, and Artist add-candidate groups render below the local
  matches and run in parallel with them, folding in the whole capability
  of the now-deleted `/cards/new` page - see feature 49's entry above. It
  accepts one optional `?q=` param that seeds the search (49c), the only
  route param in the app besides `/decks`' existing `?type=&id=`.
  `/cards` has no separate "Add card" button: the search box itself is
  the add affordance, advertised by the hint line under the heading and
  by the empty state. Feature 61b's selection bar also carries a deck
  picker and "Add to deck" (`bulk-add-cards-to-deck` fix, 2026-09-14),
  backed by `POST /api/decks/cards` accepting `{ deckId, cardIds }`
  alongside `{ deckId, cardId }`. Feature 70a adds a
  toggle to filter the list to cards missing an AnimeThemes.moe match, and
  extends "Delete all N matching" to work from that toggle alone.
- `/decks` - done. Artist and Anime-Title deck groupings, list + detail, plus
  (feature 9) a per-deck export control and (feature 12) anime cover
  thumbnails on anime-type decks. Feature 13a added a third "Created" toggle
  for manual decks - create/rename/delete inline, real card counts and card
  list once 13b landed, with a per-card "Remove" action found only in the
  manual-deck detail view. The export block does not appear there;
  "Study this deck" does, since the `study-manual-deck` fix (2026-09-14).
  Both headers (the deck grid and a deck's detail view) group their search,
  the By title / By artist / Created tabs, and the Study button into one
  row centered in the top bar (`center-decks-header-controls` fix,
  2026-09-14). Feature 22 added a per-row "Preview" button to the detail
  card list (all three deck types), reusing `CardPreviewModal` unchanged.
  Feature 35b replaced the top-level list's numbered pagination with a
  per-tab search box plus scroll-triggered "load more"; feature 35c did the
  same for the detail card list inside a selected deck, and switched its
  five existing mutations (remove/edit/download/add-existing/add-new-anime)
  from refetching the current page to updating the loaded list in place (or
  reloading fresh for the two "add a card" flows), since infinite scroll has
  no single "current page" to refetch.
- `/study` - done. Video centered, title/artist info panel on the right,
  pass/fail (or left/right arrow) controls, EN/Romaji/JP+Furigana display
  toggles. `prototypes/study.html` was its original design reference
  (consumed; `prototypes/` no longer exists). Feature 10 added three more
  session-only toggles here (Hide Video `v`, Hide Info `i`, Start at random
  times), plus an `s` hotkey for play/pause - each hotkeyed button shows a
  hover tooltip naming its key (established convention: any hotkeyed button
  gets one, via a custom `<span class="tooltip">` rather than the native
  `title` attribute, which only triggers over a button's text glyphs in some
  browsers). Feature 14 added an ambient glow behind the player, sampled
  from the video via canvas rather than a second `<video>` element, to
  avoid double-loading remote animethemes.moe clips - `/study` only,
  gated on a real video frame showing (not audio-only, not Hide Video),
  covers the whole background, and is user-toggleable.
  `CardPreviewModal` (which reuses the same `StudyMediaPlayer` component)
  stays unaffected. Feature 21 added a persisted volume slider
  (`localStorage` key `gaqSrs:playerVolume`) inside `StudyMediaPlayer`
  itself, so `/study` and `CardPreviewModal` share the same volume level.
  Feature 23 added a separate, `/study`-only expand toggle (`allowExpand`
  prop, not passed from `CardPreviewModal`) that grows the player to fill
  the viewport - independent of Preview's own expand from feature 20.
  Feature 38 added the persisted Auto Reveal timer for Hide Info. Feature
  40 added a live "N cards left" counter for the active study scope next
  to the existing "Card N this session" counter. Feature 42 added a
  "Download video"/"Download audio" fallback action directly on the error
  state shown when a clip fails to load, reusing feature 8's per-card
  download action; `CardPreviewModal` (which reuses the same
  `StudyMediaPlayer`) gets this too. Feature 44 added the cover-image
  spinning record (plus its `c`/"Hide Cover" toggle) for any card with no
  video actually playing, and a same-build fix made `.player-frame` itself
  transparent under ambient mode so the glow shows through the space
  around the record (or a video's letterbox bars), not just outside the
  frame. Feature 45 added the glowing, cover-colored audio visualizer ring
  around that record plus a mouse-driven parallax tilt, both automatic
  whenever the record shows. Feature 46 replaced Auto Reveal's on/off
  toggle with a Video/Info/Both mode choice in its own settings popup,
  with several same-build fixes (decoupled from Hide Info, pausable with
  playback, stops on an early manual reveal, doesn't re-hide an
  already-revealed card, and - fixed after initial release - the countdown
  now actually renders in immersive mode, dead-centered and scaled to the
  frame, instead of never appearing there at all). Feature 51 added a
  "Previous" button + `P` hotkey that reopens the single most recently
  reviewed card, view-only, in `CardPreviewModal` with the live player
  paused; feature 52 added a session-log popup (📋 button + `L` hotkey,
  always visible in the header) listing every card reviewed this session,
  each row opening the same way "Previous" does - both share one
  `viewedHistoryEntry`/`openHistoryCard()` mechanism, render above the
  immersive layer (`--z-above-immersive`), and disable the live Pass/Fail
  hotkeys while open. Feature 53 replaced that immersive overlay with a
  clean video plus a bottom bar, then was rolled back; a follow-on fix
  removed `/study`'s immersive and expand modes outright. **`/study` has
  no fullscreen or immersive surface today** - it is the rail, the player,
  the side info panel, and the toggle strip. The `--z-immersive` token and
  `StudyMediaPlayer`'s expand mechanism remain in use by
  `CardPreviewModal` only.
- `/stats` - done. Overall pass rate plus a By Artist / By Title toggle,
  each row's guess rate. Feature 29 added a manual "Refresh" button and a
  destructive "Clear history" action (two-step inline confirm) that wipes
  `ReviewLog` only - `Card.box`/`Card.nextReviewAt` are untouched. Feature
  68 deepens this page into a sectioned analytics
  surface - collection health and forecast, retention by box and trends,
  an activity heatmap and records, and a leech list - all from data
  already stored.

## Deployment

Localhost-only - no remote hosting, no accounts, no multi-device sync. Two
ways to run it: the developer workflow, and (feature 48, done) a packaged
standalone executable.

- **App type**: Nuxt server (Nitro), run on the user's own machine
- **Build**: `bun run build` (see Commands in `AGENTS.md`)
- **Run**: `bun run preview` (production) or `bun run dev` (development) for
  the developer workflow; a per-OS/arch compiled executable
  (`nuxt-app/release/<target>/gaq-srs[.exe]`, built via `bun run package`)
  for the packaged build
- **Storage**: SQLite database at `nuxt-app/.data/gaq-srs.db` for the
  developer workflow (resolved in feature 1; gitignored, created and
  migrated automatically on first boot), or an OS-appropriate user-data
  directory for the packaged executable (feature 48a) - `%APPDATA%\gaq-srs`
  on Windows, `~/Library/Application Support/gaq-srs` on macOS,
  `~/.local/share/gaq-srs` on Linux (`GAQ_SRS_DATA_DIR`, overridable by
  hand in the developer workflow too) - since that build can't rely on a
  project-relative path. `MediaLibrarySettings` lives in that same DB and
  relocates with it. Either way, a "themes" folder is seeded next to the
  database as the default media library folder on first boot when none is
  configured yet.
- **Env vars**: `GAQ_SRS_DATA_DIR` (optional; packaged builds set it
  automatically)
- **Packaged build**: feature 48, done - a self-contained executable per
  OS/arch (Windows, macOS x64/arm64, Linux) built via `bun run package`
  (`nuxt-app/scripts/package.ts`), since `better-sqlite3`'s native addon
  rules out one universal binary. Unsigned - macOS Gatekeeper/Windows
  SmartScreen show a security warning on first run. Revisits the idea
  previously scoped as the now-retired feature 25, abandoned 2026-08-30
  before any code was written.
- **Updates**: feature 54, done - the packaged build checks the
  project's GitHub releases for a newer version on launch and links to the
  matching platform's zip, with the release notes shown in Settings > About
  (`direct-download-update-notice` fix). Feature 82 (done) lets it
  install that release on request, replacing its own files on a restart
  the user chooses; it never downloads or replaces itself unasked. The
  check failing changes nothing about how the app runs. Releases are published by hand from
  `bun run package`'s zipped output; there is no update channel or
  manifest beyond the GitHub releases list itself. `bun run package`
  refuses to build when `package.json`'s version disagrees with the
  version baked into `.output` or with a tag on `HEAD`, so a release
  cannot ship carrying a version it will not be published under.
- **Party mode (feature 86, done)**: a second packaged binary,
  `gaq-party`, built alongside the SRS and sharing its user-data directory.
  The one part of the app that listens beyond localhost: its display port
  binds to loopback only, its host control port binds to the LAN for a phone
  remote. That port requires the host password on every route, hashes it at
  rest, rate-limits login attempts, and only lets the password be first
  created from the machine itself. Feature 90a adds a LAN player port
  (`4003`, `GAQ_PARTY_PLAYER_PORT`) serving only the join and buzzer page,
  joined by name only (the room code was removed 2026-10-03), with no
  answer before the reveal. No port is meant for the internet.
- **Health check / domain**: not applicable (local-only)

## Notes

`nuxt-module/` was scaffolded during initial setup as a possible reusable
module, then removed once the plan confirmed this is a single local app.
`nuxt-app/` is the only package.
