# 180. Big panel view

**Type:** Feature
**Status:** verified 2026-12-31

**Goal:** the party host can blow one panel up to most of the screen, with a key or a double-click.

- [x] Shift+Q (queue), Shift+I (song info), Shift+S (scoreboard) and Shift+C (quick controls, now playing and effects together) open a large pop-up. The same key, Esc or a click outside closes it.
- [x] Double-clicking a panel's title or empty space does the same. Buttons, fields, links, rows and text never do, so two quick +1 clicks only score.
- [x] It is the same live panel, moved, so what was open or half typed stays. Hidden panels open too. Playback keys keep working. Opening another window closes it.
- [x] Queue and song info need a game. The keys are in the Shortcuts list.

**Verified:** tests, type check, `bun run build`, and a browser run in a test party at 1500px and 390px.
