# Fix: Study day starts at a set hour

**Status:** verified
**Date:** 2026-12-30

## What changed

Cards used to come back exactly 24, 72, ... hours after a review, while new cards and stats turned
over at midnight. Now everything runs on one study day that starts at an hour set in Settings > Study
pacing, 4 AM by default.

- `media_library_settings.day_start_hour` (migration `0072`), whole hours 0 to 23,
  `POST /api/media-library/day-start-hour`.
- `server/utils/dayStart.ts` holds the rules. A card is due when its date falls before the start of the
  next study day, so stored due dates did not change and a new hour applies at once.
- The same day is used by Study, Kanji Study, My decks, daily new cards, the forecast, streaks and the
  activity charts. The hour-of-day chart keeps clock time.
- Studying at 2 AM counts for the day before, so a one-day card is back from 4 AM that morning.

## Checks

3,948 tests, the build, and a browser check of Settings (desktop and phone), Home, Study, Stats and Cards.
