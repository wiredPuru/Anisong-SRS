import { describe, expect, it } from "vitest";
import { pickSongs, type SongChoice } from "./songVersions.ts";

const BOTH: SongChoice = { skipRepeats: true, skipVersions: true };

/** "OP1 Title" rows in, the slots that are kept out. */
function kept(rows: string[], choice: SongChoice = BOTH, state: { inLibrary?: string[]; unplayable?: string[] } = {}): string[] {
  const themes = rows.map((row, songId) => ({ songId, themeSlot: row.split(" ")[0]!, songTitle: row.slice(row.indexOf(" ") + 1) }));
  return pickSongs(themes, choice, {
    inLibrary: (theme) => state.inLibrary?.includes(theme.themeSlot) ?? false,
    playable: (theme) => !state.unplayable?.includes(theme.themeSlot),
  }).map((theme) => theme.themeSlot);
}

describe("skipping repeats", () => {
  it("keeps one card per title, the earliest ending", () => {
    expect(kept(["ED2 Bookmark A Head", "ED1 Bookmark A Head", "ED10 Bookmark a head!", "OP1 STRIKE WITCHES"])).toEqual(["ED1", "OP1"]);
  });

  it("keeps an opening over the ending or insert that reuses it", () => {
    expect(kept(["IN-5 Little Busters!", "ED4 Little Busters!", "OP1 Little Busters!"])).toEqual(["OP1"]);
  });

  it("keeps the one already in the library, unless that is only an insert", () => {
    expect(kept(["ED1 Song", "ED3 Song"], BOTH, { inLibrary: ["ED3"] })).toEqual(["ED3"]);
    expect(kept(["OP1 Song", "IN-9 Song"], BOTH, { inLibrary: ["IN-9"] })).toEqual(["OP1"]);
  });

  it("keeps one that can be played over one that cannot", () => {
    expect(kept(["OP1 Song", "IN-9 Song"], BOTH, { unplayable: ["OP1"] })).toEqual(["IN-9"]);
  });

  it("leaves versions alone when they are wanted", () => {
    expect(kept(["OP1 Song", "ED1 Song (TV ver.)", "ED2 Song (TV ver.)"], { skipRepeats: true, skipVersions: false })).toEqual(["OP1", "ED1"]);
  });
});

describe("skipping other versions", () => {
  it.each([
    ["Cagayake! GIRLS", "Cagayake! Girls (Go Nin Ver.)"],
    ["Little Busters!", "Little Busters! ~TV animation ver.~"],
    ["Little Busters!", "Little Busters! -Little Jumper Ver.-"],
    ["Song", "Song \u301cacoustic guitar ver.\u301c"],
    ["KISS OF DEATH (Produced by HYDE)", "KISS OF DEATH (Produced by HYDE) Remix ver."],
    ["Enter Enter MISSION!", "Enter Enter MISSION! Saishuushou ver."],
    ["Blumenkranz", "Blumenkranz:[nZk] ver."],
    ["Idol Katsudou!", "Idol Katsudou! Ver. Rock"],
    ["Giftee", "Giftee ~(SSGIRLS Ver.)~"],
  ])("leaves out %s's other version: %s", (plain, version) => {
    expect(kept([`OP1 ${version}`, `OP2 ${plain}`])).toEqual(["OP2"]);
  });

  it("keeps a version that is the only one", () => {
    expect(kept(["OP1 Little Busters! ~TV animation ver.~", "ED1 Alicemagic"])).toEqual(["OP1", "ED1"]);
  });

  it("keeps one of several versions when the normal one is missing", () => {
    expect(kept(["IN-3 Girl☆Yeah! -Junon Ver.-", "IN-1 Girl☆Yeah! -Kanon Ver.-", "IN-2 Girl☆Yeah! -Pinon Ver.-"])).toEqual(["IN-1"]);
  });

  it("does not trade an opening for a normal version that is only an insert", () => {
    expect(kept(["OP1 Song (TV ver.)", "IN-4 Song"])).toEqual(["OP1"]);
  });

  it("keeps real repeats when only versions are left out", () => {
    expect(kept(["OP1 Song", "ED1 Song", "ED2 Song (remix)"], { skipRepeats: false, skipVersions: true })).toEqual(["OP1", "ED1"]);
  });

  it.each([["Love", "Love Song"], ["Motto", "Motto! Mixture"], ["Ano ne", "Ano ne ~Mogacho~"], ["Coloring palettes", "Coloring palettes Namiko-iro"]])(
    "does not take %s and %s for the same song",
    (a, b) => {
      expect(kept([`OP1 ${a}`, `ED1 ${b}`])).toEqual(["OP1", "ED1"]);
    },
  );
});

it("keeps everything with both choices off, and titles made only of symbols apart", () => {
  expect(kept(["OP1 Song", "ED1 Song"], { skipRepeats: false, skipVersions: false })).toEqual(["OP1", "ED1"]);
  expect(kept(["OP1 ♡", "ED1 ★"])).toEqual(["OP1", "ED1"]);
});
