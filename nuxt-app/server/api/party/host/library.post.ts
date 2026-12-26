import { listLibrary, parseLibraryQuery } from "../../../utils/partyLibrary.ts";

export default defineEventHandler(async (event) => {
  const query = parseLibraryQuery(await readBody(event).catch(() => null));
  if ("error" in query) {
    throw createError({ statusCode: 400, statusMessage: query.error });
  }
  return listLibrary(query);
});
