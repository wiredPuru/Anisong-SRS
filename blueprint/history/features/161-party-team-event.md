# 161. Party team event

**From build-plan:** feature 161
**Status:** verified
**Completed:** 2026-12-28

## Goal

A short event the host starts in the middle of a normal night. Everyone is put on a random team and plays a set number of songs from one category; then the normal game, usually Endless, carries on.

## Decisions

- **Players:** 2 are enough (one against one); 3 play two against one. From 4 up nobody is alone. Drawn: connected phones and players the host typed in. Anyone who connects or is added later goes to the smallest team.
- **Team sizes:** one player left over joins a team; two or more left over are a team of their own; always at least two teams.
- **Songs:** the source, deck, difficulty, popularity and OP/ED choice of Endless; the category replaces its genre, tag and year filters. The whole library when Endless is off. One song per show.
- **Surprise me:** isekai, romance, sports, mecha, music, school, horror, comedy, 1990s, 2000s, 2010s, 2020s, skipping any without enough songs. A category the host picks can be played with fewer.
- **Scoring:** the host gives every point. A right answer counts once for the team, whichever member is marked. More than one team can be given the same answer.
- **Wrong buzz:** locks out only that player, for the whole song, at no cost, whatever the settings say.
- **Main scores** stand still until the points are paid out at the end.
- **Off during an event:** multiple choice, AMQ typing, stakes, Show results.
- **Look:** plain and flat, thin dividing lines, few boxes, little helper text, colour only for teams.

## Out of scope

- Lightning rounds, stakes or betting, bonus points for winning.
- Setting up or running an event from a phone.

## Build steps

- [x] **Step 1 - Rules and scoring** - the event in the game state: its own team scores, giving and taking back points for a whole team, late joiners, moves, ending, paying out, and putting everything back. *Done when:* tests cover the scoring rules, taking back, ending early, ties, and Endless resuming.
- [x] **Step 2 - The draw and the songs** - drawing and reshuffling balanced teams, avoiding the last event's pairings, fun names, captains with about 15 seconds to name their team, colours, and finding the songs. *Done when:* tests cover uneven sizes, leftovers, repeats, names and Surprise me skipping a thin category.
- [x] **Step 3 - Host panel** - setup, moving people, renaming, Start, End early, and a scoreboard grouped by team. *Done when:* an event can be run from the host page in a browser.
- [x] **Step 4 - TV and phones** - intro shuffle, team scores with "Song 4 of 10", naming on the captain's phone, winners, and "12 + 8 = 20". *Done when:* each screen is seen in a browser with phones joined.
- [x] **Step 5 - Whole evening** - Endless before and after, a late joiner, ending early, and a reload of each screen, on a separate copy. *Done when:* all tests pass and the run is seen in a browser.

## Data / contracts

- `PartyGameState.teamEvent: PartyTeamEvent | null` (`server/utils/partyTeamEvent.ts`). Phases: `intro`, `playing`, `winner`, `scores`.
- While it runs, `scoreboard.teams` and `teamId` are the event's; the host's own teams wait in `teamEvent.before`.
- `teamEvent.awards` holds each point with the members it counted for. Team scores and what each player earned come from it.
- `PartyQueueItem.teamEvent` is the event's id. Its songs sit right after the current one, ahead of what was waiting, so Endless is never turned off.
- Commands: `teamEvent` (`end`, `continue`), `score` op `teamRename`; internal `teamEventOpen`, `teamEventBegin`.
- In memory only; no migration.

## Testing

Vitest for the draw, scoring, ending and song choice. Screens in Chrome on the party lab.

## As built

- Host: "Team event" beside Looting (also More options and Shift+P) opens the setup. While an event is open its panel takes the scoreboard's place, with points given per team.
- The current song is answered and left when an event starts; afterwards the queue goes on with the next song that was waiting.
- Buzzer mode, Show scoreboard, Multiple choice, AMQ mode and End game are off during an event, and the transport is off during the draw, the winners and the final scores.
- Moving someone to another team keeps what they had already earned.

## Checked

Unit tests for the draw, songs, scoring, taking points back, late joiners, ending early, ties and Endless resuming; the full suite passes (3,767 tests). In Chrome on a separate copy, with five phones: the draw and naming, a wrong buzz passing to the next in line, both teams scoring one song, a point taken back, moving a player, reloading the display, host and a phone, ending early, a tie, a late joiner, "12 + 3 = 15", and Endless carrying on with its next song.
