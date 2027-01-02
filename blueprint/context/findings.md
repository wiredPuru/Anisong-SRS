# Findings

> **Generated file.** The findings ledger: review findings raised by `/audit`
> against the work in progress, each with a durable ID, severity (P0-P3), and
> status. `/implement` marks repaired findings `fixed`, a later `/audit` pass
> moves them to `closed`, and `/complete` refuses to merge while any P0 or P1
> finding is `open` or `fixed`, then archives resolved findings with the work
> and resets this file.

### F-14 [P2] open - `bun run preview` does not boot; the documented command crashes before its listener starts

**File:** nuxt-app/server/utils/dataDir.ts:16 (via nuxt-app/scripts/preview.mjs)
**Found:** 2026-09-08 by /audit (scope: current; lens: security, re-verifying F-11)
**Why it matters:** Nuxt's `preview` CLI runs the built server with its process `cwd` set to `.output` (its own banner confirms this: "Working directory: .output"). `resolveMigrationsFolder()` (`server/db/dataDir.ts:13-16`) falls back to the relative path `"server/db/migrations"` when `GAQ_SRS_MIGRATIONS_DIR` is unset, and nothing sets that variable for this path - only the launcher (`launcher/index.ts:31-33`, for a compiled binary or `bun run launch`) does. From `.output`, that relative path resolves to a directory that does not exist, so `runMigrations` throws `Can't find meta/_journal.json file` and the process exits(1) before Nitro ever opens a listener. Reproduced twice: once via `bun run preview` (the new `scripts/preview.mjs` wrapper) and once via the raw `node_modules/.bin/nuxt preview` binary with no wrapper at all - both fail identically, and `git log -- nuxt-app/package.json` shows the `preview` script has pointed at plain `nuxt preview` since the project's second commit, so this is a pre-existing gap, not a regression from this session's F-11 changes. It does mean AGENTS.md's Commands entry ("Preview production build: `bun run preview` (binds to `127.0.0.1`)") describes a command that cannot currently reach the point where its binding would even matter, and it is the one place besides the packaged launcher where someone would manually verify a production build.
**Suggested fix:** Have `scripts/preview.mjs` set `GAQ_SRS_MIGRATIONS_DIR` (and ideally `GAQ_SRS_DATA_DIR`) to an absolute path before importing the CLI, the same way `launcher/index.ts` already does, so the preview path doesn't depend on `cwd`. Add a smoke check (even just to the manual `/try` guide) that `bun run preview` actually reaches "GAQ SRS is running at ...".
**Resolution:** Re-examined 2026-09-26 by /audit (scope: full): still open. `scripts/preview.mjs` sets only `NITRO_HOST`/`HOST`, and `resolveMigrationsFolder()` (`server/db/dataDir.ts:16`) still falls back to the relative `"server/db/migrations"`. Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still open. `scripts/preview.mjs` sets only `NITRO_HOST`/`HOST`. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open, reproduced in a scratch build: `scripts/preview.mjs` exits with status 1 before it listens, because `server/db/dataDir.ts:16` still falls back to a relative folder.

### F-15 [P2] open - Only `onError` is scoped to the active element; `markPlayable` is not, so a detached element can retract a real failure

**File:** nuxt-app/app/components/study/StudyMediaPlayer.vue:363 (guard) vs 375 (no guard)
**Found:** 2026-09-13 by /audit (scope: current; lens: quality)
**Why it matters:** Step 1 added the right guard to the failing path - `onError()` drops any event whose `target` is not `activeEl` - but the new healing path it introduced has no equivalent. `markPlayable()` is bound to `@canplay`, `@loadeddata` and `@playing` on both elements and clears the failure unconditionally, without checking which element fired. Vue's `v-if`/`v-else-if` means only one element is mounted at a time, but a *detached* element keeps its template listeners and can still fire a late `loadeddata`/`canplay` from a load that was in flight when Vue swapped it out. Sequence: a video card is still loading, the user picks "Use audio for this card", `mediaKind` flips and the `<video>` is detached mid-load, the `<audio>` mounts with a genuinely broken source and errors (veil up, `failedKind = "audio"`), and then the detached `<video>` finishes loading and fires `loadeddata` - `markPlayable()` runs and clears a failure that is still true, leaving no veil and nothing playing. `watch(mediaKind)` pauses both elements on the swap, but pausing does not stop an in-flight load. This is the same defect class the fix exists to close, left open on the opposite path.
**Suggested fix:** Give `markPlayable` the guard `onError` already has - take the event, ignore it when `event.target !== activeEl.value` - so both directions agree on which element is allowed to speak. `onSeeked`/`settleBuffering` bindings do not need it; only the ones that mutate the failure verdict do.
**Resolution:** Re-examined 2026-09-26 by /audit (scope: full): still open. `markPlayable()` (`StudyMediaPlayer.vue:399`) still clears the failure without checking which element fired, while `onError()` (line 386) checks `el !== activeEl.value`. Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still open. `markPlayable()` (`StudyMediaPlayer.vue:469`) still has no `activeEl` guard; `onError()` (line 454) does. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open. `markPlayable()` (`StudyMediaPlayer.vue:524`) has no `activeEl` guard; `onError()` (line 506) does.

### F-17 [P3] open - `onError` still infers the failed kind from `mediaKind`, which the spec asked it to stop doing

**File:** nuxt-app/app/components/study/StudyMediaPlayer.vue:370
**Found:** 2026-09-13 by /audit (scope: current; lens: quality)
**Why it matters:** The spec's own wording for this step is "Record which kind failed rather than inferring it from `mediaKind` at handler time", and the implementation does `const kind = mediaKind.value`. It is correct today only because `activeEl` is derived from `mediaKind`, so the guard immediately above it guarantees the two agree - the coupling the spec wanted removed is what makes the line safe. No current defect; it is a latent one if `activeEl` ever stops being a pure function of `mediaKind`.
**Suggested fix:** Derive it from the element that actually fired, which is already in hand: `const kind = el.tagName === "VIDEO" ? "video" : "audio"`. Same length, and it stops depending on a second source of truth.
**Resolution:** Re-examined 2026-09-26 by /audit (scope: full): still open, still `const kind = mediaKind.value` at `StudyMediaPlayer.vue:390`. Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still open, `const kind = mediaKind.value` at `StudyMediaPlayer.vue:460`. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open, `const kind = mediaKind.value` at `StudyMediaPlayer.vue:512`.

### F-19 [P2] open - LIKE wildcards in search text are not escaped, so `%` or `_` matches the whole library, including "Delete all matching"

**File:** nuxt-app/server/utils/cards.ts:93
**Found:** 2026-09-26 by /audit (scope: full; lens: quality)
**Why it matters:** `cardSearchCondition()` builds `%${trimmed}%` straight from user text, and `searchCards()` (line 88) and the deck searches (`server/utils/decks.ts:110,152,216`) do the same. A search for `%` becomes `%%%` and a search for `_` matches any non-empty title, so both return every card. `parseMatchingQuery()` (`server/utils/cardDelete.ts:28`) only rejects blank text, and `hasAnyCardsIdsFilter()`'s doc comment promises that `GET /api/cards/ids` "can never accidentally match the whole library". With `q=%` it does, and `/cards` then offers "Delete all N matching" over the full library. The count is shown and a confirm is required, so this is not silent, but the guard does not hold. Ordinary searches containing `%` or `_` (e.g. "100%") also return wrong matches.
**Suggested fix:** Add one `likeContains(text)` helper that escapes `\`, `%` and `_` and emits `LIKE ? ESCAPE '\'` (in Drizzle, a small `sql` template with an `escape` clause), use it at every `like()` site that takes user text, and unit-test it with `%`, `_`, and a backslash.
**Resolution:** Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still open. `cardSearchCondition` (`cards.ts:119`), `searchCards` (`cards.ts:104`) and `decks.ts:112,153,219` still build unescaped `%...%` patterns. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open, and newer searches repeat it: `cards.ts:118,136-140`, `decks.ts:124,166,230`, `localAnswerSearch.ts:36,48,61`, `partyLibrary.ts:91-93`.

