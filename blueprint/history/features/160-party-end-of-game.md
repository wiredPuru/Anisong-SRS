# 160. Party end of the game

**Status:** verified
**Completed:** 2026-12-28

Asked for in chat: results and End game as one step that stays put until a new game, a screenshot of the display, and a thank-you on phones with the song list to export.

## Decisions

- Ending answers the song on screen, so typed answers are scored and nothing hidden is left. The song plays out under the results and pauses at its end.
- The results stay until New game. Keep playing goes back to the game; Next, Previous and picking a queue song also do.
- The browser's own screen capture asks for permission every time and needs a click on the display, so the display draws itself from a copy of its page instead: styles, fonts, pictures and the current video frame are written into one drawing. Score pops, buttons and motion are left out.
- The first display to answer is the one pictured. With none open, the host is told after 15 seconds.
- Phones show a place only when someone has a point. A team member sees the team's place.
- Scores carry over into a new game, as before; Reset scores starts them over.

## Checked

Unit tests for ending, phones and the picture hand-over. In a browser: the song played out and paused, results stayed, the saved picture matched the screen, and the phone saved its list. Checked in Chrome only; Safari may refuse to make the picture, which the host panel then says.
