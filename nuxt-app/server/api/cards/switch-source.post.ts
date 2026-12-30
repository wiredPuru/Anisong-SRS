import { switchCardSource } from "../../utils/cardSourceSwitch.ts";

export default defineEventHandler(async (event) => {
  const { cardId } = ((await readBody(event).catch(() => null)) ?? {}) as { cardId?: unknown };
  if (typeof cardId !== "number" || !Number.isSafeInteger(cardId) || cardId < 1) {
    throw createError({ statusCode: 400, statusMessage: "cardId must be a positive integer" });
  }
  const result = await switchCardSource(cardId);
  if ("problem" in result) throw createError({ statusCode: 404, statusMessage: result.problem });
  return result;
});
