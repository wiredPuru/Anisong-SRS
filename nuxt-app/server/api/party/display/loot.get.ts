import { lootStage } from "../../../utils/partyLoot.ts";

/** The looting map; asked for twice a second while it is open. */
export default defineEventHandler((event) => {
  setHeader(event, "cache-control", "no-store");
  return { box: lootStage() };
});
