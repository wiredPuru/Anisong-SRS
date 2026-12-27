import { playedSongDetail } from "../../../utils/partyStore.ts";

/** One song from the phone's own log, with its show's openings and endings. */
export default defineEventHandler(async (event) => {
  const detail = await playedSongDetail(Number(getQuery(event).number));
  if (!detail) throw createError({ statusCode: 404, statusMessage: "That song has not been played" });
  return detail;
});
