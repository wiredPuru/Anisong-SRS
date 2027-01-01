import { hideAnswers } from "~/utils/partyHideAnswers";
import type { PartyHostState } from "./usePartyHost";

const HIDE_KEY = "gaqSrs:partyHideAnswers";

/** The players the host plays from Phone view, and whether the panel keeps the answers from them. */
export function usePartySeats(state: Ref<PartyHostState | null>) {
  const held = ref<number[]>([]);
  const seats = computed(() => held.value.filter((id) => state.value?.scoreboard.players.some((player) => player.id === id)));
  const hideOn = ref(true);
  const hiding = computed(() => hideOn.value && seats.value.length > 0);
  const shown = computed(() => (state.value && hiding.value ? hideAnswers(state.value) : state.value));

  // Someone joining, leaving, or taking a name over from the host can change who the host holds.
  const playersKey = computed(() => state.value?.scoreboard.players.map((player) => `${player.id}${player.connected ? "+" : ""}`).join());
  watch(playersKey, async (key) => {
    if (key === undefined) return;
    try {
      held.value = (await $fetch<{ seats: number[] }>("/api/party/host/seats")).seats;
    } catch {
      // The list is asked for again at the next change.
    }
  }, { immediate: true });

  onMounted(() => {
    try {
      hideOn.value = localStorage.getItem(HIDE_KEY) !== "0";
    } catch {
      // Hidden is the safe side for someone playing.
    }
  });
  function setHide(on: boolean) {
    hideOn.value = on;
    try {
      localStorage.setItem(HIDE_KEY, on ? "1" : "0");
    } catch {
      // The choice still holds until the page reloads.
    }
  }

  /** The new player's id, or why they could not join. */
  async function addSeat(name: string): Promise<{ id: number } | { error: string }> {
    try {
      const result = await $fetch<{ id: number; seats: number[] }>("/api/party/host/seats", { method: "POST", body: { name } });
      held.value = result.seats;
      return { id: result.id };
    } catch (err) {
      return { error: extractErrorMessage(err, "Could not add that player.") };
    }
  }

  return { seats, hideOn, setHide, hiding, shown, addSeat };
}
