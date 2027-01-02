import { createAnimeMetadataResolver } from "../../utils/animeMetadata.ts";
import { getCardsBySongIds } from "../../utils/cards.ts";
import { filterClipUrls, preferredProvider } from "../../utils/clipSource.ts";
import { getOrCreateArtist, setAnimeAnimethemesSlug, upsertAnime, upsertSong } from "../../utils/lookup.ts";
import { getClipSource, getThemesOnly } from "../../utils/mediaLibrary.ts";
import { findThemeMatch, isMissingAnimeThemesMatch, loadAnimeThemesMatchIndex, matchLinkSlugs, preferredClips } from "../../utils/themeSource.ts";
import { saveAnimeCoverInBackground } from "../../utils/animeCoverSave.ts";
import { slotTakenBy } from "../../utils/themeHistoryPick.ts";
import { assertOnline } from "../../utils/networkMode.ts";

export default defineEventHandler(async (event) => {
  assertOnline();
  const body = await readBody(event);

  if (!body || typeof body.animeAniListId !== "number" || typeof body.themeSlot !== "string" || !body.themeSlot.trim()) {
    throw createError({ statusCode: 400, statusMessage: "Invalid song import request" });
  }

  // Named by no show or title: Discover may be hiding which song this is.
  if (body.keepExisting === true && slotTakenBy({ aniListId: body.animeAniListId, slot: body.themeSlot, song: String(body.songTitle ?? "") })) {
    throw createError({ statusCode: 409, statusMessage: "Can't be added: another song in your library already has its opening or ending number." });
  }

  // An AnisongDB result carries neither id. Both columns tolerate null, and
  // upsertAnime/upsertSong drop a null from their update set rather than
  // erasing what an earlier AnimeThemes import stored.
  const animethemesThemeId = typeof body.animethemesThemeId === "number" ? body.animethemesThemeId : null;
  const animeAnimethemesId = typeof body.animeAnimethemesId === "number" ? body.animeAnimethemesId : null;

  const metadata = createAnimeMetadataResolver();
  const aniListAnime = await metadata.byAniListId(body.animeAniListId);
  if (!aniListAnime) {
    throw createError({ statusCode: 404, statusMessage: "Anime has no matching metadata" });
  }

  const animeRow = upsertAnime({
    aniListId: aniListAnime.aniListId,
    animethemesId: aniListAnime.animethemesId ?? animeAnimethemesId,
    titleEnglish: aniListAnime.titleEnglish,
    titleRomaji: aniListAnime.titleRomaji,
    titleNative: aniListAnime.titleNative,
    coverImageUrl: aniListAnime.coverImageUrl,
    details: aniListAnime.details,
    aniListDetailsCheckedAt: aniListAnime.aniListDetailsCheckedAt,
  });
  saveAnimeCoverInBackground(animeRow.id);

  const artistRow = getOrCreateArtist(body.artistName ?? "Unknown Artist");

  const upsertWith = (themeId: number | null, videoSlug: string | null = null) => upsertSong({
    animeId: animeRow.id,
    artistId: artistRow.id,
    title: body.songTitle ?? body.themeSlot,
    titleNative: body.songTitleNative,
    themeSlot: body.themeSlot,
    animethemesThemeId: themeId,
    animethemesVideoSlug: videoSlug,
  });

  let songRow = upsertWith(animethemesThemeId);
  const existingCard = getCardsBySongIds([songRow.id])[0] ?? null;

  // A known match settles eligibility, but can still lack the page slugs.
  const needsMatch = !existingCard && songRow.animethemesThemeId === null;
  const needsLinks = !animeRow.animethemesSlug || !songRow.animethemesVideoSlug;
  const clipSource = getClipSource();
  const needsClips = !existingCard && preferredProvider(clipSource) === "animethemes";
  let clips = { videoUrl: body.videoUrl ?? null, audioUrl: body.audioUrl ?? null };
  let noAnimethemesMatch = false;
  if (needsMatch || needsLinks || needsClips) {
    const index = await loadAnimeThemesMatchIndex(animeRow.aniListId);
    const matchedThemeId = songRow.animethemesThemeId
      ?? findThemeMatch(index, body.songTitle ?? null, body.themeSlot) ?? findThemeMatch(index, songRow.title, body.themeSlot);
    clips = preferredClips(index, { animethemesThemeId: matchedThemeId, songTitle: body.songTitle ?? songRow.title, themeSlot: body.themeSlot }, clips, clipSource);
    const slugs = matchLinkSlugs(index, matchedThemeId);
    setAnimeAnimethemesSlug(animeRow.id, slugs.animethemesSlug);
    if (matchedThemeId !== null && index.status === "ok") songRow = upsertWith(matchedThemeId, slugs.animethemesVideoSlug);
    noAnimethemesMatch = needsMatch && getThemesOnly() && isMissingAnimeThemesMatch({
      storedThemeId: matchedThemeId,
      unavailable: index.status === "unavailable",
    });
  }

  // Re-filter rather than trust the request body: the client just echoes back
  // a search result, and the setting can have changed since that search ran.
  const { videoUrl, audioUrl } = filterClipUrls(clips.videoUrl, clips.audioUrl, clipSource);

  return {
    songId: songRow.id,
    themeSlot: songRow.themeSlot,
    songTitle: songRow.title,
    artistName: artistRow.name,
    videoUrl,
    audioUrl,
    existingCard: existingCard ? getCardsBySongIds([songRow.id])[0] ?? existingCard : null,
    noAnimethemesMatch,
  };
});
