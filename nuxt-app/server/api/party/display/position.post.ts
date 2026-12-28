import { parseDisplayReporter } from "../../../utils/partyDisplayLead.ts";
import { reportPartyPosition } from "../../../utils/partyStore.ts";
import { parsePartyPosition } from "../../../utils/partyPosition.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null);
  const position = parsePartyPosition(body);
  if (!position) {
    throw createError({ statusCode: 400, statusMessage: "Invalid position report" });
  }
  return { accepted: reportPartyPosition(position, parseDisplayReporter(body)) };
});
