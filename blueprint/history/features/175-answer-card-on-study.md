# 175. Answer card on Study

**Type:** Feature
**Status:** done 2026-12-30

**Goal:** after an answer, Study can show party mode's reveal card over the video instead of turning to the details.
Design: https://claude.ai/artifact/3TLme4wjFcU4bJdSF2guXp

- [x] Settings > Study pacing: Full details (default), Answer card, Just the bar. Migration `0074` turns the old "off" into Just the bar.
- [x] The card is a wide strip (option A on the design page) styled by party's display themes, see-through, with "Match the app" as the default look.
- [x] Resizable by its top corners, limited to what fits the video, remembered per browser.
- [x] On a phone the card sits under the video, in the Now playing bar.
- [x] Shown once revealed or graded, manual or typed, until the next song; D still opens the details.

**Verified:** 3,962 tests, `bun run build`, and a browser run on a copied library at 2560x1300, 1440x900, 960x640, 390x844 and 360x640
(all four looks, resizing, typed answers, D, Next, the migration).
