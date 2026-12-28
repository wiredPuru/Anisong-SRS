# 159. Party random effects

**Status:** verified
**Completed:** 2026-12-28

Asked for in chat: a Random effect that works with "Keep for every song", a random bubble setup, and "Clear over" working for all effects.

## Decisions

- Random stays switched on for the song it picked for, so keeping it gives every song its own pick. Changing a strength on this song keeps Random on; turning Random off clears the effect.
- For the next song, picking an effect by hand replaces Random.
- A random bubble look varies speed, size, number and pulse, held to a range that neither shows the whole picture nor hides it all. The sliders show what the song got.
- Clear over ignored Bubbles, Music player and Mute, and counted from the start of the song, so an effect turned on late was already over. It now clears all of them (mute gets gradually louder) and counts from when the effect was turned on. Bubbles do not fade: they grow until they cover the picture (same-day fix).
- Effects set on a queue song follow the kept Clear over, since those chips have none of their own.
- A song with no video keeps the music player on screen, as there is nothing under it.

## Checked

Unit tests for the rolls, the fades and what is kept. In a browser, each of the five effects faded out over 5 seconds, and six songs in a row rolled their own effect.
