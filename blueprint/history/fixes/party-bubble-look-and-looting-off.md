# Fix: Change a random bubble look, and Looting turned off for now

**Type:** Fix
**Status:** verified

## The problem

- Random bubbles locked their sliders, so the host could not adjust the look a song got.
- A rolled look could be fast with huge circles or slow with tiny ones as often as not.
- Looting mode needs a rework and should not be offered until then.

## The fix

- The sliders start from what the song rolled and change that song only (`bubbleLook` command). The next
  song rolls its own, and the saved non-random look is untouched.
- `rollBubbles` ties size to speed on 3 of 4 rolls: fast circles small, slow ones big. The rest are any size.
- Looting's button is grayed out, and it is off in More options and Shift+P (`LOOTING_OFF`,
  `partyPalette.ts`). Its code stays; the party lab keeps its own button.

## Verify

Done 2026-12-30: party tests, the build, and a browser run of the host panel in a separate party lab. The
falling bubbles were not watched on the display. `deckSchedule.test.ts` has one test that also fails on
the code before this change.
