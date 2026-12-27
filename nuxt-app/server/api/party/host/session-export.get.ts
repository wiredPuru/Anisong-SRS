import { currentSession, sessionCsv } from "../../../utils/partySessionLog.ts";
import { getPartyState } from "../../../utils/partyStore.ts";

export default defineEventHandler((event) => {
  setHeader(event, "content-type", "text/csv; charset=utf-8");
  setHeader(event, "cache-control", "no-store");
  // The byte order mark is what makes Excel read Japanese titles correctly.
  return `\uFEFF${sessionCsv(currentSession(getPartyState()))}`;
});
