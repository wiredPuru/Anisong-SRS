import { describe, expect, it } from "vitest";
import { lastPart, replaceLastPart } from "./lastPart";

describe("answers with several names", () => {
  it("searches only the name being typed", () => {
    expect(lastPart("Aimer")).toBe("Aimer");
    expect(lastPart("LiSA, Aim")).toBe("Aim");
    expect(lastPart("LiSA,")).toBe("");
  });

  it("replaces only the name being typed", () => {
    expect(replaceLastPart("Aim", "Aimer")).toBe("Aimer");
    expect(replaceLastPart("LiSA ,Aim", "Aimer")).toBe("LiSA, Aimer");
    expect(replaceLastPart("LiSA, Uru, Aim", "Aimer")).toBe("LiSA, Uru, Aimer");
  });
});