### F-22 [P2] open - Security-relevant pure logic ships without tests: the library path guard, byte-range parsing, filename sanitizing, and deck card copy

**File:** nuxt-app/server/utils/mediaLibrary.ts:149 (also server/utils/rangedFile.ts:22, server/utils/mediaDownload.ts:10, server/utils/decks.ts:390)
**Found:** 2026-09-26 by /audit (scope: full; lens: tests)
**Why it matters:** The test gate has been on since feature 54, and the suite is large (74 files, 1143 tests, all passing), but no test imports `isPathWithinLibrary`, `serveRangedFile`'s range parser, or `sanitizeSegment`/`buildDownloadBaseName`, and nothing covers `copyCardsFromDecks` (feature 73, built after the gate was on). The first three are the only things between `/api/media?path=` and an arbitrary file read, and between remote metadata and the file name written to disk. Their edge cases are the kind a later refactor silently breaks: a sibling folder sharing a prefix (`/lib` vs `/lib2`), a `..`-prefixed file name, suffix ranges (`bytes=-500`), an end past EOF, and titles made only of stripped characters. `copyCardsFromDecks` computes `alreadyInDeck` by subtraction and has self-copy and missing-source paths that nothing asserts.
**Suggested fix:** Add `mediaLibrary.test.ts` cases for `isPathWithinLibrary` (inside, equal to root, sibling-prefix, `..` escape, relative input). Extract the range parse from `serveRangedFile` into a pure `parseByteRange(header, size)` and test it. Add `mediaDownload.test.ts` for `sanitizeSegment`/`buildDownloadBaseName`, and a `decks.test.ts` case for `copyCardsFromDecks` covering overlap with existing members, a missing source, and copying a deck into itself.
**Resolution:** Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still open. No test file imports `isPathWithinLibrary`, a range parser, `sanitizeSegment`, or `copyCardsFromDecks`. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open. No test imports `isPathWithinLibrary`, `serveRangedFile`, or `copyCardsFromDecks`. `sanitizeSegment` is now used by `libraryScan.test.ts`, but not tested on its own.

