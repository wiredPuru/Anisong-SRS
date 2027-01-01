# Party host layout, buzzer locks and Looting back on

**Type:** Fix
**Status:** verified

## What changed

- Looting is back on, in a movable Game modes panel with Team event. Players can preview visible titles by hovering or tapping.
- Settings > Layout picks which host panels show; a hidden one can be opened once in a pop-up.
- Shift+G locks every buzzer for the song, and one player can be locked or unlocked. A wrong buzz now always locks for the whole song: the "locked for a number of seconds" option is gone, and wrong buzzes cost no points.
- The host can let a phone skip one song directly. Rules can have colored text. `V` clears effects on the current song only.
- The openings and endings list loads when the host asks for it. In AMQ mode it also loads by itself for the song on screen and the next few (`typingSeriesIds`, `loadTypingSeries`), since grading accepts a parent show's title and the number across the series.
- Shift+P jumps to an effect's control when the Effects panel is folded.

## Review

All 4,007 tests and the production build pass, with no new type errors. Checked in a test party: buzzer locks, direct skips, rule colors, kept effects, a full Looting round into its quiz, and hiding and reopening a panel. In AMQ mode, five sequels without a saved list graded the parent title and the series-wide number correctly, and with AMQ mode off nothing loaded.

Known: with AMQ mode off, the "15th overall" note on the reveal only appears once the host has opened the song's list.
