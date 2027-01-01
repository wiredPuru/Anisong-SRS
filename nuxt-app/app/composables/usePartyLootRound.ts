import type { EndlessPresetSettings } from "~/utils/endlessPresets";
import type { PartyNewGameDeck } from "./usePartyNewGame";

// Hand-kept copies of the server's shapes (server/utils/partyLootSetup.ts, partyLoot.ts).
export interface LootSetup {
  titles: number;
  towers: number;
  carry: number;
  seconds: number;
  bonus: number;
  musicOnly: boolean;
  songs: EndlessPresetSettings;
}
export interface LootBags {
  players: { id: number; name: string; away: boolean; bag: string[] }[];
  left: number;
  msLeft: number | null;
}

interface LootReply {
  setup: LootSetup;
  deck: PartyNewGameDeck | null;
  round: LootBags | null;
}

const URL = "/api/party/host/loot";
const POLL_MS = 1000;

/** Who holds what in the looting box, kept up to date while one is open. */
export function usePartyLootRound(isOpen: () => boolean) {
  const round = ref<LootBags | null>(null);
  /** Whether the open box's songs will start with the music player. */
  const musicOnly = ref(false);
  const error = ref<string | null>(null);
  const busy = ref(false);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let alive = true;

  async function poll() {
    if (timer) clearTimeout(timer);
    if (!isOpen()) {
      round.value = null;
      return;
    }
    try {
      const reply = await $fetch<LootReply>(URL, { retry: 0, timeout: 5000 });
      round.value = reply.round;
      musicOnly.value = reply.setup.musicOnly;
    } catch {
      // The last answer stays on screen; the next one is a second away.
    }
    if (timer) clearTimeout(timer);
    if (alive) timer = setTimeout(() => void poll(), POLL_MS);
  }
  watch(isOpen, () => void poll(), { immediate: true });
  onBeforeUnmount(() => {
    alive = false;
    if (timer) clearTimeout(timer);
  });

  const loadSetup = async () => {
    const { setup, deck } = await $fetch<LootReply>(URL);
    return { setup, deck };
  };

  type LootRequest = { op: "open"; setup?: LootSetup } | { op: "musicOnly"; musicOnly: boolean } | { op: "start" | "finish" | "quiz" | "end" };

  /** Whether it went through. */
  async function send(body: LootRequest): Promise<boolean> {
    if (busy.value) return false;
    busy.value = true;
    error.value = null;
    try {
      await $fetch(URL, { method: "POST", body });
      await poll();
      return true;
    } catch (err) {
      error.value = extractErrorMessage(err, "That did not work. Try again.");
      return false;
    } finally {
      busy.value = false;
    }
  }

  return { round, musicOnly, error, busy, loadSetup, send };
}

export type PartyLootRound = ReturnType<typeof usePartyLootRound>;
