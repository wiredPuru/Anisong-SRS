/** Listen's remembered Music player toggle. Study has none: its bars play whenever the picture is hidden. */
export function useMusicPlayer() {
  const storageKey = "gaqSrs:listenMusicPlayer";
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
