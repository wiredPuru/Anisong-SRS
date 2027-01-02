import { afterEach, describe, expect, it } from "vitest";
import { keepAsAudio, playsAsAudio, stopKeepingAsAudio } from "./audioCards";

afterEach(() => stopKeepingAsAudio(7));

describe("playsAsAudio", () => {
  it("is off for a card nobody switched", () => {
    expect(playsAsAudio({ id: 7 })).toBe(false);
    expect(playsAsAudio({ id: 7, playsAsAudio: false })).toBe(false);
  });

  it("stays on for a card switched since the page loaded, and only that one", () => {
    keepAsAudio(7);
    expect(playsAsAudio({ id: 7, playsAsAudio: false })).toBe(true);
    expect(playsAsAudio({ id: 8, playsAsAudio: false })).toBe(false);
  });

  it("is on for a marked card until the mark is gone", () => {
    expect(playsAsAudio({ id: 7, playsAsAudio: true })).toBe(true);
    keepAsAudio(7);
    stopKeepingAsAudio(7);
    expect(playsAsAudio({ id: 7, playsAsAudio: false })).toBe(false);
  });
});
