import { listPartyVideoReads, videoAnswerKey } from "../../../utils/partyVideoReads.ts";
import { listPartyVideoJobs, listPartyVideos } from "../../../utils/partyVideos.ts";

export default defineEventHandler(() => ({ videos: listPartyVideos().map((video) => ({ ...video, answers: videoAnswerKey(video.id)?.length ?? null })), jobs: listPartyVideoJobs(), reads: listPartyVideoReads() }));
