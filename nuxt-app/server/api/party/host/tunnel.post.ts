import { startPartyTunnel } from "../../../utils/partyStore.ts";

/** Starts the online join link; the panel follows it through the state stream. */
export default defineEventHandler(async () => {
  await startPartyTunnel();
  return { ok: true };
});
