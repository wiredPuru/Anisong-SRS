import { describe, expect, it } from "vitest";
import { defaultHostLayout, isDefaultLayout, movePanel, parseHostLayout, stepPanel } from "./partyHostLayout";

const all = () => true;

describe("parseHostLayout", () => {
  it("falls back to the default for nothing or garbage", () => {
    for (const raw of [null, "nope", "{}", "[[],[]]", '[["queue"],1,[]]']) expect(parseHostLayout(raw)).toEqual(defaultHostLayout());
  });

  it("drops unknown and repeated panels and brings missing ones back", () => {
    const layout = parseHostLayout('[["effects","nope","effects","toString"],["queue"],["queue"]]');
    expect(layout[0]).toEqual(["effects", "endless", "addSongs"]);
    expect(layout.flat().sort()).toEqual(defaultHostLayout().flat().sort());
  });

  it("keeps an emptied column empty", () => {
    const moved = defaultHostLayout()[2]!.reduce((layout, id) => movePanel(layout, id, 1, null), defaultHostLayout());
    expect(parseHostLayout(JSON.stringify(moved))).toEqual(moved);
    expect(moved[2]).toEqual([]);
  });
});

describe("movePanel", () => {
  it("moves across columns above a panel or to the bottom", () => {
    expect(movePanel(defaultHostLayout(), "effects", 1, "pinned")[1]).toEqual(["songInfo", "effects", "pinned", "transport"]);
    expect(movePanel(defaultHostLayout(), "scoreboard", 1, null)).toEqual([["endless", "addSongs", "queue"], ["songInfo", "pinned", "transport", "scoreboard"], ["rules", "effects", "phone"]]);
  });

  it("changes nothing when dropped on itself or outside the columns", () => {
    expect(isDefaultLayout(movePanel(defaultHostLayout(), "rules", 2, "rules"))).toBe(true);
    expect(isDefaultLayout(movePanel(defaultHostLayout(), "rules", 3, null))).toBe(true);
    expect(isDefaultLayout(movePanel(defaultHostLayout(), "rules", 2, "effects"))).toBe(true);
  });
});

describe("stepPanel", () => {
  it("steps up, down and sideways, stopping at the edges", () => {
    expect(stepPanel(defaultHostLayout(), "scoreboard", "down", all)[2]).toEqual(["rules", "scoreboard", "effects", "phone"]);
    expect(stepPanel(defaultHostLayout(), "effects", "up", all)[2]).toEqual(["scoreboard", "effects", "rules", "phone"]);
    expect(stepPanel(defaultHostLayout(), "rules", "left", all)[1]).toEqual(["songInfo", "pinned", "transport", "rules"]);
    for (const [id, step] of [["scoreboard", "up"], ["phone", "down"], ["effects", "right"], ["queue", "left"]] as const) {
      expect(isDefaultLayout(stepPanel(defaultHostLayout(), id, step, all))).toBe(true);
    }
  });

  it("does not count a panel that is not showing", () => {
    expect(isDefaultLayout(stepPanel(defaultHostLayout(), "addSongs", "up", (id) => id !== "endless"))).toBe(true);
  });
});
