import { startPartyTunnel } from "../../../utils/partyStore.ts";

/** Starts the online join link, `{ temporary: true }` for a new address instead of the host's domain. The panel follows it through the state stream. */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ temporary?: unknown } | undefined>(event);
  await startPartyTunnel(body?.temporary === true);
  return { ok: true };
});
