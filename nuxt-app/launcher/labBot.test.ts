import { describe, expect, it } from "vitest";
import { mapLand, openLand, type LootTerrain } from "../shared/lootTerrain.ts";
import { botAnswer, botPick, botTask, botTurn, botWalk, type BotView } from "./labBot.ts";

const view = (over: Partial<BotView> = {}): BotView => ({
  phase: "guessing",
  loot: null,
  song: { number: 3 },
  skipVote: null,
  choices: null,
  typing: null,
  buzzer: { canBuzz: false },
  ...over,
});
const settings = { accuracy: 50, delay: 4, skips: true };
const truth = { anime: "Bleach", slot: "ED2-EN", song: "Rolling Star", artist: "YUI", choice: 1 };

describe("botTask", () => {
  it("answers whatever the phone is asking for", () => {
    expect(botTask(view(), true)).toBeNull();
    expect(botTask(view({ buzzer: { canBuzz: true } }), true)).toBe("buzz");
    expect(botTask(view({ typing: { fields: [], ready: false } }), true)).toBe("answer");
    expect(botTask(view({ typing: { fields: [], ready: true } }), true)).toBeNull();
    expect(botTask(view({ choices: { options: ["a"], guess: null, picked: null } }), true)).toBe("choice");
    expect(botTask(view({ choices: { options: ["a"], guess: null, picked: 0 } }), true)).toBeNull();
  });

  it("votes to skip once, and only when bots are told to", () => {
    const revealed = view({ phase: "revealed", skipVote: { voted: false } });
    expect(botTask(revealed, true)).toBe("skip");
    expect(botTask(revealed, false)).toBeNull();
    expect(botTask({ ...revealed, skipVote: { voted: true } }, true)).toBeNull();
  });
});

describe("botTurn", () => {
  it("thinks first, acts once, and thinks again on the next song", () => {
    const asking = view({ typing: { fields: [], ready: false } });
    const first = botTurn(asking, null, settings, 1000, () => 0.5);
    expect(first).toEqual({ memory: { key: "3:answer", at: 5000 }, act: null });
    expect(botTurn(asking, first.memory, settings, 4999).act).toBeNull();
    const done = botTurn(asking, first.memory, settings, 5000);
    expect(done.act).toBe("answer");
    expect(botTurn(asking, done.memory, settings, 999_999).act).toBeNull();
    expect(botTurn({ ...asking, song: { number: 4 } }, done.memory, settings, 6000, () => 0).memory).toEqual({ key: "4:answer", at: 7600 });
  });

  it("buzzes again later in a song that lets it", () => {
    const open = view({ buzzer: { canBuzz: true } });
    const done = botTurn(open, { key: "3:buzz", at: 100 }, settings, 100);
    expect(done).toEqual({ memory: { key: "3:buzz", at: 10_100 }, act: "buzz" });
  });
});

describe("botPick", () => {
  it("picks the right option, or any other one", () => {
    const four = { options: ["a", "b", "c", "d"], guess: null, picked: null };
    expect(botPick(four, 2, true)).toBe(2);
    for (const roll of [0, 0.4, 0.99]) expect(botPick(four, 2, false, () => roll)).not.toBe(2);
  });

  it("misses a number without leaving its range", () => {
    const year = { options: [], guess: { min: 1960, max: 2026 }, picked: null };
    expect(botPick(year, 2010, false, () => 0)).toBe(2011);
    expect(botPick(year, 2026, false, () => 0.99)).toBe(2018);
  });
});

describe("botAnswer", () => {
  it("fills only the boxes shown, with the slot as phones send it", () => {
    expect(botAnswer([{ id: "anime" }, { id: "slot" }], truth, () => true)).toEqual({ anime: "Bleach", slot: "ED2", song: "", artist: "" });
    expect(botAnswer([{ id: "slot" }], { ...truth, slot: "IN-204" }, () => true).slot).toBe("IN");
    expect(botAnswer([{ id: "song" }], truth, () => false).song).not.toBe("Rolling Star");
  });
});

describe("botWalk", () => {
  const box = { size: 1000, terrain: openLand(1000), speed: 200, me: { x: 100, y: 100 }, cards: [], bag: [], carry: 1 };
  const field = mapLand(box.terrain);
  const to = (x: number, y: number, card = false) => ({ route: [{ x, y }], card });

  it("follows its route no faster than a phone can", () => {
    expect(botWalk(box, field, to(500, 100), 0.5)).toEqual({ trip: to(500, 100), take: null, to: { x: 200, y: 100 } });
    expect(botWalk(box, field, to(150, 100), 5).to).toEqual({ x: 150, y: 100 });
  });

  it("goes for the nearest card and grabs it in reach, until the bag is full", () => {
    const cards = [{ id: 4, x: 900, y: 100 }, { id: 7, x: 100, y: 180 }];
    expect(botWalk({ ...box, cards }, field, to(500, 100), 0.1)).toMatchObject({ trip: to(100, 180, true), take: 7 });
    expect(botWalk({ ...box, cards: [cards[0]!] }, field, null, 0.1)).toMatchObject({ trip: to(900, 100, true), take: null });
    expect(botWalk({ ...box, cards, bag: [{}] }, field, to(500, 100), 0.1)).toMatchObject({ trip: to(500, 100), take: null });
  });

  it("does not turn back for a nearer card on the way to one", () => {
    const cards = [{ id: 4, x: 900, y: 100 }, { id: 7, x: 100, y: 400 }];
    expect(botWalk({ ...box, cards }, field, to(900, 100, true), 0.1).trip).toEqual(to(900, 100, true));
  });

  it("takes the bridge to a card on the other bank", () => {
    const terrain: LootTerrain = {
      ...box.terrain, id: 2,
      rivers: [{ width: 120, points: [[500, -100], [500, 1100]] }],
      bridges: [{ x: 500, y: 700, angle: 0, length: 230, width: 130 }],
    };
    const { trip } = botWalk({ ...box, terrain, cards: [{ id: 1, x: 800, y: 100 }] }, mapLand(terrain), null, 0.1);
    expect(trip.route.some(({ x, y }) => Math.abs(x - 500) < 120 && Math.abs(y - 700) < 60)).toBe(true);
    expect(trip.route.at(-1)).toEqual({ x: 800, y: 100 });
  });

  it("picks somewhere new on arriving, and does nothing else while the box is open", () => {
    expect(botWalk(box, field, to(105, 100), 0.1, () => 0.9).trip).toEqual(to(900, 900));
    expect(botTask(view({ loot: "looting", buzzer: { canBuzz: true } }), true)).toBeNull();
  });
});
