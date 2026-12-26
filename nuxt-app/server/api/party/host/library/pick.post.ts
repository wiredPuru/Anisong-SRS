import { parseLibraryPicks, resolveLibraryPicks } from "../../../../utils/partyLibrary.ts";

export default defineEventHandler(async (event) => {
  const parsed = parseLibraryPicks(await readBody(event).catch(() => null));
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }
  return resolveLibraryPicks(parsed.picks, parsed.filters);
});
