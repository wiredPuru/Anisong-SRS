/** Auto Reveal as remembered in this browser: what Study all uses, and any deck without a choice of its own. */
export function useBrowserAutoReveal() {
  const setting = ref<AutoRevealSetting>({ mode: "off", seconds: AUTO_REVEAL_SECONDS_DEFAULT });

  onMounted(() => {
    try {
      const seconds = localStorage.getItem("gaqSrs:autoRevealSeconds");
      setting.value = {
        mode: readStoredAutoRevealMode(localStorage.getItem("gaqSrs:autoRevealMode")),
        seconds: seconds !== null ? clampRevealSeconds(Number(seconds)) : AUTO_REVEAL_SECONDS_DEFAULT,
      };
    } catch {
      // Storage can be unavailable; it stays off for this visit.
    }
  });

  function save(next: AutoRevealSetting) {
    setting.value = next;
    try {
      localStorage.setItem("gaqSrs:autoRevealMode", next.mode);
      localStorage.setItem("gaqSrs:autoRevealSeconds", String(next.seconds));
    } catch {
      // The choice still applies for this visit.
    }
  }

  return { setting, save };
}
