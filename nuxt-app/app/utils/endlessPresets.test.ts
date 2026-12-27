import { describe, expect, it } from "vitest";
import { describePreset, samePresetSettings, toPresetSettings } from "./endlessPresets";
import { EMPTY_STUDY_FILTERS } from "./studyFilters";

const base = { difficulties: { easy: 60, hard: 40 }, downloadedOnly: true, outsideLibrary: false, popularity: "any" as const, deckId: 3, filters: EMPTY_STUDY_FILTERS };

describe("toPresetSettings", () => {
  it("drops the deck and downloaded only outside the library, and empty filters", () => {
    expect(toPresetSettings({ ...base, outsideLibrary: true })).toEqual({ difficulties: { easy: 60, hard: 40 }, downloadedOnly: false, outsideLibrary: true, popularity: "any", deckId: null, filters: null });
    expect(toPresetSettings(base)).toMatchObject({ downloadedOnly: true, deckId: 3 });
  });
});

describe("samePresetSettings", () => {
  const settings = toPresetSettings({ ...base, filters: { ...EMPTY_STUDY_FILTERS, genresInclude: ["Action", "Drama"], themeMix: { OP: 70, ED: 30, IN: 0 } } });

  it("ignores the order things were picked in", () => {
    expect(samePresetSettings(settings, {
      ...settings,
      difficulties: { hard: 40, easy: 60 },
      filters: { ...settings.filters!, genresInclude: ["Drama", "Action"], themeMix: { IN: 0, ED: 30, OP: 70 } },
    })).toBe(true);
  });

  it("sees a changed amount, theme mix, filter or deck", () => {
    expect(samePresetSettings(settings, { ...settings, difficulties: { easy: 50, hard: 40 } })).toBe(false);
    expect(samePresetSettings(settings, { ...settings, difficulties: null })).toBe(false);
    expect(samePresetSettings(settings, { ...settings, deckId: null })).toBe(false);
    expect(samePresetSettings(settings, { ...settings, popularity: "liked" })).toBe(false);
    expect(samePresetSettings(settings, { ...settings, filters: { ...settings.filters!, yearMin: 2000 } })).toBe(false);
    expect(samePresetSettings(settings, { ...settings, filters: { ...settings.filters!, themeMix: { OP: 30, ED: 70, IN: 0 } } })).toBe(false);
  });
});

it("describes a setup in one line", () => {
  expect(describePreset(toPresetSettings(base), "Bangers")).toBe("Deck: Bangers · Easy 60%, Hard 40% · No filters · Downloaded only");
  expect(describePreset(toPresetSettings({ ...base, popularity: "favorites" }), "Bangers")).toBe("Deck: Bangers · Easy 60%, Hard 40% · Favorite songs · No filters · Downloaded only");
  expect(describePreset({ difficulties: null, downloadedOnly: false, outsideLibrary: true, popularity: "any", deckId: null, filters: { ...EMPTY_STUDY_FILTERS, yearMin: 2000 } }, null)).toBe("Outside library · Random · 1 filter");
});
