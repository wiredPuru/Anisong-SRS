import { HIDDEN_PANELS_KEY, panelHidden, parseHiddenPanels, type HostPanelId } from "~/utils/partyHostLayout";

export function usePartyPanelVisibility(hasGame: Ref<boolean>) {
  const hidden = ref<HostPanelId[]>([]);
  const temporary = ref<HostPanelId | null>(null);

  onMounted(() => {
    try {
      hidden.value = parseHiddenPanels(localStorage.getItem(HIDDEN_PANELS_KEY));
    } catch {
      // Storage is optional.
    }
  });

  function save(ids: HostPanelId[]) {
    temporary.value = null;
    hidden.value = ids;
    try {
      localStorage.setItem(HIDDEN_PANELS_KEY, JSON.stringify(ids));
    } catch {
      // Keep the layout for this visit.
    }
  }

  function toggle(id: HostPanelId) {
    save(hidden.value.includes(id) ? hidden.value.filter((other) => other !== id) : [...hidden.value, id]);
  }

  const isHidden = (id: HostPanelId) => panelHidden(id, hidden.value, hasGame.value);
  watch(hasGame, () => { temporary.value = null; });

  return { hidden, temporary, toggle, isHidden, showAll: () => save([]) };
}
