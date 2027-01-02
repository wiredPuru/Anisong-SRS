import { describe, expect, it } from "vitest";
import { isTemporaryLink } from "./partyOnlineLink";

describe("isTemporaryLink", () => {
  it("tells Cloudflare's temporary addresses from the host's own domain", () => {
    expect(isTemporaryLink("https://party-time.trycloudflare.com")).toBe(true);
    expect(isTemporaryLink("https://example.online")).toBe(false);
    expect(isTemporaryLink("https://trycloudflare.com.example.online")).toBe(false);
    expect(isTemporaryLink(null)).toBe(false);
  });
});
