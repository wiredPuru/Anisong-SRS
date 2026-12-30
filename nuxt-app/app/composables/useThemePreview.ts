import { nextTick, ref } from "vue";

/** The openings and endings popup on a page with its own player, which stops while a row of the list is previewed. */
export function useThemePreview(isPlaying: () => boolean, resume: () => void) {
  const showThemes = ref(false);
  const themeRow = ref<string | null>(null);
  const previewing = ref(false);
  let wasPlaying = false;

  function setPreviewing(on: boolean) {
    if (previewing.value === on) return;
    if (on) wasPlaying = isPlaying();
    previewing.value = on;
    if (!on && wasPlaying) void nextTick(resume);
  }

  function openThemes(row: string | null = null) {
    themeRow.value = row;
    showThemes.value = true;
  }

  function closeThemes() {
    showThemes.value = false;
    setPreviewing(false);
  }

  /** A new song took over, so there is nothing to go back to. */
  function resetThemes() {
    showThemes.value = false;
    previewing.value = false;
  }

  return { showThemes, themeRow, previewing, setPreviewing, openThemes, closeThemes, resetThemes };
}
