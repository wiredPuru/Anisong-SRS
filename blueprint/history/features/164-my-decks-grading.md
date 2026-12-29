# 164. Grading per deck in My decks

**From build-plan:** feature 164
**Status:** verified
**Completed:** 2026-12-29

## Goal

Choose what a deck is graded on in Study, so the same deck can be there more than once with a different grading each time, and show new, learning and review counts during a session the way Anki does.

## Decisions

- **Grading belongs to the My decks entry**, not the deck. Any deck can be graded on any allowed combination, artist and anime decks included. This replaces the "Graded on" checkboxes on the Decks page (71b, 72b).
- **Variants:** a deck can be added once per grading. Each has its own new-cards number, counts and progress. "Change this deck" switches an entry, "Add as another version" keeps it and adds one.
- **Progress still belongs to the card and the grading.** Two decks with the same grading share it; changing a grading keeps the old progress.
- **A created deck's old grading** (`deck.grading_criterion`) is only the one it starts with when added.
- **Study all** still covers only entries graded on the anime title.
- **Counts:** `new + learning + review` sits above the grading buttons with the current card's kind underlined, and in the header while Typed Answers is on. Hidden for infinite practice cards.

## Data / contracts

- Migration `0064`: `my_deck.grading_criterion` (default `title`, copied from a created deck's own), unique on type, ref and grading.
- `/study?type=&id=&track=<criterion>` opens one variant. `POST`/`PATCH`/`DELETE /api/my-decks` name an entry by type, id and criterion; changing to a grading already there is a `409`.
- `GET /api/study/next` returns `dueCounts { new, learning, review }` and `cardKind` in place of `dueCount`.
- Deck tiles carry `studiedOn` (every grading) in place of `inMyDecks`, and add their due counts up.

## Verification

- Unit tests, and the API and a headless browser on a copy of the real library: adding, changing, clashing and removing variants, counts after a miss and an undo, Typed Answers, Decks page, phone width.
