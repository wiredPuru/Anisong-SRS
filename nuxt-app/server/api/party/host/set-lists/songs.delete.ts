import { getSetList, removeSetSong, skipMissingSong } from "../../../../utils/partySetLists.ts";

/** Takes out a song, or a `missing` one that a video named and the host gave up on. */
export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) ?? {};
  if (!Number.isSafeInteger(body.id) || !Number.isSafeInteger(body.songId ?? body.missing)) {
    throw createError({ statusCode: 400, statusMessage: "id and songId must be integers" });
  }
  if (body.songId === undefined) skipMissingSong(body.id, body.missing);
  else removeSetSong(body.id, body.songId);
  return { setList: getSetList(body.id) };
});
