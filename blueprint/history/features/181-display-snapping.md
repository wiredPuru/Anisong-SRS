# 181. Better snapping on the display

**Type:** Feature
**Status:** verified 2026-12-31

**Goal:** pieces on the party display line up easily while arranging it (L).

- [x] The grid can be Fine (1% of the screen, the default), Medium (2.5%, as before) or Large (5%), remembered in that browser. The lines drawn match.
- [x] A dragged piece snaps by whichever of its edges or its center is nearest: to another piece's edges or center, the middle or edges of the screen within 8 pixels, and otherwise to the grid. The side bars that widen a piece snap too.
- [x] A line shows what it lined up with. Alt still places freely, and Snap can still be turned off.

**Verified:** tests, type check, `bun run build`, and real drags on a test party's display.
