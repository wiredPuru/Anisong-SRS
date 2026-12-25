# Feature: Mobile layout

**From build-plan:** feature 132
**Status:** verified
**Built:** 2026-12-15, ad hoc in chat. The request began with `/featuere`, which
is not a command, so `/feature` never ran; this spec was written afterwards from
what was built, the way features 39 and 40 were recorded.

## Goal

Make the main app usable and clean on a phone, and stop an iPhone from taking a
playing video fullscreen. Party mode is out of scope. The phone layout applies
at the existing 820px breakpoint (feature 50h), so a narrow desktop window gets
it too; touch-only adjustments key off `hover: none` and `pointer: coarse`
instead of the width.

## Design reference

No mockup. The phone layout keeps the Kai look (feature 84) and its tokens, and
follows common phone conventions: a bottom tab bar, bottom sheets for pop-ups,
and one scrolling page instead of fitted panes. Before and after screenshots
were taken in an emulated iPhone 15 during the build and not kept.

## In scope

- **Breakpoints:** `max-width: 820px` (phone layout), `max-width: 640px`
  (pop-ups as bottom sheets), `(min-width: 821px) and (max-height: 560px)` (a
  phone on its side), and `hover: none` / `pointer: coarse` (touch).
- **Shell:** `viewport-fit=cover` and a `theme-color` in `nuxt.config.ts`; new
  `main.css` tokens `--tabbar-height`, `--tabbar-surface`, `--safe-bottom` and
  `--tabbar-space`, with `--rail-width` taking the left safe-area inset. At
  820px and below the rail becomes a bottom tab bar (Home, Study, Listen,
  Cards, Decks, and a More menu holding Kanji, Stats and Settings, with the
  update dot), opaque under ambient mode, and `.app-content` grows with its
  page (`100dvh` minimum) and pads itself clear of the bar.
- **Touch:** keyboard hints (`kbd`, `.key-hint`) hidden, 16px inputs so iPhone
  does not zoom on focus.
- **Player (`StudyMediaPlayer`):** `playsinline` and `webkit-playsinline`;
  pointer-event scrubbing; a tap wakes hidden controls; the volume slider hides
  where the browser ignores `volume` (a probe `<audio>` element); error and
  slow-load veils hide the controls and scroll on a phone.
- **Study and Listen:** compact header and toolbar, the Display menu as a fixed
  sheet, the details flip, a sticky Now playing bar, stale 600px clamps removed
  from the three answer suggestion lists, the result bar's buttons on one row,
  and the new-card limit popover hung from the header row so it stays on
  screen. On a short window both pages scroll so the picture takes nearly the
  window's height.
- **Cards and Decks:** `CardTable` rows become one text column (a 2-line title
  and the status chip); a chip strip and selection-bar strip in the header; the
  inspector opens as a fixed full-screen sheet with a Back button; Decks shows
  3 decks per row.
- **Home, Stats, Settings:** fitted to a phone; Stats' KPI row in 3 columns
  with wrapping chart headers; Settings' section rail becomes a sideways strip
  pinned to the top that scrolls the active section into view.
- **Pop-ups:** at 640px and below every `.backdrop > .panel` (not an expanded
  player) and the search panel opens as a bottom sheet. Browse by filters and
  Add cards from filters wrap their run progress, summary and Add in a
  `.sheet-footer` (`display: contents` on wider screens) pinned to the sheet's
  bottom. Preview's player drops its own card frame inside the sheet and takes
  its full width.
- **Desktop Cards header:** the side columns no longer shrink below their
  content, so the search box stops covering the title between about 820px and
  1320px of window width. 1440px and wider is unchanged.
- **Feature 125 bug:** `StudyPixelCanvas` moved after the `<audio
  v-else-if>` so a Pixelate audio-first card no longer plays its audio twice.

## Out of scope

- Party mode (`/party/**`, `components/party`).
- Any data, route, server, setting or stored-preference change.
- A native app: `project-plan.md` §9's "A mobile app" non-goal stands.
- Open findings F-14, F-15, F-17 and F-19, which this work does not touch.

## Build steps

Built ad hoc, so these record the areas as built rather than reviewed steps.

- [x] **Step 1 - Shell and tab bar** - viewport, tokens, `NavBar` tab bar and
  More menu, `default.vue` page scrolling, touch adjustments.
