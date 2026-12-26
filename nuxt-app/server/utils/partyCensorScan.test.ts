import { describe, expect, it } from "vitest";
import { censorPrompt, jpegSize, mergeCensorFrames, parseCensorReply, parseClaudeOutput, parseSavedBoxes, type CensorFrameBox } from "./partyCensorScan.ts";
import type { PartyAnswer } from "./partyGame.ts";

const SIZE = { width: 768, height: 432 };
const reply = (boxes: unknown) => JSON.stringify({ boxes });
const at = (frame: number, over: Partial<CensorFrameBox> = {}): CensorFrameBox => ({ frame, kind: "anime", x: 0.2, y: 0.3, w: 0.5, h: 0.2, ...over });

describe("jpegSize", () => {
  it("reads the size past other segments", () => {
    const bytes = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 17, 8, 1, 0xb0, 3, 0, 3];
    expect(jpegSize(Uint8Array.from(bytes))).toEqual(SIZE);
  });

  it("returns null for something else", () => {
    expect(jpegSize(Uint8Array.from([1, 2, 3]))).toBeNull();
  });
});

describe("censorPrompt", () => {
  it("names the answer and the frame size", () => {
    const answer = { animeTitleEnglish: "A", animeTitleRomaji: "A", animeTitleNative: "星", songTitle: 'Say "hi"', artistName: "B" } as PartyAnswer;
    const prompt = censorPrompt(answer, 30, SIZE);
    expect(prompt).toContain('["A","星"]');
    expect(prompt).toContain('"Say \\"hi\\""');
    expect(prompt).toContain("768x432");
  });
});

describe("parseCensorReply", () => {
  it("turns pixels into fractions, even inside a code fence", () => {
    const text = `\`\`\`json\n${reply([{ frame: 2, kind: "song", x1: 384, y1: 0, x2: 768, y2: 216 }])}\n\`\`\``;
    expect(parseCensorReply(text, 30, SIZE)).toEqual([{ frame: 2, kind: "song", x: 0.5, y: 0, w: 0.5, h: 0.5 }]);
  });

  it("clamps to the picture and drops empty boxes and unknown frames", () => {
    const boxes = [
      { frame: 1, kind: "anime", x1: -50, y1: -50, x2: 9999, y2: 9999 },
      { frame: 1, kind: "anime", x1: 10, y1: 10, x2: 10, y2: 50 },
      { frame: 31, kind: "anime", x1: 0, y1: 0, x2: 50, y2: 50 },
    ];
    expect(parseCensorReply(reply(boxes), 30, SIZE)).toEqual([{ frame: 1, kind: "anime", x: 0, y: 0, w: 1, h: 1 }]);
  });

  it("accepts an empty answer but refuses a malformed one", () => {
    expect(parseCensorReply(reply([]), 30, SIZE)).toEqual([]);
    for (const bad of ["no text found", "{", "{}", reply([{ frame: 1 }]), reply([null])]) {
      expect(parseCensorReply(bad, 30, SIZE), bad).toBeNull();
    }
  });
});

describe("mergeCensorFrames", () => {
  it("joins one logo across frames, a step and a half past each end", () => {
    // Frames 11 to 13 are 10s to 12s at one a second.
    const [box, ...rest] = mergeCensorFrames([at(12), at(11), at(13)]);
    expect(rest).toEqual([]);
    expect(box).toMatchObject({ start: 8.5, end: 13.5, kind: "anime" });
    expect(box!.x).toBeLessThan(0.2);
    expect(box!.w).toBeCloseTo(0.55);
  });

  it("bridges one missed frame but not a longer gap", () => {
    expect(mergeCensorFrames([at(5), at(7)])).toHaveLength(1);
    expect(mergeCensorFrames([at(5), at(8)])).toHaveLength(2);
  });

  it("keeps different places and kinds apart", () => {
    expect(mergeCensorFrames([at(5), at(6, { x: 0, y: 0.9, w: 0.1, h: 0.1 })])).toHaveLength(2);
    expect(mergeCensorFrames([at(5), at(6, { kind: "song" })])).toHaveLength(2);
  });

  it("stays inside the clip's start and the picture", () => {
    expect(mergeCensorFrames([at(1, { x: 0, y: 0, w: 1, h: 1 })])).toEqual([{ start: 0, end: 1.5, x: 0, y: 0, w: 1, h: 1, kind: "anime" }]);
  });
});

describe("parseSavedBoxes", () => {
  it("drops malformed entries", () => {
    const good = { start: 0, end: 1, x: 0, y: 0, w: 1, h: 1, kind: "anime" };
    expect(parseSavedBoxes([good, { ...good, x: "0" }, { ...good, kind: "?" }, null])).toEqual([good]);
    expect(parseSavedBoxes("x")).toEqual([]);
  });
});

describe("parseClaudeOutput", () => {
  const line = (event: object) => JSON.stringify(event);

  it("reads the answer and adds cached input to the usage", () => {
    const output = [
      line({ type: "system" }),
      line({ type: "result", subtype: "success", is_error: false, result: "{}", total_cost_usd: 0.04, usage: { input_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 20, output_tokens: 30 } }),
      "",
    ].join("\n");
    expect(parseClaudeOutput(output)).toEqual({ text: "{}", usage: { inputTokens: 125, outputTokens: 30, costUsd: 0.04 } });
  });

  it("passes on an error, and returns null with no result line", () => {
    expect(parseClaudeOutput(line({ type: "result", subtype: "success", is_error: true, result: "Usage limit reached" }))).toEqual({ error: "Usage limit reached" });
    expect(parseClaudeOutput("not json\n")).toBeNull();
  });
});
