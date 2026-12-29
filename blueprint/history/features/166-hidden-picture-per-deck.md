# 166. Hidden picture per deck

**From build-plan:** feature 166
**Status:** verified
**Completed:** 2026-12-29

## Goal

Guess the anime with the picture blurred or otherwise hidden, while the same deck's artist or song name version still shows it, without marking any card.

## Decisions

- The setting belongs to a My decks entry, so each version of a deck has its own. It reuses the Audio first styles (125).
- A deck that learns the anime title hides the picture only on songs asking for the title. In an "Anime + artist" deck, a song due only for its artist shows the picture. A deck that never asks for the title hides it on every song, since that was chosen for it.
- A card's own Audio first mark and style win over the deck's.
- Same reveal rules as Audio first: the answer, Auto Reveal, or `V` shows the picture. Cover art is hidden as well, since it names the show.
- Study all does not use it. "Add as another version" starts with the picture shown.
- It sits under a gear on each deck, in My decks (with grading, new cards a day and Remove) and beside the deck's name in Study. As first shipped, a dropdown on the row and in the Display menu, it was hard to find.
- Changing it mid-session applies to the song on screen.

## Data / contracts

- Migration `0066`: nullable `my_deck.picture_style`; null shows the picture.
- `PATCH /api/my-decks` accepts `{ type, id, criterion, pictureStyle }`. `GET /api/my-decks` entries and `GET /api/study/next` carry `pictureStyle`.

## Also added

- The deck's name in Study's header opens its deck page in a new tab.

## Verification

- Unit tests, a production build, and a headless browser on a copy of the real library: random on a song asking for the anime, the picture shown on an artist-only song, `V`, the reveal, changing it mid-session, desktop and phone width.
