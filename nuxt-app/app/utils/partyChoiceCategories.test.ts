import { describe, expect, it } from "vitest";
import type { PartyHostState } from "~/composables/usePartyHost";
import { choiceStatus, choiceUnavailable } from "./partyChoiceCategories";
import { sampleHostState } from "./testing/partyHostState";

const facts = { year: 2013, season: null, format: "TV", studios: [], averageScore: null, tags: [] };
const answer = { animeTitleEnglish: "Show", songTitle: "Song", artistName: "Unknown Artist", facts };
const host = (overrides: Partial<PartyHostState> = {}) => {
  const base = sampleHostState();
  return { ...base, queue: [{ ...base.queue[0]!, answer: answer as unknown as PartyHostState["queue"][number]["answer"] }], ...overrides };
};
const open = { category: "title" as const, question: "?", options: ["A", "B"], correct: 0, source: "claude" as const };

describe("choiceUnavailable", () => {
  it("offers only what is known about the song", () => {
    for (const category of ["title", "song", "year", "format"] as const) expect(choiceUnavailable(host(), category)).toBeNull();
    for (const category of ["artist", "studio", "score", "season"] as const) expect(choiceUnavailable(host(), category)).toBe("Not known for this song");
  });

  it("offers nothing once revealed or with no game", () => {
    expect(choiceUnavailable(host({ phase: "revealed" }), "title")).not.toBeNull();
    expect(choiceUnavailable(host({ queue: [], index: -1 }), "title")).not.toBeNull();
  });
});

describe("choiceStatus", () => {
  it("follows the question from writing to answers", () => {
    expect(choiceStatus(host())).toBeNull();
    expect(choiceStatus(host({ choicesLoading: true }))).toContain("writing");
    expect(choiceStatus(host({ choices: open, choicePicks: { 1: 0 } }))).toBe("1 of 0 answered");
    expect(choiceStatus(host({ choices: { ...open, source: "library" } }))).toContain("your library");
  });
});
