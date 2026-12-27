import { getSetList, removeSetSong } from "../../../../utils/partySetLists.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) ?? {};
  if (!Number.isSafeInteger(body.id) || !Number.isSafeInteger(body.songId)) {
    throw createError({ statusCode: 400, statusMessage: "id and songId must be integers" });
  }
  removeSetSong(body.id, body.songId);
  return { setList: getSetList(body.id) };
});
