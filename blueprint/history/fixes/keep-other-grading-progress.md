# Keep a deck's other progress when one grading starts its own schedule

**Type:** Fix
**Status:** done 2027-01-01
**Fixes:** F-36

**Goal:** starting one version of a deck over never erases what another version of it has learned.

- [x] A deck can be in My decks once per grading, and those versions share the progress of every part
  they have in common. "From my progress so far" and "From zero" now leave out the parts another version
  with its own schedule is using (`partsInUse`); the rest start the way the user chose.
- [x] The schedule window names the parts that keep their progress. When that is all of them it only
  offers "Carry on with this deck's progress". A deck with one grading looks as before.

**Not included:** separate progress for each grading of a deck.

**Verified:** tests (three fail without the fix), build, and the window in My decks and in Study on a copy
of the library: starting title + artist from zero left the title's progress unchanged.
