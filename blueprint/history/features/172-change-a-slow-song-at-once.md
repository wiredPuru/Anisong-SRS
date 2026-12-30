# 172. Change a slow song at once

**From build-plan:** feature 172
**Status:** verified
**Completed:** 2026-12-29

## Goal

When a song is slow to load or download, change it straight away instead of waiting for it to finish or fail.

## Decisions

- Audio only and Switch source show as soon as a remote clip starts loading or downloading, and when one fails. Audio only cancels the video's download.
- Switch source looks the song up on the other site. If that site has nothing, does not answer, or the Clip source setting leaves it out, it moves to another of AMQ's three servers, which hold the same files, and says so.
- The switch is saved on the card. The kanji page offers Audio only, since it has no card to edit.
- A download used to stop after 30 seconds in all, which failed large videos. It now stops after 30 seconds with nothing arriving.
- A video that is playing and being saved is fetched once. Closing the page stops its download and removes the half file.

## Verification

- Unit tests; on a copy of the library with the first server held back, Switch source moved to the second within 2 seconds, and Audio only started within 4. Checked on desktop and phone.
