# Queue says which songs are from a loot or team round

**Type:** Fix
**Status:** verified
**Completed:** 2026-12-28

## Changed

- Host queue items carry `specialRound` (`loot`, `team` or null). The queue rows, Now playing and Up next show "Loot round · Mika's card" or "Team round". It replaces the smaller "Mika's card" tag.
- Songs already played keep their tag, and so does a looted song whose player has left.
- With endless on, every waiting song of a round is listed, not just the next three.
- Host panel only: the display and phones are sent nothing new.

## Checked

Unit tests, and a looting round followed by a team event with four bots in a browser on a separate copy.
