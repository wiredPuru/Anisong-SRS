import { getThemeHistory, parseThemeHistoryQuery } from "../utils/themeHistory.ts";

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const song = parseThemeHistoryQuery(query);
  if ("error" in song) throw createError({ statusCode: 400, statusMessage: song.error });
  return getThemeHistory(song, query.again === "1");
});
