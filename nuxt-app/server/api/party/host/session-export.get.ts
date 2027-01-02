import { getOfflineMode } from "../../../utils/mediaLibrary.ts";
import { sessionGames } from "../../../utils/partySavedSessions.ts";
import { currentSession, sessionCsv } from "../../../utils/partySessionLog.ts";
import { sessionPage } from "../../../utils/partySessionPage.ts";
import { getPartyState } from "../../../utils/partyStore.ts";

/** The session as a CSV, or with `format=html` as a web page. */
export default defineEventHandler((event) => {
  setHeader(event, "cache-control", "no-store");
  if (getQuery(event).format === "html") {
    setHeader(event, "content-type", "text/html; charset=utf-8");
    return sessionPage(sessionGames(getPartyState()), { at: new Date(), covers: !getOfflineMode() });
  }
  setHeader(event, "content-type", "text/csv; charset=utf-8");
  // The byte order mark is what makes Excel read Japanese titles correctly.
  return `\uFEFF${sessionCsv(currentSession(getPartyState()))}`;
});