- [x] **Step 2 - Player** - inline playback, scrubbing, tap to wake, volume
  probe, veils, the feature 125 double-audio fix.
- [x] **Step 3 - Study and Listen** - header, toolbar, Display menu sheet,
  answer lists, result bar, Now playing bar, new-card popover.
- [x] **Step 4 - Cards and Decks** - table rows, header strips, inspector
  sheet, deck grid.
- [x] **Step 5 - Home, Stats, Settings** - phone layouts and the pinned
  Settings section strip.
- [x] **Step 6 - Pop-ups** - bottom sheets, pinned footers, Preview's player.
- [x] **Step 7 - Short windows and the desktop Cards header** - landscape
  scrolling on Study and Listen, the Cards header columns.

## Files / areas

- `nuxt-app/nuxt.config.ts` - viewport and theme colour
- `nuxt-app/app/assets/css/main.css` - tokens, tab-bar spacing, touch rules,
  bottom sheets
- `nuxt-app/app/layouts/default.vue` - page scrolling on a phone
- `nuxt-app/app/components/nav/NavBar.vue`, `NavSearch.vue` - tab bar, More
  menu, search panel
- `nuxt-app/app/components/study/StudyMediaPlayer.vue` - inline playback,
  touch controls, veils
- `nuxt-app/app/components/study/StudyAnswerControls.vue`,
  `StudyNowPlaying.vue`, `StudyQuizResult.vue`, `StudyDisplayMenu.vue`,
  `StudyTypedAnswer.vue`, `StudySongAnswer.vue`, `StudyArtistAnswer.vue` -
  Study controls and lists
- `nuxt-app/app/components/card/CardTable.vue`, `CardPreviewModal.vue`,
  `CardBrowseModal.vue` - rows, Preview's player, pinned footer
- `nuxt-app/app/components/deck/DeckFilterCardsModal.vue` - pinned footer
- `nuxt-app/app/components/stats/StatsActivityHeatmap.vue` - heatmap fit
- `nuxt-app/app/pages/index.vue`, `study/index.vue`, `listen/index.vue`,
  `cards/index.vue`, `decks/index.vue`, `stats/index.vue`, `settings.vue` -
  page layouts

## Data / contracts

None. No schema, route, API, setting or `localStorage` key changed.

## Testing

CSS and component behaviour only, with no new pure logic, so the test-scope
rule in `coding-standards.md` adds no unit test. Verified with browser evidence
instead. `bun run test` (225 files, 3060 tests) and `bun run build` both
passed, rerun just before archiving.

## Evidence

Driven with `playwright-cli` in an emulated iPhone 15 (393x659, touch) against
a dev server on a scratch copy of the database:

- Every page (Home, Study in each state, Listen, Kanji, Cards, Decks, Stats,
  Settings in all eight sections) fits the 393px width with no sideways
  overflow.
- The More menu opens above the bar and closes on navigation and on Escape.
- Preview's frame is 355px wide (was about 300px), its Expand button no longer
  sits under the sheet's close button, the video plays inline
  (`playsInline` true), and expanded mode covers the whole screen.
- Browse by filters keeps its footer at the sheet's bottom while the list loads
  more (38 shows, then 137). Add cards from filters' footer stays pinned;
  before, Add sat at the end of a 68,307px sheet.
- The new-card limit popover sits at x 12-312 (it ran off the right edge
  before) and closes on an outside tap.
- On its side (852x393), Study's picture went from 78x44 to 642x361 and
  Listen's from 48x27 to 642x361.
- At 852, 1024 and 1280px wide the Cards search box no longer covers the
  title; 1440 and 1920 are unchanged.
- At 1440x900 the pinned footers compute to `display: contents` and desktop
  layouts are unchanged.

Not checked on a real phone: whether iPhone needs a tap before a song plays
with sound, Listen's Mix crossfade on iPhone, real Safari's safe-area spacing
and pinned bars, and the Android keyboard opening when a typed-answer round
starts.

## Notes

- Side effect during testing: the scratch database copy had Auto Download on
  and pointed at the real library folder, so the test server downloaded
  `SoniAni SUPER SONICO THE ANIMATION - ED3 - Unknown Artist.webm` (and its
  `._` companion) there. No card in any database used it; it was deleted
  2026-12-15 with the user's approval.
- No `/audit` ran on this work and no finding was raised or resolved, so the
  ledger's open entries stay as they were.
