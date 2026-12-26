# Fix: online party players never see the game

**Type:** Fix
**Status:** verified
**Branch:** `fix/party-player-polling`

**Problem:** a phone joining through a free Cloudflare quick tunnel
(`trycloudflare.com`) can join, but never sees the game. Those tunnels do not
deliver server-sent events, which is how the phone follows it.

**Fix:** when the stream stays silent for 2.5 seconds, the phone asks
`GET /api/party/player/state` once a second instead. Phones on the Wi-Fi keep
the stream.

- [x] State route; a polling phone counts as connected until 8 seconds after its
  last request; a kicked phone gets `410` so it can say why.
- [x] `usePartyPlayer` falls back to polling, and polls at once after a buzz, a
  pick, a rename, or coming back to the page.
- [x] Proved through a real quick tunnel, and the stream still used directly.

## Evidence

- Vitest: 3,198 pass. Production build passes (scratch copy).
- Through a real quick tunnel: join, buzz, score, reveal, next song, reload, kick
  and rejoin all work. A phone connecting directly stayed on the stream and never
  polled. A closed tab shows as disconnected within 10 seconds.
- Online players can see a change up to about a second late.
