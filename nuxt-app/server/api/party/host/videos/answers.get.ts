import { findPartyItemByToken } from "../../../../utils/partyStore.ts";
import { listPartyVideoReads, videoAnswerKey } from "../../../../utils/partyVideoReads.ts";

/** The answer key of the video in the game named by `t`, and how reading it is going. */
export default defineEventHandler((event) => {
  const token = getQuery(event).t;
  const id = typeof token === "string" ? findPartyItemByToken(token)?.video?.id : undefined;
  if (!id) throw createError({ statusCode: 404, statusMessage: "Video not found" });
  return { id, answers: videoAnswerKey(id), read: listPartyVideoReads().find((read) => read.id === id) ?? null };
});
