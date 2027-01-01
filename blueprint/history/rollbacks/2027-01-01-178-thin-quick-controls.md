# Rollback: Feature 178 - Thin quick controls and pinned section

**Type:** Rollback
**Status:** verified 2027-01-01
**Target archive:** `blueprint/history/features/178-thin-quick-controls.md`
**Target commit:** `37a3cf8`
**Reason:** the user could not see all their controls in one row, and asked for it to be taken back.

- [x] Quick controls wraps over as many lines as it needs, at its earlier size, and its height can be dragged again.
- [x] More options no longer starts with the Pinned section. Edit pins is unchanged.
- [x] Features 180 to 184, built after it, still work, the large view (Shift+C) included.

**Verified:** tests, type check, `bun run build`, and a test party in a browser.
