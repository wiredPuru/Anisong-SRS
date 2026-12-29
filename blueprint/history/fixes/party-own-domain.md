# Fix: Party online link on the host's own domain

**Type:** Fix
**Status:** verified
**Completed:** 2026-12-28

The online join link (feature 145) got a new trycloudflare.com address on every start. With a domain on Cloudflare it can now stay the same.

## What changed

- `party-domain.json` beside the database (`{ "hostname", "tunnel" }`, read once when the party server starts, `partyDomain.ts`) names the domain and its named Cloudflare tunnel. Without it nothing changes.
- Start then runs `cloudflared tunnel run` for that tunnel, always to the player port. A named tunnel does not report its address, so the one leading to the player port is taken to be the domain's.
- The host panel no longer says the next link will be different when there is a domain.
- A failed start now gives cloudflared's own message or its exit code when it logged no error line.

## Setup, once per computer

`cloudflared tunnel login`, `cloudflared tunnel create <name>`, `cloudflared tunnel route dns <name> <hostname>`, then the file above. The domain has to use Cloudflare's nameservers.

## Checked

Unit tests, and a separate copy over the internet: Start, joining as a player, live updates, the host page refused, and Stop. The first of six starts failed with no reason given; the cause was not found.