### F-23 [P3] open - Four route pages have grown to about 2000 lines each, mixing several features' state in one script block

**File:** nuxt-app/app/pages/stats/index.vue:1 (also app/pages/decks/index.vue, app/pages/study/index.vue, app/pages/cards/index.vue)
**Found:** 2026-09-26 by /audit (scope: full; lens: quality)
**Why it matters:** `stats` (2098 lines, 647 of script, about 565 of template), `decks` (2074, 785 script), `study` (2036, 1010 script), and `cards` (1914, 616 script) each own the state of many unrelated features. `study/index.vue` alone holds typed answers, scoring, Auto Reveal, filters, history, and session log wiring. `coding-standards.md` asks for "one job per component" and composables for reusable stateful logic. No defect today, but it is where features 79+ will land. Every change has to be read against a 1000-line script, and the recent feature/fix history keeps touching these files.
**Suggested fix:** Not a rewrite. When a feature next touches one of these pages, move one cohesive slice out with it: study's Auto Reveal and typed-answer round state into composables, and stats' self-contained sections (health, forecast, rhythm, trouble cards) into `components/stats/` the way `StatsActivityHeatmap.vue` already is.
**Resolution:** Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still open and growing: study 2350, stats 2181, decks 2083 lines; cards shrank to 1369. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open and growing: `StudySession.vue` 3026 lines (was `study/index.vue`, 2350), stats 2250, decks 2249, cards 1675. `PartyHostDashboard.vue` (1488) and `listen/index.vue` (1426) have joined them.

### F-24 [P2] open - With the display on the LAN, any device can pause the game or force a reveal through the display door's unauthenticated write routes

