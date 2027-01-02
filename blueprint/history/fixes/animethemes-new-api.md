# Follow AnimeThemes' new API

**Type:** Fix
**Status:** done 2027-01-01

- [x] AnimeThemes redesigned its public API some time after 2026-12-29, and every lookup the app made there
  failed. Shows still imported through AnisongDB, but without native titles, AnimeThemes links and matches, and
  song popularity, opening and ending lists, song versions and the AnimeThemes searches stopped working.
- [x] All lookups use the new API: shows, versions, series lists, artist, song and anime searches, and the
  playlist counts behind Song popularity.
- [x] AnimeThemes now lists insert songs as well, all under one slot. They are left out, since inserts come
  from AnisongDB.

**Verified:** all tests, every lookup run against the live site, and 224 songs of 47 shows compared with
answers saved before the change: same ids, slots, titles, artists, clips and page links.
