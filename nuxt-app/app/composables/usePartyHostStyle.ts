import { HOST_STYLE_KEY, parseHostStyle, type HostStyle } from "~/utils/partyHostStyle";

/** Which of the two host panel designs this browser uses. */
export function usePartyHostStyle() {
  const style = useState<HostStyle>("partyHostStyle", () => {
    try {
      return parseHostStyle(localStorage.getItem(HOST_STYLE_KEY));
    } catch {
      return parseHostStyle(null);
    }
  });

  function setStyle(next: HostStyle) {
    style.value = next;
    try {
      localStorage.setItem(HOST_STYLE_KEY, next);
    } catch {
      // The choice still holds until the page reloads.
    }
  }

  return { style, focused: computed(() => style.value === "focused"), setStyle };
}
