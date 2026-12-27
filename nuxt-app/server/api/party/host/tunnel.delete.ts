import { stopPartyTunnel } from "../../../utils/partyStore.ts";

export default defineEventHandler(async () => {
  await stopPartyTunnel();
  return { ok: true };
});
