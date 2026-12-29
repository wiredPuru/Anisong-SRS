# 163. My decks

**From build-plan:** feature 163
**Status:** verified
**Completed:** 2026-12-28

## Goal

Study starts empty and only covers the decks the user chose, with new, learning and review counts for each at a glance.

## Decisions

- **Only My decks count as due**, everywhere: Study, Home, deck tiles and the `/stats` forecast. The rest of the library waits.
- **Any deck can join:** an artist, an anime or a created deck. An artist or anime always covers all of its cards, songs added later too.
- **New cards a day** is a number per deck in My decks, 5 when added. It replaces 137's number, which only created decks had.
- **Counts:** New is what today's number still allows, Learning is a seen card in box 1, Review is a due card in box 2 or up.
- **Study all** covers My decks graded on the anime title. A card in two of them counts once. A deck with its own grading is studied by opening it, and Home adds it to the total.
- **Removing a deck** keeps its cards and their progress.
- Listen, Party and Kanji Study are unchanged.

## Data / contracts

- Migration `0063`: `my_deck` (`type`, `ref_id`, `new_cards_per_day`, one row per deck). `deck.new_cards_per_day` stays in the table, unused.
- `GET`/`POST`/`PATCH`/`DELETE /api/my-decks` (`server/utils/myDecks.ts`). `/api/decks/new-cards` is gone.
- `studyMembers` in `cards.ts` turns the "all" scope into My decks; `scopeFilter` still means the whole library for Listen and Party.
- `/study` is the overview (`StudyMyDecks.vue`), `/study?type=...` a session (`StudySession.vue`). A deck outside My decks serves nothing and offers to be added.

## Verification

- Unit tests for the counts, the Study all union, removal and bad input.
- Headless browser on a copy of the real library: empty state, adding all three kinds, changing the number, grading a card, removing, Decks, Home, Settings, Listen, and phone width.

## Fresh start

Run once on the owner's library at their request, after a backup: every card back to new, separate grading tracks and review history cleared, new-cards numbers at 0. Cards, decks, notes, files, marks and Kanji Study were kept.
