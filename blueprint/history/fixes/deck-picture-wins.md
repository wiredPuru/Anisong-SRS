# The deck's picture setting wins over a song's mark

**Type:** Fix
**Status:** done 2027-01-01

**Goal:** a deck set to the music player never shows a blurred picture because one of its songs is marked Audio first.

- [x] A deck in My decks that hides its picture always uses its own style. A card's Audio first mark
  counts on Study only when the deck shows its pictures and the anime is asked (`pictureStyleFor`).
  Study all follows the same rule; Listen is unchanged. Pressing R says when the mark is not used here.

**Verified:** tests, build, and Study in a browser with a marked song: a hidden deck plays the bars, a
shown deck and Study all pixelate it, and an artist-only deck shows the video.
