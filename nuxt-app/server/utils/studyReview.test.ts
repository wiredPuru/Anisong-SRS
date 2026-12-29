import { describe, expect, it } from "vitest";
import { parseReviewBody } from "./studyReview.ts";

describe("parseReviewBody", () => {
  it.each([[{ title: "pass" }], [{ title: "fail", artist: "pass" }], [{ slot: "pass" }]])("accepts %j", (results) => {
    expect(parseReviewBody({ cardId: 4, results })).toEqual({ cardId: 4, results });
  });

  it.each([[{}], [null], ["4"], [{ results: { title: "pass" } }], [{ cardId: "4", results: { title: "pass" } }]])("rejects a body with no usable cardId %j", (body) => {
    expect(parseReviewBody(body)).toHaveProperty("error");
  });

  it.each([[undefined], [null], [{}], ["pass"], [{ title: "maybe" }], [{ "title+artist": "pass" }], [{ composer: "pass" }], [["pass"]]])("rejects results %j", (results) => {
    expect(parseReviewBody({ cardId: 4, results })).toHaveProperty("error");
  });
});
