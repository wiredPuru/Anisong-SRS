# Rename and delete a deck from inside it

**Type:** Fix
**Status:** done 2027-01-01

- [x] Rename and Delete are gone from the tiles on the Decks page. They sit beside the deck's name once it
  is open (`DeckTitleControl.vue`), and Delete, which used to act on one click, now asks first and says
  what is lost.

**Verified:** tests, build, and renaming (including a name already taken), keeping and deleting a deck in a
browser, on desktop and phone widths.
