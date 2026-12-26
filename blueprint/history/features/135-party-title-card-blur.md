# 135. Party title card blur

**Type:** Feature
**Status:** built; not yet run against a real Claude scan

## What it does

Anime openings show their own title, song name and artist in the first
seconds, which gives a party round away. Before a song plays, the party server
takes one frame a second from up to 90 seconds of its video with `ffmpeg`,
sends them to the host computer's own Claude Code (`claude -p`, so the host's
subscription pays), and saves the areas Claude finds. The display blurs those
areas until the reveal.

This is not the earlier hand-drawn censor, which was removed on 2026-11-22.

## Decisions

- **Ahead of time, not live.** A scan takes several seconds, so it cannot keep
  up with a playing clip. The current song and the next three are fetched and
  scanned, one scan at a time (`PARTY_READY_AHEAD`).
- **Off until turned on**, in Settings > Screen > Title cards, since it uses
  the host's Claude allowance. The switch, blur strength and model are saved.
- **Keyed by content.** `clipKeyOf` hashes the file size and first 256 KB, so a
  cached stream, its download and a card's copy share one scan, and a replaced
  file is scanned again. Saved in `party_clip_censor` (migration `0050`).
- **A box runs a full frame step past each end**, and grows by 2.5% a side,
  because the text may appear between two frames and Claude's boxes are close
  rather than exact.
- **Removing a box keeps the scan**, so the song is not scanned again on its
  own. Delete in Saved scans forgets it, and Scan again replaces it.
- **No tools for Claude.** It gets the frames, the song's names, and no tools,
  MCP servers or settings. API keys are dropped from its environment so the
  subscription is used.
- An unscanned song still plays; the queue's Titles badge says so.

## Where it lives

- `server/utils/partyCensorScan.ts` - prompt, reply parsing, frame merging (pure)
- `server/lib/censorScanner.ts` - runs `ffmpeg` and `claude`
- `server/utils/partyCensorRunner.ts` - what to scan and when
- `server/utils/partyCensorStore.ts` - saved scans
- `PartyCensorPanel.vue`, `PartyCensorReview.vue`, and the boxes in
  `PartyDisplayPlayer.vue`

The endless queue also lists the next three songs instead of one.

## Follow-up (2026-12-25)

Tested on three real openings. The scan went from the first 15 seconds at two
frames a second to 90 seconds at one, since Non Non Biyori Repeat's logo shows
at 20 to 32 seconds, and each time range now reaches a step and a half past the
frames it was seen in. `party_clip_censor.scanned_seconds` (migration `0051`)
makes shorter saved scans count as not scanned.

`PartyCensorArea.vue` redraws an area from a tiny copy of the picture in place
of `backdrop-filter`, which left titles faintly readable at Retina density.
`PartyCensorPreview.vue` plays a queued clip with its areas on the host panel
only, through `GET /api/party/host/censor-clip?index=&key=`.
