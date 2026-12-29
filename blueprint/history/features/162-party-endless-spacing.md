# 162. Party endless spacing

**From build-plan:** feature 162
**Status:** verified
**Completed:** 2026-12-28

## Goal

Endless playlists that feel well mixed over a whole evening, and from one party to the next.

## Decisions

- **Even mix:** difficulties and theme types follow their amounts closely instead of being rolled song by song.
- **Hard songs:** never two in a row while another difficulty is ticked. Hard alone and Random are not held to it, and a Hard share over half ends up at about half.
- **Series:** every season, movie and special counts as one. Once played, it sits out for 100 songs, then can come up again.
- **Across parties:** the last 100 endless songs are remembered after a restart. A song counts once it has really played.
- **Small pools:** when everything is waiting, the series that waited longest comes back, so music never stops.
- **Also:** artists 10 songs apart, and the show is picked before the song.
- **Auto effects:** "Random effect, muted" joins the choices by difficulty.

## Out of scope

- Adapting to how well the room is doing.
- Loot rounds and team events, which keep their own picks.

## Data / contracts

- Migration `0062`: `party_endless_play` (the last 100 plays) and `anime_relation` (each show's related AniList ids).
- `pickSpaced` and `pickEven` (`endlessSpacing.ts`) serve library and online picks alike.
- `PartyQueueItem.endlessTier` is server-only.
- AniList relations are asked 50 shows at a time. The library's are filled in once, in the background, about a minute for 1,000 shows. Titles decide when a lookup fails.

## Checked

- Unit tests; the full suite passes (3,803 tests).
- Simulated parties on a copy of the library, three in a row each way: online (60 songs each) and library (150 to 200). No two hard songs in a row, and in the final runs no series back within 100 songs, across parties included.
- In Chrome on a separate copy: the new effect choice saves, survives a reload, and is applied to the songs of the right shows.
