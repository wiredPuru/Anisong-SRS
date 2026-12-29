/** The remembered Music player toggle. Study and Listen each keep their own. */
export function useMusicPlayer(page: "listen" | "study") {
  const storageKey = `gaqSrs:${page}MusicPlayer`;
  const enabled = ref(false);

  onMounted(() => {
    try {
      enabled.value = localStorage.getItem(storageKey) === "1";
    } catch {
      // Storage can be unavailable; the picture shows for this visit.
    }
  });

  function toggle() {
    enabled.value = !enabled.value;
    try {
      localStorage.setItem(storageKey, enabled.value ? "1" : "0");
    } catch {
      // The choice still applies for this visit.
    }
  }

  return { enabled, toggle };
}
