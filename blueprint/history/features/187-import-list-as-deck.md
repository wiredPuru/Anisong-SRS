# 187. Import a list as a deck

**Type:** Feature
**Status:** done 2027-01-01

**Goal:** turn a whole AniList or MyAnimeList list into one deck to study, apart from the other decks.

- [x] "Import as a deck" in the import window makes a deck named after the list, such as "Yui's AniList", and adds it to My decks with the usual 5 new cards a day. On when the window is opened from Decks, off from Cards.
- [x] Songs already in the library join the deck and keep their progress.
- [x] Importing the same list again adds to the same deck, even if it was renamed. A deck taken out of My decks since then stays out of it.
- [x] A deck of that name the user made is never taken over; the new one gets a 2. Nothing is left behind when no songs came in.
- [x] The result says what went into the deck, with a link to open it.

**Verified:** 4,160 tests and the build. On a copy of the library: a 218-show list made a 917-card deck in 3 seconds with 687 new cards, all 3,064 older cards kept their box and streak, and a second import added nothing and made no second deck. Checked from Decks, from Cards, and in My decks.
