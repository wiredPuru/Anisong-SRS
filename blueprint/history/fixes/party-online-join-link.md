# Fix: party join link on screen, and score pops that never overlap

**Type:** Fix
**Status:** verified
**Branch:** `fix/party-online-join-link`

- [x] **Join link.** `server/lib/quickTunnel.ts` asks cloudflared's local status
  ports (20241-20245) for a quick tunnel that leads to the player port. The party
  store checks every 5 seconds while a screen is open. The host's top bar shows
  the link, and the waiting screen shows it in place of the network addresses,
  which come back when the tunnel stops.
- [x] **Click to copy** (`PartyCopyLink.vue`) on the host panel and the display.
- [x] **Score pops** are smaller, and each takes one of 20 places
  (`partyPopSlots.ts`), as many as the scoreboard holds players.

## Evidence

- Vitest: 3,203 pass. Production build passes.
- Real tunnel: the link appeared, copied from both screens, and went away once the
  tunnel stopped.
- Real display: no overlaps among 4 and 20 pops at 1280x720, or 8 at 400x760.
