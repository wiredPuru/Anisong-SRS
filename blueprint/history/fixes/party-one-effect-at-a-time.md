# Party: one effect at a time

**Type:** Fix
**Status:** done 2027-01-01

**Goal:** switching effects replaces the one before instead of adding to it, in every kind of round.

- [x] Blur, pixelate, bubbles and the music player replace each other everywhere: keys, quick controls, the Effects panel, the queue and the effects kept for every song. Mute stays separate. Saved effects or presets that held several keep the one that covered the rest.
- [x] O is the key for bubbles, and Shift+O for the next song (Shift+V still works).
- [x] B, X, O, L and the arrows change the song now playing only, so the next song keeps its own effect. Before, B, X and the arrows also changed the effects kept for every song.
- [x] Bubbles and Music player have a button each in the quick controls, in place of Hide picture, which was either one. A saved Hide picture pin becomes both.

**Verified:** tests, types, build, and a test party: every key during a looting quiz on the music player, with the next songs still on it.
