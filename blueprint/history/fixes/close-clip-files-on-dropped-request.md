# Close clip files when a request is dropped

**Type:** Fix
**Status:** done 2027-01-01
**Fixes:** F-33

## The problem

Every time the browser drops a clip request (a seek, a skip, a card change), the app leaves that
file open until it restarts. Measured: 50 dropped requests left 50 files open, under Node and Bun.

- A long session can reach the computer's open-file limit, and then clips stop loading.
- A deleted clip keeps its disk space until a restart.

The cause is in `nuxt-app/server/utils/rangedFile.ts` (lines 36 and 67). It hands a file stream to
h3's `sendStream`, which on a dropped request only calls `stream.abort()`. A Node file stream has no
`abort`, so nothing closes it.

## The fix

Add one small helper in `rangedFile.ts` that opens the file and destroys the stream once the response
is over, and use it for both the whole-file and the byte-range reply.

- **Use `finished(event.node.res, ...)` from `node:stream`, not a plain `close` listener.** Some
  callers first wait for a clip to download, so the browser may already be gone when the file is
  opened. A `close` listener added then would never fire; `finished` still does.
- This one file serves every clip: library files, streamed clips, party clips and lobby music. No
  caller changes.

**Must not break:** full replies, seeking (206 with the right bytes and headers), and the 404 and 416
errors.

**Not included:** the wider byte-range tests and the path guard tests (F-22).

## Build steps

- [x] **1. Close the file with the response.** Add the helper, use it at both places, and add
  `rangedFile.test.ts`, which runs a real local HTTP server.
  **Done when** these tests pass, and the dropped-request ones fail without the fix:
  - a dropped whole-file request closes its file
  - a dropped byte-range request closes its file
  - a request already gone before the file is opened leaves nothing open
  - a whole-file and a byte-range request that finish still return exactly the right bytes, status and
    headers, and close their file

## Verify

- `bun run test` and `bun run build` pass.
- Against the built app under both Node and Bun, on a spare port with a temporary data folder:
  50 dropped clip requests leave no clip files open (`lsof`), where there were 50 before.
- In Study, a clip plays, seeks forward and back, and the next card's clip plays.

## Findings

### close-clip-files-on-dropped-request/F-21 [P2] closed - The 30s download and stream-cache timeout covers the whole body, so a slow or large clip always fails at 30 seconds

**File:** nuxt-app/server/utils/mediaDownload.ts:87 (also server/utils/streamCache.ts:78)
**Found:** 2026-09-26 by /audit (scope: full; lens: performance)
**Why it matters:** Both `fetch` calls pass `signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)` (30,000ms). That signal stays attached to the response body stream, so it aborts the body `reader.read()` loop too, not just the wait for headers. Any clip that takes more than 30s end to end is aborted and its partial file deleted. On the download path that shows "Download timed out."; on the stream-cache path the player gets a 502 for a clip that was actually still arriving. A 1080p OP/ED webm is commonly 30-80MB, which needs a sustained 8-21 Mbps to finish in 30s. Retrying cannot succeed either, because each attempt starts over. The comment at `StudyMediaPlayer.vue:221` already describes waiting "up to DOWNLOAD_TIMEOUT_MS" for the whole download. Confirmed from the code path; not measured against a real slow link.
**Suggested fix:** Split the budget: keep a short timeout for the response headers, then enforce an idle timeout between body chunks (reset on every `read()`), not a wall clock for the whole transfer. Keep it in the shared `mediaDownload.ts` so both callers get it.
**Resolution:** Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still open. `mediaDownload.ts:89` and `streamCache.ts:80` still pass `AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)` for the whole transfer. The new party host download route (`api/party/host/download.post.ts`) inherits it. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): closed. Both transfers now use `stallLimit(DOWNLOAD_TIMEOUT_MS)`, which restarts on every chunk, so only a transfer with nothing arriving for 30 seconds is stopped. Both files were reviewed and the repair added no new defect.