**File:** nuxt-app/server/api/party/display/position.post.ts:4
**Found:** 2026-10-10 by /audit (scope: path nuxt-app party mode; lens: all)
**Why it matters:** `launcher/party.ts:24-27` says the opt-in LAN display door "only reaches the display routes, and answers stay hidden until the host reveals them". That does not hold. `POST /api/party/display/position` and `POST /api/party/display/toggle-play` need no login, and the display stream hands every client the current song's token (`toDisplayState`, `item.token`). `parsePartyPosition` accepts any finite numbers, and `reportPartyPosition` (`partyStore.ts:499`) acts on them: `shouldRevealEarly` reveals once `duration - currentTime <= AUTO_REVEAL_LEAD_SECONDS`, `ended: true` reveals through `driveAutoAdvance`, and a large `elapsed` steps a lightning round. A player on the same Wi-Fi who knows the display port (`GAQ_PARTY_DISPLAY_LAN=1`) can therefore reveal the answer early, skip songs, or pause the game. The upcoming tokens in the same stream also open `/api/party/display/clip?t=` for songs that have not played. With the default loopback-only display none of this is reachable.
**Suggested fix:** When the display door is on the LAN, print a random per-run key in the display URL and require it on the two POST routes (and the stream). Or keep the display read-only on the LAN and let only a loopback display report positions. At minimum, correct the launcher comment and the AGENTS.md party-mode note.
**Resolution:** Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still open. No display key exists in `launcher/party.ts` or `api/party/display/position.post.ts`. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open. `position.post.ts` and `toggle-play.post.ts` need no login, `shot.post.ts` is now on the same door, and the comment at `launcher/party.ts:22` is unchanged. Only reachable with `GAQ_PARTY_DISPLAY_LAN=1`.

### F-25 [P3] open - A disconnected phone player's name can be claimed by anyone, taking their score and signing the original phone out

**File:** nuxt-app/server/utils/partyGame.ts:899
**Found:** 2026-10-10 by /audit (scope: path nuxt-app party mode; lens: all)
**Why it matters:** `planJoin` lets a join take over any player of the same name unless `match.phone && match.connected`. A phone's stream closes whenever its screen locks or Wi-Fi drops, so `connected` goes false and another person typing that name inherits the score. `revokeFor` (`partyPlayers.ts`) then deletes the original phone's session, which finds itself signed out with no reason shown. Reconnecting after a lost cookie is the point of the claim, so this is a trade-off, not an accident, but nothing limits it to the brief window or to host-added players.
**Suggested fix:** Allow the claim only for host-added players (`phone === false`), or for a phone player after a short disconnected grace period, and show the original phone why it was signed out. Feature 102b's IP ban will not cover this.
**Resolution:** Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open (`planJoin`, `partyGame.ts:1390`). The player page can now also be reached through the online join link (feature 145), so the person taking the name need not be in the room.

### F-26 [P3] open - An exhausted endless queue re-runs the library query on every position report

**File:** nuxt-app/server/utils/partyStore.ts:241
**Found:** 2026-10-10 by /audit (scope: path nuxt-app party mode; lens: all)
**Why it matters:** `commit` calls `topUpEndless` after every state change, and the display reports its position about once a second (`PartyDisplayPlayer.vue:26`, `reportPartyPosition` commits each one). When the endless scope has nothing new to offer (a small deck with every song already queued, `downloadedOnly` with few files, or every pick dropped by the clip settings), `pickEndlessBatch` returns nothing, `upcoming < ENDLESS_AHEAD` stays true, and the next report repeats `listEndlessCandidates`' full card/song/anime join, and `resolveQueue`'s `getCardsByIds` when ids come back but no clip survives. That is roughly one library-wide query per second for the rest of the game. Runtime cost was not measured, and SQLite on a small library makes it cheap, so this is a waste more than an outage.
**Suggested fix:** Remember that the last top-up added nothing and skip until the queue, scope, filters or settings change (or back off by a few seconds). Do not top up from a position report at all.
**Resolution:** Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open for library songs. `pickLibraryItems` can now run up to 20 rounds per call when clips are missing. The query itself is cheap (4 ms on a copy of the real library). The online version of this is worse and has its own entry, F-34.

