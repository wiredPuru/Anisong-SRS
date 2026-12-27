import { listPartyVideoJobs, listPartyVideos } from "../../../utils/partyVideos.ts";

export default defineEventHandler(() => ({ videos: listPartyVideos(), jobs: listPartyVideoJobs() }));
