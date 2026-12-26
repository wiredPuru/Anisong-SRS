# Fix: Party title blur covers the whole song

**Type:** Fix
**Status:** verified

## The problem

Feature 135 scanned only the first 15 seconds of a video and blurred still
boxes. In Rosario + Vampire OP1 the logo slides in at 12.5s, stays until 21s and
returns at 44s, so most of it was shown.

## The fix

- [x] The whole song is scanned (capped at 5 minutes), in groups of 60 frames, two
  groups at a time. Frames are 512px wide instead of 768: same results, about 40%
  fewer tokens.
- [x] A title that moves, or covers 15% or more of the picture, blurs the whole
  picture while it shows, at twice the set strength. Small still text keeps its box.
- [x] The prompt also asks for titles on props, story title cards, and lyrics that
  show the song's name.
- [x] `party_clip_censor.scan_version` (migration `0051`): scans from before this fix
  count as not scanned.
- [x] The Title cards panel and the box list say what is blurred.

## Evidence

- Vitest: 3,182 pass. Production build passes (scratch copy).
- Live Sonnet scans, checked against the frames: Rosario + Vampire (12-21s and
  43.5-46s), Aoi Bungaku (0-3.5s and 52.5-58s), Mao-chan (1.5-9.5s). About 55-65K
  tokens and 8-15 seconds each. Haiku marked scenes with no title on two clips.
- Real display at 1280x720: Rosario clear at 11s and 49s, fully blurred at 14s, 18s
  and 46s. An old saved scan shows as not scanned.
