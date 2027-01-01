import { APP_SNOW_KEY, APP_THEME_KEY, appTheme, DEFAULT_APP_THEME, parseAppTheme, themeForPage, type AppThemeId } from "~/utils/appTheme";

/** The app's look, remembered in this browser. main.css's variables change with `data-theme` on the root. */
export function useAppTheme() {
  const path = useRoute().path;
  const id = useState<AppThemeId>("appTheme", () => themeForPage(path, DEFAULT_APP_THEME));
  const snow = useState("appSnow", () => true);
  const theme = computed(() => appTheme(id.value));

  function apply(next: AppThemeId) {
    id.value = themeForPage(path, next);
    document.documentElement.dataset.theme = id.value;
  }

  function applySnow(on: boolean) {
    snow.value = on;
    document.documentElement.dataset.snow = on ? "on" : "off";
  }

  function refresh() {
    try {
      applySnow(localStorage.getItem(APP_SNOW_KEY) !== "0");
      apply(parseAppTheme(localStorage.getItem(APP_THEME_KEY)));
    } catch {
      // Storage can be unavailable; the default stays.
    }
  }

  function setTheme(next: AppThemeId) {
    apply(next);
    try {
      localStorage.setItem(APP_THEME_KEY, next);
    } catch {
      // The choice still holds until the page reloads.
    }
  }

  function setSnow(on: boolean) {
    applySnow(on);
    try {
      localStorage.setItem(APP_SNOW_KEY, on ? "1" : "0");
    } catch {
      // The choice still holds until the page reloads.
    }
  }

  return { id, theme, snow, refresh, setTheme, setSnow };
}
