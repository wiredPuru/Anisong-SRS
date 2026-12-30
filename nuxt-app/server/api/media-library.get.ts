import { countAnimeMissingDetails } from "../utils/animeDetailsBackfill.ts";
import { countCardsToRefresh } from "../utils/cardSourceRefresh.ts";
import { countAnimeMissingLinks } from "../utils/animethemesLinkBackfill.ts";
import { countUncheckedSongs } from "../utils/animethemesMatch.ts";
import { countAnimeMissingCover } from "../utils/coverBackfill.ts";
import { countAnimeCoversNotLocal } from "../utils/coverSaveLocal.ts";
import {
  getAutoDownload,
  getOfflineMode,
  getPlayableOfflineOnly,
  getThemesOnly,
  getIncludeInsertSongs,
  getJapaneseBreakdown,
  getAfterAnswer,
  getAnswerCardTheme,
  getBoxOneStreakRequired,
  getDayStartHour,
  getClipSource,
  getDefaultDownloadFolder,
  getLibraryPaths,
  getPlaybackMode,
  getStreamCacheMaxBytes,
} from "../utils/mediaLibrary.ts";
import { getStreamCacheDir } from "../utils/streamCache.ts";

export default defineEventHandler(() => {
  return {
    libraryPaths: getLibraryPaths(),
    defaultDownloadFolder: getDefaultDownloadFolder(),
    boxOneStreakRequired: getBoxOneStreakRequired(),
    dayStartHour: getDayStartHour(),
    streamCacheMaxBytes: getStreamCacheMaxBytes(),
    streamCachePath: getStreamCacheDir(),
    playbackMode: getPlaybackMode(),
    autoDownload: getAutoDownload(),
    japaneseBreakdown: getJapaneseBreakdown(),
    afterAnswer: getAfterAnswer(),
    answerCardTheme: getAnswerCardTheme(),
    offlineMode: getOfflineMode(),
    playableOfflineOnly: getPlayableOfflineOnly(),
    themesOnly: getThemesOnly(),
    includeInsertSongs: getIncludeInsertSongs(),
    clipSource: getClipSource(),
    missingCoverCount: countAnimeMissingCover(),
    coversNotLocalCount: countAnimeCoversNotLocal(),
    missingAnimeDetailsCount: countAnimeMissingDetails(),
    animethemesUncheckedCount: countUncheckedSongs(),
    animethemesMissingLinkCount: countAnimeMissingLinks(),
    animethemesSourcedCardCount: countCardsToRefresh(),
  };
});
