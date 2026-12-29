<p align="center">
  <img src="docs/banner.webp" width="560" alt="Guess the Anime! Kai, the GAQ SRS mascot, winking and pointing in bunny-eared headphones">
</p>

# GAQ SRS

Spaced-repetition flashcards for anime openings, endings and insert songs, made
for [Anime Music Quiz](https://animemusicquiz.com) practice. A song plays, you
guess it, and it comes back sooner or later depending on how you did.

It runs on your own computer, with no account.

## Study

Add the artists, anime or decks you want to learn. Each one shows how many new,
learning and review cards it has today.

![My decks, with new, learning and review counts for each deck](docs/screenshots/my-decks.webp)

Anime title, song name, opening or ending number, and artist are each learned
separately, so a deck only asks for what you don't know yet. The picture can be
hidden or blurred until you answer, and you can grade yourself or type the answer.

| Guessing with the picture hidden | After the reveal |
| --- | --- |
| ![Bars moving with the song in place of the video](docs/screenshots/study-guess.webp) | ![The video with its answer, graded separately for anime and artist](docs/screenshots/study-answer.webp) |

Every deck has its own settings: what it asks for, how the picture is hidden,
random start, auto reveal, and new cards a day.

![A deck's settings, opened from its gear](docs/screenshots/deck-settings.webp)

## Listen

Play a deck or your whole library without grading, with synced lyrics,
crossfades and song requests.

![Listen playing a song with karaoke lyrics on the video](docs/screenshots/listen.webp)

## Library

Add songs by anime, title or artist, by filters such as genre and season, or from
an AniList or MyAnimeList list. Clips can be streamed or downloaded for offline
use. Songs are grouped by anime and artist, and you can make your own decks.

| Adding songs | Decks |
| --- | --- |
| ![Search results for an anime, listing its songs](docs/screenshots/add-songs.webp) | ![Decks shown as anime covers](docs/screenshots/decks.webp) |

## Kanji

Break the Japanese titles down into kanji with keywords, parts and readings, and
study them in a deck of their own. Turn it on with Japanese breakdown in Settings.

![The kanji in an anime title, each with its keyword, parts and readings](docs/screenshots/japanese-breakdown.webp)

## Party mode

A guess-the-anime game for a room or a stream, run with the separate `gaq-party`
program. One screen shows the video, players buzz in or type answers on their
phones, and the host runs it from a password-protected panel.

**[How to host a party](docs/party.md)**, on your own Wi-Fi or with friends online.

![The party screen after a reveal, with the answer and the scoreboard](docs/screenshots/party-display.webp)

| Host panel | Phone |
| --- | --- |
| ![The host panel with the queue, playback, effects and scoring](docs/screenshots/party-host.webp) | <img src="docs/screenshots/party-phone.webp" width="240" alt="A player's phone with a large Buzz button"> |

## Install

Download the zip for Windows, macOS or Linux from
[Releases](https://github.com/wiredPuru/Anisong-SRS/releases/latest), unzip it, keep
the files together, and run `gaq-srs`. It opens in your browser. The builds are
unsigned, so your system shows a warning the first time.

To run it from source with [Bun](https://bun.sh):

```sh
cd nuxt-app
bun install
bun run dev
```

## Data sources

[AniList](https://anilist.co), [AnisongDB](https://anisongdb.com) and
[AnimeThemes](https://animethemes.moe) for anime, songs and clips.
[Karaoke Mugen](https://kara.moe) and [LRCLIB](https://lrclib.net) for lyrics.
KANJIDIC2 and KRADFILE from [EDRDG](https://www.edrdg.org) (CC BY-SA 4.0) for kanji.
