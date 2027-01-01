export const APP_THEME_KEY = "gaqSrs:appTheme";
/** "0" turns the Christmas theme's snow off; anything else leaves it falling. */
export const APP_SNOW_KEY = "gaqSrs:appSnow";
export const APP_THEME_IDS = ["christmas", "halloween", "pastel", "midnight"] as const;
export type AppThemeId = (typeof APP_THEME_IDS)[number];
export const DEFAULT_APP_THEME: AppThemeId = "christmas";

export interface AppTheme {
  id: AppThemeId;
  label: string;
  hint: string;
  /** Google Fonts families it needs beyond the app's own. */
  fonts: readonly string[];
  /** The browser's own bars on a phone. */
  chrome: string;
  /** Colors for the picker's preview: background, panel, accent, text. */
  swatch: readonly [string, string, string, string];
}

export const APP_THEMES: readonly AppTheme[] = [
  {
    id: "christmas",
    label: "Christmas",
    hint: "Party mode's holiday look: snow, lights and evergreen plaid.",
    fonts: ["Mochiy Pop One"],
    chrome: "#0b2e1c",
    swatch: ["#0b2e1c", "#17492f", "#ffd25e", "#fffaf0"],
  },
  {
    id: "halloween",
    label: "Halloween",
    hint: "A purple night with pumpkins, bats and a full moon.",
    fonts: ["Reggae One"],
    chrome: "#170d28",
    swatch: ["#170d28", "#311e50", "#ff9a3c", "#fff6ea"],
  },
  {
    id: "pastel",
    label: "Pastel",
    hint: "Light and soft: pink gingham, clouds and falling petals.",
    fonts: ["Mochiy Pop One"],
    chrome: "#fff0f7",
    swatch: ["#fdeff6", "#fffafd", "#ff9ac8", "#8a7aa0"],
  },
  { id: "midnight", label: "Midnight", hint: "Plain black and white.", fonts: [], chrome: "#0b0b0d", swatch: ["#0b0b0d", "#1b1b1f", "#ffffff", "#ffffff"] },
];

export function parseAppTheme(stored: string | null): AppThemeId {
  return APP_THEME_IDS.find((id) => id === stored) ?? DEFAULT_APP_THEME;
}

export function appTheme(id: AppThemeId): AppTheme {
  return APP_THEMES.find((theme) => theme.id === id)!;
}

/** Party's pages are this same app, but the display, host panel and phones have looks of their own. */
export function themeForPage(path: string, chosen: AppThemeId): AppThemeId {
  return /^\/party(\/|$)/.test(path) ? "midnight" : chosen;
}

/** Runs in <head>, so the theme and the snow choice are there before the first paint. */
export const APP_THEME_BOOT_SCRIPT = `(function(){var t=null,s=null;try{t=localStorage.getItem("${APP_THEME_KEY}");s=localStorage.getItem("${APP_SNOW_KEY}")}catch(e){}document.documentElement.dataset.snow=s==="0"?"off":"on";document.documentElement.dataset.theme=/^\\/party(\\/|$)/.test(location.pathname)?"midnight":${JSON.stringify(APP_THEME_IDS)}.indexOf(t)<0?"${DEFAULT_APP_THEME}":t})()`;
