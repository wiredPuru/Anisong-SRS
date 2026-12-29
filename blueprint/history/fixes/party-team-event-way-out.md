# Stuck on the winning team screen

**Type:** Fix
**Status:** verified
**Completed:** 2026-12-28

## Cause

The winners and the final scores of a team event wait for the host. The only button to move on was at the top of the scoreboard panel, while Next, Play and their keys did nothing.

## Changed

- A "Team event over" box in the playback controls, with "Add points to everyone" and then "Back to the game" (`teamEventStep`).
- On those two screens Next, Play, N and Space do the same.

## Checked

Unit tests, and two team events with Endless on in a browser on a separate copy: the button, N and Space each moved on, and the next Endless song played.
