import type { PartyClock } from "~/utils/partySongClock";
import type { LootBox } from "./usePartyLootWalk";
import type { PartyPlayerState, PartyPlayerView, usePartyPlayer } from "./usePartyPlayer";

/** A player's phone as the host sees it: their live state, with nothing that could answer for them. */
export function usePartyPhonePreview(playerId: number): ReturnType<typeof usePartyPlayer> {
  const view = ref<PartyPlayerView>("checking");
  const state = ref<PartyPlayerState | null>(null);
  const clock = ref<PartyClock | null>(null);
  const connected = ref(true);
  let source: EventSource | null = null;
  let stopWatching = () => {};

  function connect() {
    stopWatching();
    source?.close();
    source = new EventSource(`/api/party/host/phone?player=${playerId}`);
    stopWatching = watchStream(source, connect);
    source.onopen = () => (connected.value = true);
    source.onerror = () => (connected.value = false);
    source.onmessage = (message) => {
      state.value = JSON.parse(message.data) as PartyPlayerState;
      view.value = "joined";
    };
    source.addEventListener("clock", (message) => (clock.value = JSON.parse(message.data) as PartyClock | null));
  }
  onMounted(connect);
  onBeforeUnmount(() => {
    stopWatching();
    source?.close();
  });

  const nothing = async () => {};
  const noError = async () => null;
  const saved = async () => true;
  return {
    view, state, clock, connected,
    notice: ref(null), savedName: ref(""), buzzing: ref(false), voting: ref(false),
    join: noError, rename: noError, nameTeam: noError, joinAgain: () => {}, buzz: nothing, pickChoice: nothing, voteSkip: nothing, saveNumber: saved, saveTyped: saved,
    lootSync: async () => (await $fetch<{ box: LootBox | null }>("/api/party/host/loot-phone", { query: { player: playerId } })).box,
  };
}
