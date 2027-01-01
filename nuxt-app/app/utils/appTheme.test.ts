import { expect, it } from "vitest";
import { APP_SNOW_KEY, APP_THEME_BOOT_SCRIPT, APP_THEME_IDS, APP_THEMES, parseAppTheme, themeForPage } from "./appTheme";

it("starts on Christmas, and for a missing or unknown theme", () => {
  expect(parseAppTheme("midnight")).toBe("midnight");
  expect(parseAppTheme("easter")).toBe("christmas");
  expect(parseAppTheme(null)).toBe("christmas");
  expect(APP_THEMES.map((theme) => theme.id)).toEqual([...APP_THEME_IDS]);
});

it("leaves the party pages alone", () => {
  expect(themeForPage("/party/display", "christmas")).toBe("midnight");
  expect(themeForPage("/partyish", "christmas")).toBe("christmas");
  expect(themeForPage("/study", "midnight")).toBe("midnight");
});

it("picks the same theme before the first paint", () => {
  const boot = (stored: string | null, pathname: string) => {
    const document = { documentElement: { dataset: {} as Record<string, string> } };
    new Function("localStorage", "document", "location", APP_THEME_BOOT_SCRIPT)({ getItem: () => stored }, document, { pathname });
    return document.documentElement.dataset.theme;
  };
  for (const stored of [...APP_THEME_IDS, "<b>", null]) {
    for (const path of ["/", "/study", "/party/host", "/partyish"]) {
      expect(boot(stored, path)).toBe(themeForPage(path, parseAppTheme(stored)));
    }
  }
});

it("turns the snow off before the first paint, only when it was turned off", () => {
  const boot = (stored: string | null) => {
    const document = { documentElement: { dataset: {} as Record<string, string> } };
    new Function("localStorage", "document", "location", APP_THEME_BOOT_SCRIPT)({ getItem: (key: string) => (key === APP_SNOW_KEY ? stored : null) }, document, { pathname: "/" });
    return document.documentElement.dataset.snow;
  };
  expect([null, "1", "0"].map(boot)).toEqual(["on", "on", "off"]);
});
