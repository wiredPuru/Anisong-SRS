# 169. Christmas theme

**From build-plan:** feature 169
**Status:** verified
**Completed:** 2026-12-29

## Goal

Give the main app the holiday look party mode has: snow, a string of lights, green plaid, candy-cane stripes and the same lettering.

## Decisions

- Settings > Appearance chooses between Christmas (the default) and Midnight, the black look the app had. The choice is saved in the browser.
- Panels are dark evergreen instead of party's cream, since most of the app's text sits straight on the page.
- Snow falls behind panels, never over them. The lights hang under the top bar only on pages with a gap there, and not on phones.
- Kai wears a Santa hat on the rail.
- The blurred last clip behind pages is left out in Christmas, so the plaid shows. The glow around a playing video stays.
- Party pages never take this theme; the display keeps the one picked on the host panel.
- The black and white values left inside Study's and Listen's components became variables, with Midnight's values unchanged.

## Verification

- Unit tests, a production build, contrast of every text color on every surface (4.9:1 or better), and screenshots of every page at desktop and phone size in both themes, plus the party pages.
