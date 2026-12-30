import { recordRound } from "../../utils/study.ts";
import { parseReviewBody } from "../../utils/studyReview.ts";

export default defineEventHandler(async (event) => {
  const parsed = parseReviewBody(await readBody(event));
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }

  const saved = recordRound(parsed.cardId, parsed.results, parsed.schedule);
  if ("notFound" in saved) {
    throw createError({ statusCode: 404, statusMessage: "Card not found" });
  }

  return saved;
});
