# 182. Phone view: join and grid

**Type:** Feature
**Status:** verified 2026-12-31

**Goal:** the host can play from the host panel, and watch every phone at once.

- [x] "Add a player" in Phone view joins someone by name, and that phone can be used right there. The server holds the seat, so it only works with the host's own login, on the host port, and survives a reload. Every other phone stays look-only.
- [x] One phone or a Grid. The grid shows everyone, or only the players picked, remembered in that browser. Shift+F (or "Open large") gives it the whole window. Grid phones ask for the game instead of holding a live connection each, since a browser allows only six to one address.
- [x] "Hide answers while I play" (remembered, on by default, only while the host has a player): the song info, the queue's song names and everyone's typed answers stay hidden until the reveal; songs still to come stay hidden throughout.

**Verified:** tests (4,030), type check, `bun run build`, and a test party: joining, buzzing and typing from Phone view, the grid with eight phones, answers hidden and shown.
