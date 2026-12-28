# Feature: Party looting mode - songs and bags

**From build-plan:** feature 158b
**Status:** verified

## Goal

The box fills with mystery cards, each a real song from the host's choices. Players find them, see the
title up close, and collect as many as they can carry before the time is up.

## In scope

- Card rules: spread out, reach, first come first served, a full bag swaps, a removed player's cards fall.
- Choosing songs: one random matching song per show, from the library or the online catalog.
- The setup (titles, carry, seconds, bonus, song choices), checked and saved.
- The round: preparing, ready, looting with a timer, over.
- Phone: cards, titles up close, Pick up, the bag, time left.
- Lab: a start button, and bots that collect.

## Out of scope

- The host's panel and the display's view (158c), the quiz and paying the bonus (158d).

## Build loop

One step at a time: build, check, checkpoint.

## Build steps

- [x] **Step 1 - card rules** - pure, in the box module. *Done when:* tests cover two players grabbing the
  same card, too far away, a full bag, a swap, a repeated request, and a removed player.
- [x] **Step 2 - songs and setup** - one song per show from the endless choices; setup checked and saved
  (migration 0060). *Done when:* tests show no show twice and broken clips passed over, and both the library
  and the online catalog fill a box for real.
- [x] **Step 3 - the round** - phases, timer, phone route with cards and bag. *Done when:* cards show only
  while looting, titles only up close, and the timer stops everyone.
- [x] **Step 4 - phone screen and lab** - *Done when:* in a browser a card is picked up by key and by tap, a
  full bag swaps, and bots collect too.

## Data / contracts

- `LootSetup { titles 5-200, carry 1-30, seconds 15-600, bonus 0-100, songs: EndlessPresetSettings }`,
  saved as JSON in `party_settings.loot`. Defaults 60, 5, 90, 1, all cards.
- `PartyLootStatus { phase, wanted, found, endsAt, seconds, carry, error }`, sent whole to the host only.
- Phone request gains `take?`, `drop?`; a repeat of either is harmless, so a lost answer can be asked again.
- Phone answer gains `cards` (with a title only when near), `bag`, `carry`, `msLeft`, `took`.
- Host route ops: `open` (with an optional setup), `start`, `finish`, `end`.

## Unhappy paths

- Fewer shows than asked: a smaller box, and the host is told. None: the box stays open with the reason.
- Closed or reopened while songs are being looked up: the late result is dropped.
- Offline or a provider down with an online choice: the reason is given, nothing crashes.

## Testing

- Vitest for card rules, song choosing and setup checks. Browser and lab evidence for the rest.

## Notes for the AI

- Players never learn what others hold: no counts, no owners, no titles from afar in the phone's answer.