### F-27 [P3] open - Catalog "add" uses one global last-search map, so overlapping searches can make Add silently load nothing

**File:** nuxt-app/server/utils/partyStore.ts:159
**Found:** 2026-10-10 by /audit (scope: path nuxt-app party mode; lens: all)
**Why it matters:** `rememberCatalogSearch` replaces `lastCatalogSearch` whenever any search finishes. `PartyQueueSearch.vue` drops stale responses on the client (`isCurrent()`), but the server keeps whichever request finished last. If the search for an earlier keystroke returns after the later one, the host sees the newer results while the server holds the older set, and `addCatalogSongs` finds none of the clicked ids and returns 0 with no error. Timing-dependent, from reading the code only (not reproduced).
**Suggested fix:** Merge each search into the map (bounded to a few hundred entries) instead of replacing it, or send the song fields with the add request and look nothing up.
**Resolution:** Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open. `rememberCatalogSearch` (`partyStore.ts:469`) still replaces the whole map. `rememberSetSongs` (`partySetLists.ts`) already merges into a bounded map, and can be copied.

### F-28 [P3] open - Party state logic is concentrated in a few very large functions and files

**File:** nuxt-app/server/utils/partyGame.ts:1072
**Found:** 2026-10-10 by /audit (scope: path nuxt-app party mode; lens: all)
**Why it matters:** `applyPartyCommand` is about 245 lines (1072-1319) and `parsePartyCommand` about 215 (575-789) inside a 1580-line file that also holds the types, the three view projections and the scoring. `coding-standards.md` asks for functions under 50 lines where possible. Every party feature since 86 has grown the same switch, which is why a 3000-line commit needed so little structure. Smaller items on the same theme: the JSDoc "The results screen: standings..." sits above `scoreRows` (line 1427) while `buildSummary` (line 1439) has none; `PartyNowPlaying.vue` (620 lines) and `PartyCensorPanel.vue` (555) carry several jobs each.
**Suggested fix:** Split by concern when next touching it: commands per area (scoring, queue, effects, censor, lightning) behind one dispatcher, and the three `to*State` projections into their own module. Move the misplaced doc comment.
**Resolution:** Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open and larger: `partyGame.ts` is 3036 lines (was 1580), `applyPartyCommand` about 400 (line 1988), `parsePartyCommand` about 270 (line 981), and `partyStore.ts` is 1588.

### F-29 [P3] open - The party store's timers and position-driven transitions have no tests

**File:** nuxt-app/server/utils/partyStore.ts:499
**Found:** 2026-10-10 by /audit (scope: path nuxt-app party mode; lens: tests)
**Why it matters:** The reducer is well covered (`partyGame.test.ts`, 110 cases, plus stakes, players, endless, lightning, access, doors). The glue that decides when things happen is not: `reportPartyPosition`'s token gate, `driveAutoAdvance`'s `endedToken` de-duplication and delayed Next, `scheduleTimer`'s stale-timer check, `topUpEndless`, and the pending censor lift. These are the paths behind "the song revealed or skipped on its own", which is exactly the class of issue reported in party mode. `servePartyClip` (token to local file or stream) is also untested. No skipped, focused, or placeholder tests were found in the party suite.
**Suggested fix:** Give the store a resettable state and an injected clock/timer (`vi.useFakeTimers()`) and test those few transitions, plus `servePartyClip` for an unknown token and a path outside the library.
**Resolution:** Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open. The only two test files that name `partyStore` replace it with a mock. F-34 and F-35 are both bugs in this untested code. A scratch test showed the store can be loaded with an in-memory database and a stubbed `fetch`.

### F-30 [P3] unverified - Party commits were never typechecked

