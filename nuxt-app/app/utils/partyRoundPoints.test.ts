import { describe, expect, it } from "vitest";
import { roundPointsByRow, signedPoints } from "./partyRoundPoints";

describe("roundPointsByRow", () => {
  it("gives a team its members' points together", () => {
    const memberRows = [{ id: 1, name: "Aki", score: 4 }, { id: 2, name: "Bea", score: 1 }];
    const rows = [{ id: -1, name: "Reds", score: 5, members: ["Aki", "Bea"], memberRows }, { id: 3, name: "Cid", score: 0 }];
    const round = roundPointsByRow(rows, [{ id: 1, name: "Aki", points: 3, marks: [] }, { id: 2, name: "Bea", points: -1, marks: [] }]);
    expect([round.get(-1), round.get(1), round.get(2), round.get(3)]).toEqual([2, 3, -1, undefined]);
  });
});

describe("signedPoints", () => {
  it("always carries a sign", () => {
    expect([signedPoints(2), signedPoints(-3)]).toEqual(["+2", "\u22123"]);
  });
});
