# Next song effects are lost with Keep for every song

**Type:** Fix
**Status:** verified
**Completed:** 2026-12-28

## Cause

With Keep for every song on, a change made under Next song (Random, or any other effect) was only used for that one song. The song after went back to the older kept effects.

## Changed

- `applyPartyCommand`: a change for the next song also changes the kept effects, but only what the host changed, not an effect the next song gets by difficulty. A change to this song carries into the next one too.
- `once` on the `effects` command keeps a change to one song. The Shift letter keys send it.
- The Up next chips show the kept effects.
- Reset under Next song also turns Keep off, as it does under This song.

## Checked

Unit tests for the rules. In a browser on a separate copy: Random set under Next song with Keep on gave each of the next five songs an effect; Mute from the Up next chips stayed; Shift+B lasted one song; Reset cleared everything; with Keep off, Random lasted one song.
