import type { HostPanelId } from "~/utils/partyHostLayout";
import { PANEL_HEIGHTS_STORAGE_KEY, PANEL_KEY_STEP_PX, parsePanelHeights, withPanelHeight, type PanelHeights } from "~/utils/partyPanelHeights";

const SCROLL_EDGE_PX = 28;
const SCROLL_STEP_PX = 14;

/** How tall each host panel is, dragged by its bottom edge and kept in this browser. */
export function usePartyPanelHeights() {
  const heights = ref<PanelHeights>({});
  const dragging = ref<HostPanelId | null>(null);
  const changed = computed(() => Object.keys(heights.value).length > 0);

  onMounted(() => {
    try {
      heights.value = parsePanelHeights(localStorage.getItem(PANEL_HEIGHTS_STORAGE_KEY));
    } catch {
      // Storage can be blocked; every panel sizes itself.
    }
  });

  function save(next: PanelHeights) {
    heights.value = next;
    try {
      localStorage.setItem(PANEL_HEIGHTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The heights still hold until the page reloads.
    }
  }

  function slotOf(event: Event) {
    return (event.currentTarget as HTMLElement).closest<HTMLElement>("[data-host-panel]");
  }

  function onEdgeDown(id: HostPanelId, event: PointerEvent) {
    const slot = slotOf(event);
    if (event.button !== 0 || !slot) return;
    const edge = event.currentTarget as HTMLElement;
    const column = slot.closest<HTMLElement>("[data-host-column]");
    edge.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const startHeight = slot.offsetHeight;
    // On a 4K screen the dashboard is CSS-zoomed, so the pointer moves in larger pixels than the panel.
    const scale = slot.getBoundingClientRect().height / startHeight || 1;
    let scrolled = 0;
    const onMove = (move: PointerEvent) => {
      if (!dragging.value && Math.abs(move.clientY - startY) < 3) return;
      dragging.value = id;
      // At the bottom of the column the pointer has nowhere left to go, so the column moves instead.
      if (column && move.clientY > column.getBoundingClientRect().bottom - SCROLL_EDGE_PX && move.movementY >= 0) {
        const before = column.scrollTop;
        column.scrollTop += SCROLL_STEP_PX;
        scrolled += column.scrollTop - before;
      }
      heights.value = withPanelHeight(heights.value, id, startHeight + (move.clientY - startY) / scale + scrolled);
    };
    edge.addEventListener("pointermove", onMove);
    edge.addEventListener(
      // Fires on pointerup and on a cancelled drag alike.
      "lostpointercapture",
      () => {
        edge.removeEventListener("pointermove", onMove);
        if (dragging.value) save(heights.value);
        dragging.value = null;
      },
      { once: true },
    );
  }

  function onEdgeKeydown(id: HostPanelId, event: KeyboardEvent) {
    const slot = slotOf(event);
    const step = { ArrowUp: -PANEL_KEY_STEP_PX, ArrowDown: PANEL_KEY_STEP_PX }[event.key];
    if (!slot || (step === undefined && event.key !== "Home")) return;
    // The panel's own hotkeys use the arrows for effect strength.
    event.preventDefault();
    event.stopPropagation();
    save(withPanelHeight(heights.value, id, step === undefined ? null : slot.offsetHeight + step));
  }

  return {
    heights,
    changed,
    dragging,
    onEdgeDown,
    onEdgeKeydown,
    fit: (id: HostPanelId) => save(withPanelHeight(heights.value, id, null)),
    reset: () => save({}),
  };
}
