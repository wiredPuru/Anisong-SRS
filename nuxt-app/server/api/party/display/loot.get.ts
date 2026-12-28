import { lootStage } from "../../../utils/partyLoot.ts";

/** Where everyone is in the looting box; asked for several times a second while it is open. */
export default defineEventHandler((event) => {
  setHeader(event, "cache-control", "no-store");
  return { box: lootStage() };
});
