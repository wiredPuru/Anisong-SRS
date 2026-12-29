# Clear over is lost with Keep for every song

**Type:** Fix
**Status:** verified
**Completed:** 2026-12-28

## Causes

- The host page updates while a song plays, and each update put the old number back in a box being typed in. A slowly typed 45 was saved as 20.
- Changing the seconds partway through a song saved the effect as weak as it had faded to, so Keep kept the weak one.
- A next song with effects by difficulty showed Clear over as off, and changing its effects then turned it off.
- Kept effects were only in memory, so a restart lost them.

## Changed

- `PartyNumberInput.vue` keeps what is being typed. The host panel's number boxes for effects, points, buzzer lock, song part, looting, difficulty amounts and the video copy use it.
- `changeEffects`: a new number of seconds starts the clear over from full strength.
- `withKeptClear` (`partyNextEffects.ts`) gives the next song's own effects the kept Clear over, as the server does.
- `party_settings.kept_effects` (migration `0061`) saves the kept effects. Turning Keep off clears it.

## Checked

Unit tests for the rules. In Chrome on a separate copy: 45 typed slowly stayed 45 and the next song used it. On a scratch party server, kept effects came back after a restart, and stayed off after being turned off.
