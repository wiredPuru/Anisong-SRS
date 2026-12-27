import { createSetList } from "../../../../utils/partySetLists.ts";

export default defineEventHandler(async (event) => {
  const result = createSetList((await readBody(event).catch(() => null))?.name);
  if ("error" in result) throw createError({ statusCode: result.status, statusMessage: result.error });
  return result;
});
