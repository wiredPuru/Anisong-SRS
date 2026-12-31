# 177. Enter picks the top match

**Type:** Feature
**Status:** done 2026-12-31

**Goal:** an optional setting for Typed Answers: Enter fills in the first suggestion without pressing an arrow key first. Off by default.

- [x] "Enter picks the top match" behind the gear beside Typed Answers, remembered in the browser.
- [x] Works in the anime, song and artist boxes; the first suggestion is highlighted while it is on. A second Enter submits.
- [x] While it is on, anime suggestions come most popular first (AniList's own order put Kaguya-hime above Kaguya-sama for "kaguya"). Off, and in `/cards` search, the order is unchanged. Offline suggestions always go by popularity.
- [x] A name typed in full submits as before, even when it is not the first suggestion. Esc closes the list and keeps the typed text.
- [x] Enter pressed while suggestions are still loading waits and picks, instead of submitting a blank.

**Verified:** tests, typecheck, `bun run build`, and a browser run on a copied library.
