# 135. Party title card blur

**Type:** Feature
**Status:** built; not yet run against a real Claude scan

## What it does

Anime openings show their own title, song name and artist in the first
seconds, which gives a party round away. Before a song plays, the party server
takes two frames a second from the first 15 seconds of its video with `ffmpeg`,
sends them to the host computer's own Claude Code (`claude -p`, so the host's
subscription pays), and saves the areas Claude finds. The display blurs those
areas until the reveal.

This is not the earlier hand-drawn censor, which was removed on 2026-11-22.

> Changed 2026-12-25 by the `party-title-blur-whole-song` fix: the whole song is
> scanned, and a large or moving title blurs the whole picture.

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
