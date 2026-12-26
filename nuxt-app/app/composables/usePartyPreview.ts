const STORAGE_KEY = "gaqSrs:partyUncensoredPreview";

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

// Shared, since the song panel makes room by dropping its cover.
const shown = ref(readStored());

/** Whether the host panel shows its own unblurred copy of the video; on until hidden. */
export function usePartyPreview() {
  function toggle() {
    shown.value = !shown.value;
    try {
      localStorage.setItem(STORAGE_KEY, shown.value ? "1" : "0");
    } catch {
      // Storage can be unavailable; the view still works for this visit.
    }
  }

  return { shown, toggle };
}
