# 170. Openings and endings on Study and Listen

**From build-plan:** feature 170
**Status:** verified
**Completed:** 2026-12-29

## Goal

See every opening and ending of a song's series while studying or listening, as party mode does, and open, add or download any of them from there.

## Decisions

- A scrollable section in Details, and a popup on H (rebindable). On Study both stay hidden until the answer is shown.
- Each show's finished list is saved in the library's own database and used first. It is refreshed in the background after 30 days, or after 6 hours if a site did not answer. An incomplete answer never replaces a better list. Offline uses the saved one.
- Clicking a row plays it in place. The page's own song pauses and carries on afterwards, Mix included.
- A song not in the library can be added, with or without downloading it; one already there can be downloaded.
- The sites sometimes number songs differently. When another library song already holds that number, adding is refused rather than replacing it.

## Verification

- Unit tests for the saved lists, matching rows to the library, adding, and the preview; a headless browser on a copy of the library, on desktop and phone.
