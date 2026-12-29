import { APP_THEME_KEY, appTheme, DEFAULT_APP_THEME, parseAppTheme, themeForPage, type AppThemeId } from "~/utils/appTheme";

/** The app's look, remembered in this browser. main.css's variables change with `data-theme` on the root. */
export function useAppTheme() {
  const path = useRoute().path;
  const id = useState<AppThemeId>("appTheme", () => themeForPage(path, DEFAULT_APP_THEME));
  const theme = computed(() => appTheme(id.value));

  function apply(next: AppThemeId) {
    id.value = themeForPage(path, next);
    document.documentElement.dataset.theme = id.value;
  }

  function refresh() {
    try {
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

  return { id, theme, refresh, setTheme };
}
