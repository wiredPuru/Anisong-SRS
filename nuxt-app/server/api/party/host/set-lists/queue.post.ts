import { setListEntries } from "../../../../utils/partySetLists.ts";
import { queueSetList } from "../../../../utils/partyStore.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) ?? {};
  if (!["now", "next", "end"].includes(body.when)) throw createError({ statusCode: 400, statusMessage: "when must be now, next or end" });
  const songs = Number.isSafeInteger(body.id) ? setListEntries(body.id) : [];
  if (!songs.length) throw createError({ statusCode: 404, statusMessage: "That set list has no songs." });
  const result = queueSetList(songs, body.when);
  if (result.skipped === songs.length) throw createError({ statusCode: 409, statusMessage: "None of its songs has a clip that can play right now." });
  return result;
});
