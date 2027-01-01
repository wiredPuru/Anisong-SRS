import { FOCUSED_PINS, FOCUSED_PINS_KEY, loadFocusedPins, parsePins, PIN_LIMIT, PINS_STORAGE_KEY, togglePin, DEFAULT_PINS } from "~/utils/partyHostPins";

/** The host's pinned controls, shared by More options and the pinned grid, kept in this browser for each panel style. */
export function usePartyHostPins() {
  const { focused } = usePartyHostStyle();
  const mine = focused.value; // Changing style rebuilds the panel, so this never changes underneath it.
  const pins = useState<string[]>(mine ? "partyFocusedPins" : "partyHostPins", () => [...(mine ? FOCUSED_PINS : DEFAULT_PINS)]);
  const loaded = useState(mine ? "partyFocusedPinsLoaded" : "partyHostPinsLoaded", () => false);

  onMounted(() => {
    if (loaded.value) return;
    loaded.value = true;
    try {
      const classic = localStorage.getItem(PINS_STORAGE_KEY);
      pins.value = mine ? loadFocusedPins(localStorage.getItem(FOCUSED_PINS_KEY), classic) : parsePins(classic);
    } catch {
      // Storage can be blocked; the defaults stand.
    }
  });

  function toggle(id: string) {
    pins.value = togglePin(pins.value, id);
    try {
      localStorage.setItem(mine ? FOCUSED_PINS_KEY : PINS_STORAGE_KEY, JSON.stringify(pins.value));
    } catch {
      // The pins still hold until the page reloads.
    }
  }

  const full = computed(() => pins.value.length >= PIN_LIMIT);

  return { pins, toggle, full };
}
