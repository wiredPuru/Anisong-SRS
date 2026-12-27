import { renameSetList } from "../../../../utils/partySetLists.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event).catch(() => null)) ?? {};
  if (!Number.isSafeInteger(body.id)) throw createError({ statusCode: 400, statusMessage: "id must be an integer" });
  const result = renameSetList(body.id, body.name);
  if ("error" in result) throw createError({ statusCode: result.status, statusMessage: result.error });
  return result;
});
