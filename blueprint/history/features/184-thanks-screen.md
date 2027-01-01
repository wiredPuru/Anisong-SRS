# 184. New "Thanks for playing" screen

**Type:** Feature
**Status:** verified 2026-12-31

**Goal:** a proper finale on the big screen (design A, picked by the user): one large scoreboard that fills in from last place to first.

- [x] Places fill in from last to first, slower for the top three. Ties land together. The winner lands last, larger and in gold, with a burst of confetti; nobody wins a game without a point.
- [x] Fun stats take turns along the bottom once the winner has landed. "Save screenshot" shows all of them, with every place filled in and no confetti.
- [x] From the second saved game on, each player's row shows their all-time points and sessions, and the fun stats add the all-time leader, the most regular player and the song played most.
- [x] Reduced motion shows the finished board at once. The board and the fun stats can be moved and resized like other pieces (L). Twenty players fit.

**Verified:** 4,049 tests, the build, no new type errors beyond the known Drizzle typing gap. On a test party's display: 5 and 20 players, ties, the confetti, the fun stats taking turns, all-time figures on a second game, arranging, and the saved picture.
