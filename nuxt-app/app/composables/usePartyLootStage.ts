import type { LootTerrain } from "#shared/lootTerrain";
import type { PartyLootPhase } from "./usePartyPlayer";

// Hand-kept copy of the server's LootStage (server/utils/partyLoot.ts).
export interface LootStage {
  phase: PartyLootPhase;
  size: number;
  msLeft: number | null;
  terrain: LootTerrain;
  cards: { id: number; x: number; y: number; tower: number | null }[];
}

const POLL_MS = 500;
const RETRY_MS = 1000;

/** The looting map for the big screen, for as long as the component showing it is there. */
export function usePartyLootStage() {
  const stage = shallowRef<LootStage | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let alive = true;

  async function poll() {
    let wait = POLL_MS;
    try {
      const { box } = await $fetch<{ box: LootStage | null }>("/api/party/display/loot", { retry: 0, timeout: 5000 });
      if (box) stage.value = box;
    } catch {
      wait = RETRY_MS;
    }
    if (alive) timer = setTimeout(() => void poll(), wait);
  }
  onMounted(() => void poll());
  onBeforeUnmount(() => {
    alive = false;
    if (timer) clearTimeout(timer);
  });

  return stage;
}
