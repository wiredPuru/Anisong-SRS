# 183a. Save a session

**Type:** Feature
**Status:** verified 2026-12-31

**Goal:** a party game is not lost when the party server stops.

- [x] Reaching "Thanks for playing" saves the game by itself: its songs, everyone's score, who got what, and what it takes to play the songs again. Corrections made on that screen, and a game that carries on after it, update the same save.
- [x] "Save session" (queue header, More options, Shift+P) saves at any time.
- [x] A failed save never stops the game.

**Verified:** tests, type check (the one new line is the project's known Drizzle typing gap), `bun run build`, and a test party: saving by button, saving at the end, and a correction on the results screen updating the same save.
