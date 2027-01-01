# AMQ mode: Enter takes the top suggestion

**Type:** Fix
**Status:** done 2026-12-31

**Goal:** typing "High" and pressing Enter should answer "HIGH CARD" and move on, with no arrow key.

- [x] The top suggestion is highlighted as soon as it arrives. Enter fills it in, saves it and moves to the next text box, or to Submit after the last one.
- [x] Enter pressed before the suggestions arrive waits for them. With none found, the typed text is kept.
- [x] Esc closes the list, so Enter keeps the typed text. Holding Enter down does not skip through the boxes.
- [x] Several artists: only the name being typed is filled in.

Reuses feature 177's `useEnterPicksTop`, always on here.

**Verified:** tests, type check, `bun run build`, and a test party in a browser.
