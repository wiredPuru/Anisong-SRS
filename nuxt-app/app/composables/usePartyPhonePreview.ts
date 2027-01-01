import { hidePhoneAnswers } from "~/utils/partyHideAnswers";
import type { PartyClock } from "~/utils/partySongClock";
import type { LootBox } from "./usePartyLootWalk";
import type { PartyPlayerState, PartyPlayerView, usePartyPlayer } from "./usePartyPlayer";

const ASK_MS = 1000;

/** A player's phone as the host sees it: their live state, with nothing that could answer for them. `ask` is for the grid, where a connection each would be too many; `hide` is for a host who is playing too. */
export function usePartyPhonePreview(playerId: number, { ask = false, hide = false } = {}): ReturnType<typeof usePartyPlayer> {
  const view = ref<PartyPlayerView>("checking");
  const state = ref<PartyPlayerState | null>(null);
  const clock = ref<PartyClock | null>(null);
  const connected = ref(true);
  let source: EventSource | null = null;
  let stopWatching = () => {};

  const show = (next: PartyPlayerState) => (state.value = hide ? hidePhoneAnswers(next) : next);

  function connect() {
    stopWatching();
    source?.close();
    source = new EventSource(`/api/party/host/phone?player=${playerId}`);
    stopWatching = watchStream(source, connect);
    source.onopen = () => (connected.value = true);
    source.onerror = () => (connected.value = false);
    source.onmessage = (message) => {
      show(JSON.parse(message.data) as PartyPlayerState);
      view.value = "joined";
    };
    source.addEventListener("clock", (message) => (clock.value = JSON.parse(message.data) as PartyClock | null));
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  let gone = false;
  async function askAgain() {
    try {
      const { clock: time, ...next } = await $fetch<PartyPlayerState & { clock: PartyClock | null }>("/api/party/host/phone", { query: { player: playerId, once: 1 }, retry: 0, timeout: 8000 });
      show(next);
      clock.value = time;
      view.value = "joined";
      connected.value = true;
    } catch {
      connected.value = false;
    }
    if (!gone) timer = setTimeout(() => void askAgain(), ASK_MS);
  }

  onMounted(() => (ask ? void askAgain() : connect()));
  onBeforeUnmount(() => {
    gone = true;
    if (timer) clearTimeout(timer);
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
    watching: true,
    lootSync: async (_at, _wish, map) => {
      if (ask) await new Promise((resolve) => setTimeout(resolve, ASK_MS));
      return (await $fetch<{ box: LootBox | null }>("/api/party/host/loot-phone", { query: { player: playerId, ...(map === null ? {} : { map }) } })).box;
    },
  };
}
