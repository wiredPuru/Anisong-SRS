import { describe, expect, it } from "vitest";
import { parsePartyDomain } from "./partyDomain.ts";

const read = (value: unknown) => parsePartyDomain(JSON.stringify(value));

describe("parsePartyDomain", () => {
  it("reads the address and its tunnel", () => {
    expect(read({ hostname: "play.example.online", tunnel: "gaq-party" })).toEqual({ hostname: "play.example.online", tunnel: "gaq-party" });
  });

  it("is null for anything that is not a plain address and tunnel", () => {
    expect(parsePartyDomain("not json")).toBeNull();
    expect(read(null)).toBeNull();
    expect(read({ hostname: "https://example.online", tunnel: "gaq-party" })).toBeNull();
    expect(read({ hostname: "example", tunnel: "gaq-party" })).toBeNull();
    expect(read({ hostname: "example.online" })).toBeNull();
    expect(read({ hostname: "example.online", tunnel: "--url" })).toBeNull();
  });
});
