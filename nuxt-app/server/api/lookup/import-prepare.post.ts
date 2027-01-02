import { fetchAnimeFromAniList, rememberAnime } from "../../lib/anilist.ts";
import { rememberAnimeThemes } from "../../lib/animethemes.ts";
import { rememberThemes } from "../../lib/anisongdb.ts";
import { ProviderUnavailableError } from "../../lib/graphql.ts";

const MAX_SHOWS = 50;

// AnisongDB goes by MAL ids, which the AniList lookup has just brought along.
async function rememberShows(aniListIds: number[]) {
  await rememberAnime(aniListIds, "id");
  const malIds: number[] = [];
  for (const id of aniListIds) {
    const malId = (await fetchAnimeFromAniList(id))?.malId;
    if (malId) malIds.push(malId);
  }
  await rememberThemes(malIds);
}

// Looks up the next stretch of a bulk import in a few requests instead of a few
// per show, which the sites turn away. Whatever it misses, import-cards looks up
// by itself.
export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const ids: unknown = body?.aniListIds;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_SHOWS || !ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
    throw createError({ statusCode: 400, statusMessage: `aniListIds must be 1 to ${MAX_SHOWS} positive integers` });
  }
  const results = await Promise.allSettled([rememberShows(ids), rememberAnimeThemes(ids)]);
  for (const result of results) {
    if (result.status === "rejected" && !(result.reason instanceof ProviderUnavailableError)) throw result.reason;
  }
  return { success: true };
});
