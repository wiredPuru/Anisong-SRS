# Fix: Preview title blurs before a song plays, and a blur that holds on Retina

**Type:** Fix
**Status:** verified

Taken from pull request #17, which overlapped with `party-title-blur-whole-song` and
`party-auto-scan-in-queue`. Its scanning, timing and migration were left out.

- [x] Preview in a queued song's menu, or clicking a blur's thumbnail, opens
  `PartyCensorPreview`: the clip with its blur or outlines, a scrubber, sound off at
  first, and Remove. The party screen is not affected. Served by
  `/api/party/host/censor-clip`, behind the host login. Uses the same 1 second hold as
  the display.
- [x] `PartyCensorArea` redraws a blurred area from a few averaged pixels instead of
  `backdrop-filter`, which could leave titles faintly readable on Retina screens. A
  whole-picture blur keeps twice the strength. Bubbles still use `backdrop-filter`.

## Evidence

- Vitest: 3,192 pass. Production build passes (scratch copy).
- Browser at 2x density on Rosario + Vampire: title unreadable in the preview and on the
  display, 60 frames a second; removing a blur and Esc work; the party did not start
  playing while previewing.
