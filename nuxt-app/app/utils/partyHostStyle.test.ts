import { describe, expect, it } from "vitest";
import { parseHostStyle } from "./partyHostStyle";

describe("parseHostStyle", () => {
  it("keeps a known style and falls back to classic", () => {
    expect(parseHostStyle("focused")).toBe("focused");
    for (const raw of ["classic", null, "", "old"]) expect(parseHostStyle(raw)).toBe("classic");
  });
});
