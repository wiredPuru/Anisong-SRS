import { expect, it } from "vitest";
import { APP_THEME_BOOT_SCRIPT, APP_THEME_IDS, APP_THEMES, parseAppTheme, themeForPage } from "./appTheme";

it("starts on Christmas, and for a missing or unknown theme", () => {
  expect(parseAppTheme("midnight")).toBe("midnight");
  expect(parseAppTheme("halloween")).toBe("christmas");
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
  for (const stored of ["midnight", "christmas", "<b>", null]) {
    for (const path of ["/", "/study", "/party/host", "/partyish"]) {
      expect(boot(stored, path)).toBe(themeForPage(path, parseAppTheme(stored)));
    }
  }
});
