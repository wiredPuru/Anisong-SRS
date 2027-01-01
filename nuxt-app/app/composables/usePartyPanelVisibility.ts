import { FOCUSED_HIDDEN_KEY, FOCUSED_HIDDEN_PANELS, focusedHiddenPanels, HIDDEN_PANELS_KEY, panelHidden, parseHiddenPanels, samePanels, type HostPanelId } from "~/utils/partyHostLayout";

/** Each panel style keeps its own choice of hidden panels. */
export function usePartyPanelVisibility(hasGame: Ref<boolean>, focused: boolean) {
  const key = focused ? FOCUSED_HIDDEN_KEY : HIDDEN_PANELS_KEY;
  const usual: readonly HostPanelId[] = focused ? FOCUSED_HIDDEN_PANELS : [];
  const hidden = ref<HostPanelId[]>([...usual]);
  const temporary = ref<HostPanelId | null>(null);

  onMounted(() => {
    try {
      const classic = localStorage.getItem(HIDDEN_PANELS_KEY);
      hidden.value = focused ? focusedHiddenPanels(localStorage.getItem(FOCUSED_HIDDEN_KEY), classic) : parseHiddenPanels(classic);
    } catch {
      // Storage is optional.
    }
  });

  function save(ids: HostPanelId[]) {
    temporary.value = null;
    hidden.value = ids;
    try {
      localStorage.setItem(key, JSON.stringify(ids));
    } catch {
      // Keep the layout for this visit.
    }
  }

  function toggle(id: HostPanelId) {
    save(hidden.value.includes(id) ? hidden.value.filter((other) => other !== id) : [...hidden.value, id]);
  }

  const isHidden = (id: HostPanelId) => panelHidden(id, hidden.value, hasGame.value);
  watch(hasGame, () => { temporary.value = null; });

  return { hidden, temporary, toggle, isHidden, changed: computed(() => !samePanels(hidden.value, usual)), showAll: () => save([]), reset: () => save([...usual]) };
}
