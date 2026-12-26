import { describe, expect, it } from "vitest";
import { addUsage, censorPrompt, frameChunks, jpegSize, mergeCensorFrames, parseCensorReply, parseClaudeOutput, parseSavedBoxes, type CensorFrameBox } from "./partyCensorScan.ts";
import type { PartyAnswer } from "./partyGame.ts";

const SIZE = { width: 768, height: 432 };
const FRAMES = { first: 1, last: 30 };
const WHOLE = { x: 0, y: 0, w: 1, h: 1 };
const reply = (boxes: unknown) => JSON.stringify({ boxes });
const at = (frame: number, over: Partial<CensorFrameBox> = {}): CensorFrameBox => ({ frame, kind: "anime", x: 0.2, y: 0.3, w: 0.4, h: 0.2, ...over });

describe("jpegSize", () => {
  it("reads the size past other segments", () => {
    const bytes = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 17, 8, 1, 0xb0, 3, 0, 3];
    expect(jpegSize(Uint8Array.from(bytes))).toEqual(SIZE);
  });

  it("returns null for something else", () => {
    expect(jpegSize(Uint8Array.from([1, 2, 3]))).toBeNull();
  });
});

describe("frameChunks", () => {
  it("covers every frame once", () => {
    expect(frameChunks(130, 60)).toEqual([{ first: 1, last: 60 }, { first: 61, last: 120 }, { first: 121, last: 130 }]);
    expect(frameChunks(60, 60)).toEqual([{ first: 1, last: 60 }]);
    expect(frameChunks(0)).toEqual([]);
  });
});

describe("censorPrompt", () => {
  it("names the answer and the frame size", () => {
    const answer = { animeTitleEnglish: "A", animeTitleRomaji: "A", animeTitleNative: "星", songTitle: 'Say "hi"', artistName: "B" } as PartyAnswer;
    const prompt = censorPrompt(answer, FRAMES, SIZE);
    expect(prompt).toContain('["A","星"]');
    expect(prompt).toContain('"Say \\"hi\\""');
    expect(prompt).toContain("768x432");
  });
});

describe("parseCensorReply", () => {
  it("turns pixels into fractions, even inside a code fence", () => {
    const text = `\`\`\`json\n${reply([{ frame: 2, kind: "song", x1: 384, y1: 0, x2: 768, y2: 216 }])}\n\`\`\``;
    expect(parseCensorReply(text, FRAMES, SIZE)).toEqual([{ frame: 2, kind: "song", x: 0.5, y: 0, w: 0.5, h: 0.5 }]);
  });

  it("clamps to the picture and drops empty boxes and unknown frames", () => {
    const boxes = [
      { frame: 1, kind: "anime", x1: -50, y1: -50, x2: 9999, y2: 9999 },
      { frame: 1, kind: "anime", x1: 10, y1: 10, x2: 10, y2: 50 },
      { frame: 31, kind: "anime", x1: 0, y1: 0, x2: 50, y2: 50 },
    ];
    expect(parseCensorReply(reply(boxes), FRAMES, SIZE)).toEqual([{ frame: 1, kind: "anime", x: 0, y: 0, w: 1, h: 1 }]);
  });

  it("accepts an empty answer but refuses a malformed one", () => {
    expect(parseCensorReply(reply([]), FRAMES, SIZE)).toEqual([]);
    for (const bad of ["no text found", "{", "{}", reply([{ frame: 1 }]), reply([null])]) {
      expect(parseCensorReply(bad, FRAMES, SIZE), bad).toBeNull();
    }
  });
});

describe("mergeCensorFrames", () => {
  it("joins one still logo across frames, a step past each end and grown on every side", () => {
    // Frames 11 to 13 are 5.0s to 6.0s at two a second.
    expect(mergeCensorFrames([at(12), at(11), at(13)])).toEqual([{ start: 4.5, end: 6.5, x: 0.16, y: 0.26, w: 0.48, h: 0.28, kind: "anime" }]);
  });

  it("bridges a few missed frames but not a long gap", () => {
    expect(mergeCensorFrames([at(5), at(9)])).toHaveLength(1);
    expect(mergeCensorFrames([at(5), at(10)])).toHaveLength(2);
  });

  it("blurs the whole picture for as long as a title moves", () => {
    const sliding = [at(5, { y: 0, h: 0.1 }), at(6, { y: 0.2 }), at(7, { y: 0.4 }), at(8, { y: 0.4 })];
    expect(mergeCensorFrames(sliding)).toEqual([{ start: 1.5, end: 4, ...WHOLE, kind: "anime" }]);
  });

  it("treats a title that jumps elsewhere as moving", () => {
    expect(mergeCensorFrames([at(5), at(6, { x: 0, y: 0.9, w: 0.1, h: 0.1 })])).toEqual([{ start: 1.5, end: 3, ...WHOLE, kind: "anime" }]);
  });

  it("ignores Claude's own wobble", () => {
    expect(mergeCensorFrames([at(5), at(6, { x: 0.23, y: 0.28 })])[0]!.w).toBeLessThan(0.6);
  });

  it("blurs the whole picture for a large title, even one given in pieces", () => {
    expect(mergeCensorFrames([at(5, { w: 0.6, h: 0.4 })])[0]).toMatchObject(WHOLE);
    expect(mergeCensorFrames([at(5, { x: 0.1, y: 0.1, w: 0.2, h: 0.1 }), at(5, { x: 0.6, y: 0.6, w: 0.3, h: 0.2 })])).toEqual([{ start: 1.5, end: 2.5, ...WHOLE, kind: "anime" }]);
  });

  it("keeps credits in different places, and different kinds, apart", () => {
    const song = { kind: "song", w: 0.2, h: 0.1 } as const;
    expect(mergeCensorFrames([at(5, song), at(6, { ...song, x: 0.7, y: 0.8 })])).toHaveLength(2);
    expect(mergeCensorFrames([at(5), at(6, { kind: "song" })])).toHaveLength(2);
  });

  it("stays inside the clip's start and the picture", () => {
    expect(mergeCensorFrames([at(1, { x: 0, y: 0, w: 0.2, h: 0.1 })])).toEqual([{ start: 0, end: 0.5, x: 0, y: 0, w: 0.24, h: 0.14, kind: "anime" }]);
  });
});

describe("addUsage", () => {
  it("adds up the parts of one scan", () => {
    expect(addUsage({ inputTokens: 1, outputTokens: 2, costUsd: 0.25 }, { inputTokens: 10, outputTokens: 20, costUsd: 0.5 })).toEqual({ inputTokens: 11, outputTokens: 22, costUsd: 0.75 });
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
