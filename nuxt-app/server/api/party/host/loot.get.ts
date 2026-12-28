import { presetDecks } from "../../../utils/partyEndlessPresets.ts";
import { lootBags } from "../../../utils/partyLoot.ts";
import { loadLootSetup } from "../../../utils/partySettingsStore.ts";

/** The setup last used, its deck (null when it uses none or it was deleted), and who holds what in the open box. */
export default defineEventHandler((event) => {
  setHeader(event, "cache-control", "no-store");
  const setup = loadLootSetup();
  const { deckId } = setup.songs;
  return { setup, deck: deckId === null ? null : (presetDecks([deckId])[0] ?? null), round: lootBags() };
});
