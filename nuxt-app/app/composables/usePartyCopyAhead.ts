const STORAGE_KEY = "gaqSrs:partyCopyAhead";

function readStored(): number {
  try {
    return aheadSeconds(localStorage.getItem(STORAGE_KEY));
  } catch {
    return 0;
  }
}

// Shared, so the next video starts just as far ahead.
const ahead = ref(readStored());

/** How many seconds the host's copy of a video stays ahead of the display. */
export function usePartyCopyAhead() {
  function setAhead(seconds: number) {
    ahead.value = aheadSeconds(seconds);
    try {
      localStorage.setItem(STORAGE_KEY, String(ahead.value));
    } catch {
      // Storage can be unavailable; it still holds for this visit.
    }
  }

  return { ahead, setAhead };
}
