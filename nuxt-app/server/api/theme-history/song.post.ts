import { findThemeSong, parseThemePick } from "../../utils/themeHistoryPick.ts";

export default defineEventHandler(async (event) => {
  const pick = parseThemePick(await readBody(event).catch(() => null));
  if ("error" in pick) throw createError({ statusCode: 400, statusMessage: pick.error });
  const found = await findThemeSong(pick);
  if ("problem" in found) throw createError({ statusCode: 404, statusMessage: found.problem });
  return found;
});
