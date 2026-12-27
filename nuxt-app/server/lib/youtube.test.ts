import { describe, expect, it } from "vitest";
import { createProgressReader, parseVideoInfo, parseYoutubeId, toolErrorMessage } from "./youtube.ts";

const ID = "fS_LDSygYb4";

describe("parseYoutubeId", () => {
  it("reads every shape of YouTube link", () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://www.youtube.com/watch?list=PL1&v=${ID}&t=30s`,
      `youtube.com/watch?v=${ID}`,
      ` https://youtu.be/${ID}?si=abc `,
      `https://m.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `https://www.youtube.com/embed/${ID}`,
    ]) expect(parseYoutubeId(link)).toBe(ID);
  });

  it("refuses anything else", () => {
    for (const link of ["", "hello", "https://example.com/watch?v=fS_LDSygYb4", "https://youtube.com.evil.test/watch?v=fS_LDSygYb4", "https://www.youtube.com/@Akaki_", "https://youtu.be/short", "--exec=rm"]) {
      expect(parseYoutubeId(link)).toBeNull();
    }
  });
});

describe("parseVideoInfo", () => {
  it("keeps the title, channel and length", () => {
    expect(parseVideoInfo(JSON.stringify({ title: "Quiz", channel: "Akaki", duration: 1553, extra: 1 }))).toEqual({ title: "Quiz", channel: "Akaki", duration: 1553 });
    expect(parseVideoInfo(JSON.stringify({ title: "Quiz", uploader: "Someone", duration: 5 }))).toMatchObject({ channel: "Someone" });
  });

  it("refuses live, endless and unreadable videos", () => {
    expect(parseVideoInfo(JSON.stringify({ title: "Live", is_live: true, duration: 5 }))).toHaveProperty("error");
    expect(parseVideoInfo(JSON.stringify({ title: "Long", duration: 7 * 3600 }))).toHaveProperty("error");
    expect(parseVideoInfo(JSON.stringify({ title: "No length" }))).toHaveProperty("error");
    expect(parseVideoInfo("nope")).toHaveProperty("error");
  });
});

describe("createProgressReader", () => {
  it("fills once across picture and sound, even with split lines", () => {
    const seen: number[] = [];
    const read = createProgressReader((percent) => seen.push(percent));
    read("[info] hello\ngaq-progress   0.0%\ngaq-prog");
    read("ress  50.0%\ngaq-progress 100.0%\n");
    read("gaq-progress   0.0%\ngaq-progress 100.0%\n");
    expect(seen).toEqual([0, 45, 90, 90, 99]);
  });
});

it("toolErrorMessage keeps only what went wrong", () => {
  expect(toolErrorMessage(`WARNING: x\nERROR: [youtube] ${ID}: Video unavailable. This video is private\n`)).toBe("Video unavailable. This video is private");
  expect(toolErrorMessage("")).toBe("YouTube would not give that video.");
});
