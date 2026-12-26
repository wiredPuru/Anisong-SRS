import { servePartyClip } from "../../../utils/partyClip.ts";

/** The plain clip, for the host's own uncensored view of the current song. */
export default defineEventHandler(servePartyClip);
