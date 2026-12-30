# Fix: Option to stop Study opening the details by itself

**Type:** Fix
**Status:** verified

## The problem

Study flips the picture to the details card by itself on Reveal and after every graded answer. On a phone the card takes the whole page.
Some people do not want it.

## The fix

- A setting, "Open details after each answer", on by default, in Settings > Study pacing. Saved in the
  database (`media_library_settings.show_details_on_reveal`), so it applies on every device.
- Off: Reveal and grading stay on the picture, with the answer in the Now playing bar, and Study always
  opens on the picture. D, the Details button and Edit card still open it.
- Must not break: revealing, grading, undo, the typed result row. Listen never opens it by itself.

## Build steps

- [x] **1. Setting and Study.** Migration, getter and setter, route, Settings control, Study's
  automatic openings.
  *Done when:* with it off, Reveal, a manual grade, a typed answer and re-entering Study all stay on the
  picture and D still flips; with it on, nothing changed. Tests and build pass.

## Verify

On a copy of the database, at phone and desktop size.

Done 2026-12-30: 3,949 tests, the build, and a browser run at 390x844 and 1440x900 with the setting on and
off (Reveal, manual grade, typed answer, next song, D), plus the Settings switch surviving a reload.
