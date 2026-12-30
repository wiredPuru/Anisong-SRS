# 171. Own schedule per deck

**From build-plan:** feature 171
**Status:** verified
**Completed:** 2026-12-29

## Goal

Let one deck keep its own progress, so studying its songs elsewhere does not use up its new cards or move its due dates.

## Decisions

- Off by default, under the deck's gear, for one grading of the deck. Turning it on asks whether to start from the current progress or from zero.
- Turning it off goes back to the shared progress, which it never changed.
- Such a deck is left out of Study all, where the same song would come up twice, but still counts on Home and in the forecast.
- Each review records its schedule, so undo and the daily numbers stay with the right one.

- Added the same day: an "Own schedule" tag on such a deck in My decks and in Study, and the option in the gear in Study, since small text was easy to miss.

## Verification

- Unit tests; on a copy of the library, turning it on from zero gave 10 new cards and left other decks alone, and a pass and its undo changed only that deck's progress.
