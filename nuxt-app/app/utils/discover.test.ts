import { describe, expect, it } from "vitest";
import { difficultyLabel, discoverSongOf, readStoredDifficulties, type DiscoverSong } from "./discover";
import { catalogListenTrack } from "./listenRequests";

const song = { annSongId: 3, resultKey: "adb:3", animeAniListId: 1, themeSlot: "OP1" } as DiscoverSong;

describe("Discover's saved mix", () => {
  it("reads back a mix and drops what is not an amount", () => {
    expect(readStoredDifficulties('{"easy":30,"hard":0,"medium":"x","other":5}')).toEqual({ easy: 30 });
  });
  it.each([null, "null", "{", "5", "{}", '{"easy":0}'])("falls back to Random for %j", (stored) => {
    expect(readStoredDifficulties(stored)).toBeNull();
  });
  it("names the mix", () => {
    expect(difficultyLabel(null)).toBe("Random");
    expect(difficultyLabel({ veryEasy: 10 })).toBe("Very easy");
    expect(difficultyLabel({ easy: 75, hard: 25 })).toBe("Easy 75%, Hard 25%");
  });
});

describe("discoverSongOf", () => {
  const track = catalogListenTrack(song);
  it("knows only songs Discover lined up", () => {
    expect(discoverSongOf({ entryId: 1, origin: "deck", track })).toBe(song);
    expect(discoverSongOf({ entryId: 1, origin: "request", track })).toBeNull();
    expect(discoverSongOf(null)).toBeNull();
  });
});
