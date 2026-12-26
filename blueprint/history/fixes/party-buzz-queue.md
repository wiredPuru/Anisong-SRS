# Fix: players can buzz while someone else is answering

**Type:** Fix
**Status:** verified
**Branch:** `fix/party-buzz-queue`

The first buzz used to take the button away from everyone else. `PartyBuzz` now
has `waiting`, the players who buzzed while someone was answering, in order.

- [x] Wrong hands the answer to the next in line. The song stays paused, and an
  expired auto-reveal timer waits, until the line is empty.
- [x] Correct, a reveal, a new song, or turning the buzzer off clears the line. A
  removed player leaves it. A player who was wrong cannot buzz again on that song.
- [x] Phones show their place in line; the display and host panel list who is next.

## Evidence

- Vitest: 3,207 pass. Production build passes (scratch copy).
- Three phones, the display and the host panel in a real browser: three buzzes,
  Wrong moved the second player up, and Correct ended the round.
