# 185. Cleaner party host panel

**Type:** Feature
**Status:** verified 2027-01-01

**Goal:** a less cluttered host panel that is quicker to run a game from. Picked by the user after a mockup: option B, the scoreboard out of the way until it is wanted, with a way to put any panel back on screen.

**After trying it:** the user asked for it to be an alternative for now. Settings > Layout has Panel style: Classic (the panel as it was, the default) or Focused (everything below), remembered in that browser. Each style keeps its own pins and hidden panels. Classic's Up next box also shrank to two lines, with Effects, Scan titles and Reroll as buttons beside the song.

- [x] One bar along the bottom holds previous, play, skip, next, the timeline and the volume, with one large button for the most likely next step: Play, Reveal, Next song, Wrong, play on, and so on. It never moves, and ignores clicks for 0.6 seconds after it changes, so a double-click cannot do the next thing too.
- [x] What needs the host appears just above the bar: a buzz with its points buttons, a song that will not load, a team event step, the end of the game.
- [x] The scoreboard, effects and game modes start off screen and open in a pop-up. "Keep on screen" puts a panel back on the page, "Take off screen" removes it. An empty column folds away. Shift+S and the Scoreboard button open the scoreboard, and the bar still works under it.
- [x] The queue starts at the next song, with "Show played". The next song takes one row like the others, with Effects and Reroll as small buttons on it. Handles and Remove show on hover, and always on touch.
- [x] Quick controls are grouped and all visible. End game needs a second click.
- [x] Rare actions moved: a header Menu, "Song options" in song info, a player's own options, and Settings > Screen for clip source and automatic scans.
- [x] Panels hidden or pinned in an older layout carry over.

**Verified:** 4,070 tests, the build, no new type errors. On a test party at 1680, 1280 and 390 wide: buzz and points, double-click on Reveal, pop-up and both keep buttons, moving a panel into a folded column, resizing, a saved older layout, a team event from draw to winners, a YouTube video (Next question, jump buttons), End game and Keep playing.
