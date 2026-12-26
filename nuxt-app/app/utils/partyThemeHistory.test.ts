import { describe, expect, it } from "vitest";
import { otherUseLabels, splitHistory, versionChoices, versionsLabel } from "./partyThemeHistory";

const theme = (slot: string, match: "playing" | "same" | null) => ({ slot, song: "S", artist: "A", versions: [], match, slotMatters: false });
const shows = [
  { aniListId: 1, title: "Show", year: 2000, current: true, themes: [theme("OP1", "playing"), theme("OP7", "same")] },
  { aniListId: 2, title: "Film", year: 2001, current: false, themes: [theme("ED1", "same"), theme("OP1", null)] },
];

describe("versionsLabel", () => {
  it("names versions only when there are several", () => {
    expect(versionsLabel([])).toBe("");
    expect(versionsLabel([{ version: 1, episodes: "1-47" }])).toBe("eps 1-47");
    expect(versionsLabel([{ version: 1, episodes: "1-47" }, { version: 2, episodes: "1000" }, { version: 3, episodes: null }])).toBe("v1 eps 1-47, v2 ep 1000, v3");
  });
});

describe("history grouping", () => {
  it("names other uses, with the show when it is another one", () => {
    expect(otherUseLabels(shows)).toEqual(["OP7", "ED1 of Film"]);
  });

  it("separates the current show from the rest and leaves empty groups out", () => {
    expect(splitHistory(shows).map((group) => [group.id, group.shows.length])).toEqual([["current", 1], ["other", 1]]);
    expect(splitHistory(shows.slice(0, 1))).toHaveLength(1);
  });
});

describe("versionChoices", () => {
  it("offers a choice only when a theme has several versions", () => {
    expect(versionChoices([{ version: 1, episodes: null }])).toEqual([]);
    expect(versionChoices([{ version: null, episodes: "1-3" }, { version: 2, episodes: null }])).toEqual([{ value: 1, label: "v1" }, { value: 2, label: "v2" }]);
  });
});
