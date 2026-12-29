# 167. Music player on Listen

**From build-plan:** feature 167
**Status:** verified
**Completed:** 2026-12-29

## Goal

Party mode's music player and its sound-driven bars on the Listen page.

## Decisions

- One toggle, "Music player", in Listen's Display menu, remembered in the browser. In party mode the music player and the visualizer are the same thing, so there is one switch here too.
- It covers the video, the spinning record, or the Hide Video veil. It is a look, not a way to hide the answer, so a reveal leaves it on.
- Lyrics, the progress bar and the controls stay on top. A click on the bars plays and pauses.
- During a Mix crossfade each song drives its own bars.
- The clip's sound goes through Web Audio only once the audio context is running, since a blocked one would mute it. Until then the bars play a plain animation.

## Study (same day)

- Study has the same toggle, remembered on its own. The bars replace the picture or the blank hidden screen until the answer is out, Auto Reveal fires, or `V` is pressed, then the video returns, since seeing it is part of learning the answer.
- The ambient glow is off while the bars cover the picture, because its colors come from the video.
- If the picture is still hidden after the reveal (Hide Video), the bars stay in its place.

## Also fixed

- With no saved volume, the players read the missing value as 0 and started silent. They now start at full volume.

## Verification

- Unit tests, a production build, and a headless browser on a copy of the real library: bars following the sound, pausing, the next song, Hide Video, a Mix crossfade, the toggle surviving a reload, phone width.
