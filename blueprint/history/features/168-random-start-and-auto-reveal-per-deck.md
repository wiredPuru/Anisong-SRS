# 168. Random start and Auto reveal per deck

**From build-plan:** feature 168
**Status:** verified
**Completed:** 2026-12-29

## Goal

Set Random start and Auto reveal once for a deck, beside its picture setting, instead of each time while studying.

## Decisions

- Both sit under the deck's gear, in My decks and in Study's header, and belong to one version (grading) of the deck.
- Study's Display menu still has both. In a deck it changes the deck's saved setting, so the two places never disagree.
- Auto reveal was already remembered in the browser. A deck keeps using that until one is chosen for it, so nothing changed for decks already added.
- Study all has no deck to save to: Auto reveal stays in the browser and Random start lasts for the visit, as before.
- Turning Auto reveal off no longer un-hides the song details, since they start hidden with or without a timer. Otherwise moving to a deck with it off would show the answers.
- A gear low on the page scrolls its panel into view.

## Verification

- Unit tests for saving and checking the settings, a production build, and a headless browser on a copy of the real library: setting both from the gear, the countdown and random start in a session, changing them from the Display menu, a reload, and other versions of the deck left alone.
