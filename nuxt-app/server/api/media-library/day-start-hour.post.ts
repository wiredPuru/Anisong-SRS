import { setDayStartHour } from "../../utils/mediaLibrary.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody<{ hour?: unknown }>(event).catch(() => null);
  const result = setDayStartHour(body?.hour);
  if ("error" in result) {
    throw createError({ statusCode: 400, statusMessage: result.error });
  }
  return result;
});
