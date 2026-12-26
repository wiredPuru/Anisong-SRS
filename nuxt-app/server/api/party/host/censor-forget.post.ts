import { forgetPartyCensor } from "../../../utils/partyStore.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => null);
  const key = body?.key;
  if (typeof key !== "string" || !key) {
    throw createError({ statusCode: 400, statusMessage: "key is required and must be a string" });
  }
  forgetPartyCensor(key);
  return { forgotten: true };
});
