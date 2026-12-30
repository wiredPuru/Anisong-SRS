import { setAnswerCardTheme } from "../../utils/mediaLibrary.ts";

export default defineEventHandler(async (event) => {
  const body = await readBody<{ value?: unknown }>(event).catch(() => null);
  const result = setAnswerCardTheme(body?.value);
  if ("error" in result) {
    throw createError({ statusCode: 400, statusMessage: result.error });
  }
  return result;
});
