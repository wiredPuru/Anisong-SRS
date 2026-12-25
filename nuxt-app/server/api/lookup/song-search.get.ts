import { getIncludeInsertSongs } from "../../utils/mediaLibrary.ts";
import { searchSongEntries } from "../../utils/songSource.ts";

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const q = typeof query.q === "string" ? query.q.trim() : "";

  if (!q) {
    throw createError({ statusCode: 400, statusMessage: "q is required" });
  }

  const results = await searchSongEntries(q, {
    includeInserts: getIncludeInsertSongs(),
    includeAnime: query.anime === "1",
  });
  return { results };
});
