# Party buzzer locks: two modes and two manual locks

**Type:** Fix
**Status:** verified

| What | When the player can buzz again |
|---|---|
| Default mode: one buzz per song, right or wrong | Next song |
| Timed mode: 1 to 120 seconds (Settings > Round > Buzzer) | When the wait runs out |
| Host locks one player, "1" on the scoreboard | Next song, or when unlocked |
| Host locks one player, "∞" on the scoreboard | Only when the host unlocks it |

- Timed mode was removed by the host layout work and is back, with the saved seconds kept.
- A right answer now uses up the buzz as well. Before, that player could buzz again on the same song.
- Reset buzzers and Shift+G leave an "∞" lock alone. It also outlasts End game, and ends when the party server restarts.
- YouTube videos keep their own wait, under Points.
