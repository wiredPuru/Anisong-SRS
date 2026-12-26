import { defaultHostLayout, HOST_LAYOUT_STORAGE_KEY, isDefaultLayout, movePanel, parseHostLayout, stepPanel, type HostLayout, type HostPanelId, type PanelStep } from "~/utils/partyHostLayout";

const KEY_STEPS: Record<string, PanelStep> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

/** Which column each host panel sits in, moved by its grip and kept in this browser. */
export function usePartyHostLayout(grid: Ref<HTMLElement | null>, visible: (id: HostPanelId) => boolean) {
  const layout = ref<HostLayout>(defaultHostLayout());
  const dragging = ref<HostPanelId | null>(null);
  const drop = ref<{ column: number; before: HostPanelId | null } | null>(null);
  const columns = computed(() => layout.value.map((ids) => ids.filter(visible)));
  const changed = computed(() => !isDefaultLayout(layout.value));

  onMounted(() => {
    try {
      layout.value = parseHostLayout(localStorage.getItem(HOST_LAYOUT_STORAGE_KEY));
    } catch {
      // Storage can be blocked; the default stands.
    }
  });

  function save(next: HostLayout) {
    layout.value = next;
    try {
      localStorage.setItem(HOST_LAYOUT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The layout still holds until the page reloads.
    }
  }

  function findDrop(x: number, y: number, id: HostPanelId) {
    const found = [...(grid.value?.querySelectorAll<HTMLElement>("[data-host-column]") ?? [])];
    // Over a divider the pointer is in no column, so the nearest one takes it.
    const distance = (el: HTMLElement) => {
      const { left, right } = el.getBoundingClientRect();
      return Math.max(left - x, x - right, 0);
    };
    const column = found.reduce((best, el, index) => (distance(el) < distance(found[best]!) ? index : best), 0);
    const below = [...(found[column]?.querySelectorAll<HTMLElement>("[data-host-panel]") ?? [])].find((el) => {
      const { top, height } = el.getBoundingClientRect();
      return el.dataset.hostPanel !== id && y < top + height / 2;
    });
    return { column, before: (below?.dataset.hostPanel as HostPanelId | undefined) ?? null };
  }

  // Pointer events rather than HTML drag and drop, so a tablet can do it too.
  function onGripDown(id: HostPanelId, event: PointerEvent) {
    if (event.button !== 0) return;
    const grip = event.currentTarget as HTMLElement;
    grip.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY };
    const onMove = (move: PointerEvent) => {
      if (!dragging.value && Math.hypot(move.clientX - start.x, move.clientY - start.y) < 6) return;
      dragging.value = id;
      drop.value = findDrop(move.clientX, move.clientY, id);
    };
    const finish = () => {
      grip.removeEventListener("pointermove", onMove);
      grip.removeEventListener("pointerup", onUp);
      grip.removeEventListener("pointercancel", finish);
      grip.removeEventListener("lostpointercapture", finish);
      dragging.value = null;
      drop.value = null;
    };
    // Finishes here, not on lostpointercapture alone: a panel dropped in another
    // column is re-created, and its old grip never hears the capture end.
    const onUp = () => {
      const target = dragging.value ? drop.value : null;
      finish();
      if (target) save(movePanel(layout.value, id, target.column, target.before));
    };
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", onUp);
    grip.addEventListener("pointercancel", finish);
    grip.addEventListener("lostpointercapture", finish);
  }

  async function onGripKeydown(id: HostPanelId, event: KeyboardEvent) {
    const step = KEY_STEPS[event.key];
    if (!step) return;
    // The panel's own hotkeys use the arrows for effect strength.
    event.preventDefault();
    event.stopPropagation();
    save(stepPanel(layout.value, id, step, visible));
    await nextTick();
    grid.value?.querySelector<HTMLElement>(`[data-host-panel="${id}"] .panel-grip`)?.focus();
  }

  return { columns, changed, dragging, drop, onGripDown, onGripKeydown, reset: () => save(defaultHostLayout()) };
}
