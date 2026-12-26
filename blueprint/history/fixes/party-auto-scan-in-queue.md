# Fix: Auto-scan from the queue, blur hold, and an uncensored host view

**Type:** Fix
**Status:** verified

## The problem

Automatic title card scans (feature 135) could only be turned on deep in Settings >
Title cards, so the host scanned songs by hand. Nothing said whether a song was using
a saved scan or how old it was. Blurs also lifted about half a second too early, and
the host could not see the plain video to judge a blur.

## The fix

- [x] An "Auto-scan title cards" checkbox at the top of the queue, using the existing
  saved `censorSettings.auto`. Also a command bar entry that can be pinned.
- [x] The Up next box shows the song's scan status and a Scan titles / Scan again button.
- [x] Each scan carries `scannedAt` from `party_clip_censor`, shown as "scanned today" or
  a date. A saved scan is reused until the host scans again; a failed new scan keeps
  the old blurs. No migration.
- [x] A blur stays up 1 second past its box (`CENSOR_HOLD_SECONDS`), added when it is
  sent to the display, so saved scans get it too.
- [x] An "Uncensored view" in the current song panel: a silent plain copy of the video
  (`/api/party/host/clip`, behind the host login) kept in step with the display, with
  the blurred areas outlined. Hide is remembered in the browser; the cover returns.

## Evidence

- Vitest: 3,190 pass. Production build passes (scratch copy).
- Host page on a scratch server: a saved scan was reused with its date and no new scan;
  ticking the box scanned the next unscanned song by itself and saved both the result
  and the setting.
- Host and display side by side on Rosario + Vampire: in step to within 0.2s, both blurred
  at 18s and 21.3s and clear at 7s and 22.2s (the box ends at 21s).
