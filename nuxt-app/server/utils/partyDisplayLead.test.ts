import { describe, expect, it } from "vitest";
import { nextDisplayLead, parseDisplayReporter } from "./partyDisplayLead.ts";

const a = { id: "a", fit: true };
const b = { id: "b", fit: true };

describe("nextDisplayLead", () => {
  it("follows the first display and ignores a second one", () => {
    const first = nextDisplayLead(null, a, 0);
    expect(first).toEqual({ lead: { ...a, at: 0 }, accepted: true });
    const second = nextDisplayLead(first.lead, b, 500);
    expect(second).toEqual({ lead: first.lead, accepted: false });
    expect(nextDisplayLead(second.lead, a, 1000)).toEqual({ lead: { ...a, at: 1000 }, accepted: true });
  });
  it("hands over once the leader has gone quiet", () => {
    const lead = { ...a, at: 0 };
    expect(nextDisplayLead(lead, b, 3000).accepted).toBe(false);
    expect(nextDisplayLead(lead, b, 3001).lead.id).toBe("b");
  });
  it("hands over from a hidden or stuck leader only to one that is neither", () => {
    const lead = { id: "a", fit: false, at: 0 };
    expect(nextDisplayLead(lead, { id: "b", fit: false }, 100).accepted).toBe(false);
    const taken = nextDisplayLead(lead, b, 100);
    expect(taken.accepted).toBe(true);
    expect(nextDisplayLead(taken.lead, { id: "a", fit: false }, 200).accepted).toBe(false);
  });
  it("keeps following a hidden display when it is the only one", () => {
    expect(nextDisplayLead({ ...a, at: 0 }, { id: "a", fit: false }, 1000).accepted).toBe(true);
  });
  it("lets a display that names itself take over from an old page", () => {
    const old = nextDisplayLead(null, parseDisplayReporter({}), 0);
    expect(old.accepted).toBe(true);
    const named = nextDisplayLead(old.lead, a, 100);
    expect(named.accepted).toBe(true);
    expect(nextDisplayLead(named.lead, parseDisplayReporter({}), 200).accepted).toBe(false);
  });
});

describe("parseDisplayReporter", () => {
  it("is fit only when named, visible, and playing properly", () => {
    expect(parseDisplayReporter({ display: "a", visible: true, blocked: false })).toEqual({ id: "a", fit: true });
    for (const extra of [{ visible: false }, { visible: undefined }, { blocked: true }, { failed: true }]) {
      expect(parseDisplayReporter({ display: "a", visible: true, ...extra })).toEqual({ id: "a", fit: false });
    }
  });
  it.each([null, undefined, 3, {}, { display: "" }, { display: 4 }, { display: "x".repeat(65), visible: true }])("has no name for %j", (input) => {
    expect(parseDisplayReporter(input)).toEqual({ id: null, fit: false });
  });
});