**File:** nuxt-app/package.json
**Found:** 2026-10-10 by /audit (scope: path nuxt-app party mode; lens: all)
**Why it matters:** `nuxi typecheck` could not run because `vue-tsc` is not installed, and no Verify command exists. About 3000 lines of party TypeScript and Vue (commits `40b7c07`, `810757b`) rely on the 1963 passing Vitest cases and the build only. A type error would show up there only if the tests happen to touch it. No error was observed; this tracks the missing signal.
**Suggested fix:** Add `vue-tsc` and run `/ci` for a Verify command, then run the typecheck once over the party files.
**Resolution:** Re-examined 2026-10-17 by /audit (scope: full, partial; lens: all): still unverified. `bunx nuxi typecheck` exits 1 with "A type checker is required" because `vue-tsc` is not installed, so the recent party commits were also never typechecked. Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still unverified. No `tsc` or `vue-tsc` is installed.

### F-31 [P3] open - `USER_AGENT` is exported from two server utils, so Nitro's auto-import silently picks one

**File:** nuxt-app/server/utils/mediaDownload.ts:8 (also server/utils/version.ts:11)
**Found: 2026-10-17 by /audit (scope: full, partial; lens: all)
**Why it matters:** Both files export `USER_AGENT`, and every `nuxi` run warns "Duplicated imports "USER_AGENT", the one from .../mediaDownload.ts has been ignored and .../version.ts is used". The values are identical today, so nothing breaks, but any file that uses the auto-imported name rather than an explicit import gets `version.ts`'s copy. AniList, animethemes.moe, MAL and GitHub all reject requests without the header (features 3, 48, 54, 58), so if one copy is ever edited the two paths drift without a type error.
**Suggested fix:** Keep one `USER_AGENT` in a single module (for example `server/utils/userAgent.ts`) and import it from both files.
**Resolution:** Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): still open. `mediaDownload.ts:9` and `version.ts:11` both export it, and importers are split between the two.

### F-32 [P2] open - The party host's song download holds its request open for the whole download, behind a door with a 30s idle timeout

**File:** nuxt-app/server/api/party/host/download.post.ts:22
**Found: 2026-10-17 by /audit (scope: full, partial; lens: all)
**Why it matters:** Unlike `/api/cards/download`, which streams NDJSON progress, this route sends nothing until the file is saved. The control door's `Bun.serve` uses `idleTimeout: 30` (`launcher/party.ts:59`), and Bun closes a connection whose handler has not answered within that time. A download that takes close to or past 30 seconds can then show "Couldn't download that." on the host panel while the server still finishes and saves the file. Today F-21's 30s abort covers most of that window, so this matters once F-21 is fixed. Not reproduced: it needs a slow link.
**Suggested fix:** Stream progress lines as `/api/cards/download` does (which also keeps the connection active), or return at once and report completion through the host state stream.
**Resolution:** Re-examined 2027-01-01 by /audit (scope: full, partial; lens: all): confirmed and raised to P2. A door-like `Bun.serve` proxy with a 4 second idle limit closed a silent 9 second request at 4.0 seconds (ECONNRESET). Now that F-21 is fixed, a download may run well past 30 seconds. `artist-fill.post.ts` has the same problem: its Claude lookup may take 45 seconds.

### F-33 [P2] fixed - Every interrupted clip request leaves its file open until the app restarts

**File:** nuxt-app/server/utils/rangedFile.ts:36 (also line 67)
**Found:** 2027-01-01 by /audit (scope: full, partial; lens: all)
**Why it matters:** `serveRangedFile` returns `sendStream(event, createReadStream(...))`. When the browser drops the request, h3 1.15.11 only calls `stream.abort`, which a Node file stream does not have, so the file is never closed. Players drop requests on every seek, skip and card change, and this function serves every clip in Study, Listen, Preview and Party. Measured with 50 dropped requests: 50 files still open afterwards, under both Node and Bun, and garbage collection did not close them. A long session can reach the system's open-file limit, after which clips and other files fail to open. Until a restart, a deleted clip also keeps its disk space, and Windows may refuse to delete or replace it.
**Suggested fix:** Create the stream in one small helper that destroys it when the response closes (`event.node.res.once("close", () => stream.destroy())`), use it at both call sites, and test that a dropped request closes the file.
**Resolution:** Repaired 2027-01-01 on fix/close-clip-files-on-dropped-request: both replies go through `sendFile`, which destroys the file stream when the response is over, including when the request was gone before the file was opened. Against the built app, 50 dropped requests left 0 files open under Node and Bun (50 before). Covered by `rangedFile.test.ts`. Awaiting re-review by /audit.

