# 186. Import a whole list

**Type:** Feature
**Status:** done 2027-01-01

**Goal:** add every song of an AniList or MyAnimeList list in one go, instead of opening each show, and choose which kinds of songs come in.

- [x] "Import list" on Cards and on Decks opens a window of its own. Every show on the list starts ticked; Tick all, Untick all and Only new shows change that, and Import all adds the songs.
- [x] Openings, Endings and Inserts in any mix. Ticking Inserts works even while inserts are off in Settings, in Browse by filters too.
- [x] Skip repeats (on): one card per song in each show, keeping the opening over the ending over the insert. The same song in two different shows is kept in both.
- [x] Skip other versions (on): TV ver., remixes and the like are left out when the show also has the normal one.
- [x] Progress with the show's name and a Stop button. Finished shows stay imported and lose their tick, so a second run only takes what is left.
- [x] Shows are looked up 50 at a time. When a song site is busy the run waits and tries the same show again, up to about 80 seconds, and only then makes do with the sites that answer.
- [x] Songs on a show still opens it to pick songs by hand.

**Verified:** 4,152 tests and the build. On a copy of the library: 143 new shows of a public 218-show list in about 4 seconds, 505 cards, no failures and no repeats; the 29 shows without songs are bonus episodes neither site lists songs for. Waiting and Stop with a site made slow and busy, picking by hand, and the window on desktop and phone.
