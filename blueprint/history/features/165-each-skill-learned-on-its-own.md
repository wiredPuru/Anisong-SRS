# 165. Each skill learned on its own

**From build-plan:** feature 165
**Status:** verified
**Completed:** 2026-12-29

## Goal

Learn anime titles, song names, OP/ED numbers and artists one at a time, or mix them in one deck without starting over. A deck asking for titles and artists should ask a song only for what is still due.

## Decisions

- **One track per category.** Ticking several no longer makes a combined schedule (replaces 72). A deck asks for its categories; progress belongs to the card and the category, so "Artist" and "Anime + artist" versions of a deck share the artist's progress.
- **Both due on one song:** it plays once, asks for both, and marks each part by itself. Without Typed Answers, each part gets its own Missed / Got it, one after the other; a graded part can be clicked to grade it again before the last one is in.
- **Counts are things to learn, not songs.** The daily number is spread over everything the deck learns, and My decks shows the split.
- **OP/ED number can be learned alone.** The show's title is then on screen, since the number means nothing without it. Its answer box is typed, "ed2" for Ending 2.
- **Study all** still asks for anime titles only, now from every deck that includes them.
- **Bonus answers** (66) show only in a session on the anime title alone.
- Undo takes back the whole round. The session log says which part was missed.

## Data / contracts

- Migration `0065` moves each combined `card_track` row into its parts where it was further along (the title into `card`), then deletes it. Old `review_log` rows keep their combination, since which part was missed is not known; `/stats` still lists such a track.
- `GET /api/study/next`: the card carries `asks: { category, kind, box, streak }[]`, in place of `cardKind`.
- `POST /api/study/review` takes `{ cardId, results: { title: "pass", artist: "fail" } }` and returns `{ reviewLogIds }`; `POST /api/study/undo` takes `{ reviewLogIds }`, all or nothing.
- `GET /api/my-decks`: entries carry `dueBy: { category, due }[]`.
- `GradingCriterion` is any non-empty set of the four categories, so `slot` no longer needs `title`.

## Also fixed

- The right arrow gives up a typed round from inside an answer box, as the hint under it says. The boxes had been keeping the key to themselves.

## Verification

- Unit tests, a production build, and a headless browser on a copy of the real library: a song asked for the artist only, both parts by hand and typed with one right and one wrong, undo, OP/ED alone, the session log, `/stats`, phone width.
