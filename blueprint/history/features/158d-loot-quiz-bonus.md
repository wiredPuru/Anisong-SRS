# Feature: Party looting mode - quiz and own-card bonus

**From build-plan:** feature 158d
**Status:** verified

## Goal

The host starts a quiz made only of the collected songs, in random order. Whoever collected a song gets a
bonus by itself when they score on it, and everyone sees whose card it was at the reveal.

## In scope

- "Start the quiz" once the time is up: collected songs replace the queue, endless turns off, the box closes
  and the first song plays.
- An automatic "Own card" mark with the bonus from the setup.
- The owner's name: always for the host, at the reveal on the display and the phones.
- "Own card" in the score pops, the phones' points and song log, and the exported CSV.

## Out of scope

- Resetting scores at the start of the quiz (the host has Reset scores).
- Any change to the buzzer, typed answers, multiple choice or the points settings.

## Build loop

One step at a time: build, check, checkpoint.

## Build steps

- [x] **Step 1 - owner and bonus** - a queue item can carry its owner and bonus; the bonus is settled after each
  command. *Done when:* tests show it is paid once at the reveal, taken back with the points it came with, paid
  when the host moves on without a reveal, and kept through a clip swap and a return to the song.
- [x] **Step 2 - start the quiz** - `op: "quiz"` on `POST /api/party/host/loot` and the panel button. *Done
  when:* tests show only collected songs are played, each with its owner, and it is refused with none.
- [x] **Step 3 - who owns it** - names on the host panel, display and phones, the "Own card" tag and the CSV
  column. *Done when:* tests show the display and phones get no name before the reveal, and a full round works
  in the browser.

## Data / contracts

- `PartyQueueItem.loot?: { playerId, bonus }`, server only.
- `PartyMark` gains `"own"`. The host cannot give or take it by hand (`isPartyMark` refuses it).
- Host queue entries: `lootOwner: string | null`. Display and phone states: `lootOwner`, null before the reveal.

## Rules

- Scored on their own song means their net points on it, over every visit and without the bonus, are above 0.
- The bonus is flat: a stake does not multiply it. A bonus of 0 pays and marks nothing.
- Typing a score in or resetting the scores never pays or takes back a bonus.
- It is paid at the reveal, or as the game leaves the song unrevealed, so a point pop never gives the owner away.

## Unhappy paths

- Nobody collected anything: the button is off and the server answers 409.
- The owner was removed: no name, no bonus.
- A rerolled song is another song and belongs to nobody.

## Testing

- Vitest for the bonus, the quiz queue and what each view may show. Browser evidence for a whole round.