### F-34 [P2] open - While AnisongDB is refusing requests, an online endless playlist asks it again about once a second

**File:** nuxt-app/server/utils/partyStore.ts:821
**Found:** 2027-01-01 by /audit (scope: full, partial; lens: all)
**Why it matters:** `reportPartyPosition` commits about once a second, every commit runs `topUpEndless`, and `topUpCatalog` swallows a failure without remembering it. An empty result that is not marked `noMatch` or `usedUp` retries the same way. Measured against the real store with AnisongDB stubbed to answer 429 with `retry-after: 60`: 20 position reports sent 20 more requests. This ignores the site's own wait time and could get the host blocked in the middle of a party. The host panel also says nothing about why no songs arrive.
**Suggested fix:** Keep a retry time after a failure or an empty result (the error's `retryAfterMs`, or 30 to 60 seconds), skip top-ups until then, and clear it when the endless settings change. Show the failure in the host's endless note.
**Resolution:**

### F-35 [P3] open - An online song with no AniList id cannot play when Clip source leaves out its site

**File:** nuxt-app/server/utils/partyStore.ts:235
**Found:** 2027-01-01 by /audit (scope: full, partial; lens: all)
**Why it matters:** The comment at line 170 promises that a song with no match at the other provider keeps its clip. `swapQueueSource` returns early when `aniListId` is undefined, before the `keepOnMiss` branch that sets `clipOverride`. The song is never fetched, the host sees no status for it, and `servePartyItemClip` answers 403 when it starts. Confirmed in a scratch test for an AnisongDB song without an AniList id and Clip source set to AnimeThemes only: no override, no status, and the clip not allowed. Few songs lack an AniList id, so this is rare.
**Suggested fix:** On that early return, when `keepOnMiss` is set, mark the item `clipOverride: true` and fetch its clip, as the "nothing found" branch does.
**Resolution:**

### F-36 [P2] fixed - Changing one grading's own schedule can erase the progress of the same deck's other grading

**File:** nuxt-app/server/utils/deckSchedule.ts:45
**Found:** 2027-01-01 by /audit (scope: full, partial; lens: all)
**Why it matters:** A deck can be in My decks once per grading, but its own progress is stored per deck and category (`scheduleKey` has no grading in it). `setDeckSchedule` with "copy" or "fresh" deletes every row for the categories in the chosen grading, including ones another entry is using. Confirmed in a scratch test: with a deck graded on the title at box 5 on its own schedule, choosing "From zero" on the same deck's title + artist entry deleted the box 5 row. The window only says it replaces "what this deck had on its own before", and nothing can undo it.
**Suggested fix:** Leave out categories that another entry of the same deck with its own schedule is using, or name that entry in the warning and ask first. Add a test with two gradings of one deck.
**Resolution:** Fixed 2027-01-01 (`keep-other-grading-progress`): `setDeckSchedule` leaves out the parts another own-schedule entry of the same deck uses, and the schedule window names them. Tests cover two gradings of one deck. Awaiting a re-review by /audit.

### F-37 [P3] open - The plan still says no party port is meant for the internet, but the online join link puts one there

**File:** blueprint/project-plan.md:320 (also blueprint/context/project-overview.md, Deployment)
**Found:** 2027-01-01 by /audit (scope: full, partial; lens: all)
**Why it matters:** Feature 145 publishes the player port through a Cloudflare tunnel, by the host's choice. Both planning documents still rule that out. Agents read the overview every session, so a later change to the player page could be made on the assumption that only the local network can reach it.
**Suggested fix:** Say that the player port may be published through the host's Cloudflare link, and that the display, host and internal ports may not.
**Resolution:**
