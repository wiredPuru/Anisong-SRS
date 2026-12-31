# Draw attention to the Study answer bar

**Type:** Fix
**Status:** verified

## The problem

With **After answer → Just the bar**, the video keeps playing and it's easy to miss the answer appearing below it.

## The fix

When the current card's answer goes from hidden to visible, briefly highlight the bar with the theme accent. Tint the answer block and mark its leading edge with the theme accent. Let the text rise 12px over 440ms. Hold the highlight for 720ms, then fade it out over 880ms. Keep the answer readable immediately and the player and controls stationary. With reduced motion, use only a brief static highlight.

## Build steps

- [x] Use the existing reveal transition in `StudySession.vue` to cue the bar only in `bar` mode. Done when each reveal gets one cue, with none on initial load, navigation to an already visible card, or grading an already revealed answer.

## Verify

- On Study, select **Just the bar** and enable Hide Info. Try click, keyboard, timed reveal and typed answers on successive cards. Check desktop and phone layouts.
- Check reduced motion and confirm the details flip and party-style answer card remain unchanged.

## Review

Implemented on `fix/study-answer-cue`. Reviewed after the visibility adjustment. All 3,984 tests and the production build passed. Playwright observed the cue on click, Enter, auto reveal and typed-answer reveal, with a static highlight at reduced motion. Grading, details and answer card showed no extra cue. The browser also reported hydration mismatches and furigana request failures in the test environment.

The first cue was too easy to miss in review. The revised highlight was visible in desktop and 390px browser screenshots. Reduced motion kept the text stationary and both highlights cleared after the reveal.
