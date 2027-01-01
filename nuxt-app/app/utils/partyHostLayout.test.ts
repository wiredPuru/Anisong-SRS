import { describe, expect, it } from "vitest";
import { defaultHostLayout, isDefaultLayout, movePanel, panelHidden, parseHiddenPanels, parseHostLayout, stepPanel } from "./partyHostLayout";

const all = () => true;

describe("hidden host panels", () => {
  it("ignores unknown panels, duplicates and the separate phone preference", () => {
    expect(parseHiddenPanels('["addSongs","phone","gameModes","addSongs","old"]')).toEqual(["addSongs", "gameModes"]);
    for (const raw of [null, "bad", "{}", "[]"]) expect(parseHiddenPanels(raw)).toEqual([]);
  });

  it("keeps New game accessible when Song info is hidden", () => {
    expect(panelHidden("songInfo", ["songInfo"], false)).toBe(false);
    expect(panelHidden("songInfo", ["songInfo"], true)).toBe(true);
    expect(panelHidden("addSongs", ["addSongs"], false)).toBe(true);
  });
});

describe("parseHostLayout", () => {
  it("falls back to the default for nothing or garbage", () => {
    for (const raw of [null, "nope", "{}", "[[],[]]", '[["queue"],1,[]]']) expect(parseHostLayout(raw)).toEqual(defaultHostLayout());
  });

  it("drops unknown and repeated panels and brings missing ones back", () => {
    const layout = parseHostLayout('[["effects","nope","effects","toString"],["queue"],["queue"]]');
    expect(layout[0]).toEqual(["effects", "endless", "addSongs", "gameModes"]);
    expect(layout.flat().sort()).toEqual(defaultHostLayout().flat().sort());
  });

  it("places Game modes after Add songs in older layouts and remembers a later move", () => {
    const layout = parseHostLayout('[["endless","queue"],["songInfo","addSongs","pinned","transport"],["scoreboard","effects","phone"]]');
    expect(layout[1]).toEqual(["songInfo", "addSongs", "gameModes", "pinned", "transport"]);
    const moved = movePanel(layout, "gameModes", 2, "effects");
    expect(parseHostLayout(JSON.stringify(moved))).toEqual(moved);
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
    expect(movePanel(defaultHostLayout(), "scoreboard", 1, null)).toEqual([["endless", "addSongs", "gameModes", "queue"], ["songInfo", "pinned", "transport", "scoreboard"], ["effects", "phone"]]);
  });

  it("changes nothing when dropped on itself or outside the columns", () => {
    expect(isDefaultLayout(movePanel(defaultHostLayout(), "scoreboard", 2, "scoreboard"))).toBe(true);
    expect(isDefaultLayout(movePanel(defaultHostLayout(), "scoreboard", 3, null))).toBe(true);
    expect(isDefaultLayout(movePanel(defaultHostLayout(), "scoreboard", 2, "effects"))).toBe(true);
  });
});

describe("stepPanel", () => {
  it("steps up, down and sideways, stopping at the edges", () => {
    expect(stepPanel(defaultHostLayout(), "scoreboard", "down", all)[2]).toEqual(["effects", "scoreboard", "phone"]);
    expect(stepPanel(defaultHostLayout(), "effects", "up", all)[2]).toEqual(["effects", "scoreboard", "phone"]);
    expect(stepPanel(defaultHostLayout(), "effects", "left", all)[1]).toEqual(["songInfo", "pinned", "transport", "effects"]);
    for (const [id, step] of [["scoreboard", "up"], ["phone", "down"], ["effects", "right"], ["queue", "left"]] as const) {
      expect(isDefaultLayout(stepPanel(defaultHostLayout(), id, step, all))).toBe(true);
    }
  });

  it("does not count a panel that is not showing", () => {
    expect(isDefaultLayout(stepPanel(defaultHostLayout(), "addSongs", "up", (id) => id !== "endless"))).toBe(true);
  });
});
