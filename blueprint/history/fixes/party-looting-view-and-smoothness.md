# Looting: see three times as much, and move smoothly

**Type:** Fix
**Status:** done 2027-01-01

**Goal:** players saw too little of the box, and on a computer the picture stuttered while walking.

**What was found**
- The host's Phone view only moved when the server said where the player was: 39 of 361 frames, in jumps of 30 pixels. It also fetched and redrew the whole map each time.
- A player's own screen recalculated the style of everything in the box on every frame, heavy on a slow computer.
- After a connection stall of over 1.5 seconds the server put the player back by up to 276 units in one jump.

**Done**
- [x] Players see 2,325,000 square units, up from 775,000. Cards, names and players shrink less than the ground does, so they stay readable on a phone.
- [x] Phone view glides between positions and keeps the map it has.
- [x] Only what moves is redrawn.
- [x] The server allows for 3 seconds of stalled connection, and any correction glides instead of jumping.

**Verified:** tests, type check, build, and a test party with 9 players. Phone view now moves on 297 of 361 frames, 2.3 pixels at most. Style work at a quarter of the processor speed fell from 1,863 to 337 ms over the same walk.
