import type { PartyPlayerState, PartyPlayerView, usePartyPlayer } from "./usePartyPlayer";

/** A player's phone as the host sees it: their live state, with nothing that could answer for them. */
export function usePartyPhonePreview(playerId: number): ReturnType<typeof usePartyPlayer> {
  const view = ref<PartyPlayerView>("checking");
  const state = ref<PartyPlayerState | null>(null);
  const connected = ref(true);
  let source: EventSource | null = null;

  onMounted(() => {
    source = new EventSource(`/api/party/host/phone?player=${playerId}`);
    source.onopen = () => (connected.value = true);
    source.onerror = () => (connected.value = false);
    source.onmessage = (message) => {
      state.value = JSON.parse(message.data) as PartyPlayerState;
      view.value = "joined";
    };
  });
  onBeforeUnmount(() => source?.close());

  const nothing = async () => {};
  const noError = async () => null;
  const saved = async () => true;
  return {
    view, state, connected,
    notice: ref(null), savedName: ref(""), buzzing: ref(false), picking: ref(false), voting: ref(false),
    join: noError, rename: noError, joinAgain: () => {}, buzz: nothing, pickChoice: nothing, voteSkip: nothing, saveNumber: saved, saveTyped: saved,
  };
}
