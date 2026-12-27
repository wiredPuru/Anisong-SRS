import { deleteSetList } from "../../../../utils/partySetLists.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) ?? {};
  if (!Number.isSafeInteger(body.id)) throw createError({ statusCode: 400, statusMessage: "id must be an integer" });
  return { deleted: deleteSetList(body.id) };
});
