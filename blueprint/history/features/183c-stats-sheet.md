# 183c. Stats sheet

**Type:** Feature
**Status:** verified 2026-12-31

**Goal:** a spreadsheet of every saved game together, with values that can be corrected.

- [x] Past sessions has three tabs: Sessions, Players, Songs. Players lists sessions, points, average points a session and songs played; Songs lists how often each song has played and when it last did. Any column sorts.
- [x] Every number can be typed over, so earlier history can be added. What was typed is kept as a difference, so new games still add up on top. Clearing a cell goes back to what was counted.
- [x] Players are matched by name, ignoring capitals and spaces. Typing another name renames a player; typing a name already in the list asks first, then combines the two, in later games too. A combined name can be taken out again.
- [x] Saved sessions themselves are never changed.

**Verified:** 4,045 tests, the build, no new type errors beyond the known Drizzle typing gap. In a test party: numbers typed over and cleared, an average, a wrong entry, two players combined and taken apart, sorting, songs, and a phone-sized window.
