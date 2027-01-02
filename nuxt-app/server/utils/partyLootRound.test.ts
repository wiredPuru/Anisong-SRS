import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { terrainLook } from "../../shared/lootTerrain.ts";
import type { PartyLootStatus, PartyQueueItem } from "./partyGame.ts";
import { DEFAULT_LOOT_SETUP, type LootSetup } from "./partyLootSetup.ts";

const game = vi.hoisted(() => ({
  loot: null as unknown,
  scoreboard: { players: [{ id: 1, name: "Mika" }, { id: 2, name: "Ren" }] },
}));
const stored = vi.hoisted(() => [] as LootSetup[]);
const quizzes = vi.hoisted(() => [] as PartyQueueItem[][]);
const finds = vi.hoisted(() => [] as { found: (total: number) => boolean; give: (found: ReturnType<typeof songs>) => void; fail: (error: Error) => void }[]);

vi.mock("./partyStore.ts", () => ({ getPartyState: () => game, setPartyLoot: (status: unknown) => (game.loot = status), playLootedSongs: (songs: PartyQueueItem[]) => quizzes.push(songs) }));
vi.mock("./partySettingsStore.ts", () => ({ loadLootSetup: () => DEFAULT_LOOT_SETUP, storeLootSetup: (setup: LootSetup) => stored.push(setup) }));
vi.mock("./partyLootSongs.ts", () => ({
  findLootSongs: (_setup: LootSetup, found: (total: number) => boolean) => new Promise((give, fail) => finds.push({ found, give, fail })),
}));

// An open field, so players can be walked straight to a card.
vi.mock("../../shared/lootTerrain.ts", async (load) => {
  const real = await load<typeof import("../../shared/lootTerrain.ts")>();
  return { ...real, makeTerrain: (size: number, seed: number) => ({ ...real.openLand(size), id: (seed ^ size) >>> 0 }) };
});

const { closeLoot, finishLoot, lootBags, lootStage, openLoot, startLoot, startLootQuiz, walkLoot } = await import("./partyLoot.ts");

const songs = (...titles: string[]) => ({ titles, songs: titles.map((title, n) => ({ cardId: n, answer: { animeTitleEnglish: `${title} Season 2` } }) as PartyQueueItem) });
const status = () => game.loot as PartyLootStatus | null;
const step = (id: number, more: { take?: number; drop?: number } = {}, target: { x: number; y: number } | null = null) =>
  walkLoot(id, { target, take: more.take ?? null, drop: more.drop ?? null, map: null })!;
const settle = () => vi.advanceTimersByTimeAsync(0);

/** Opens a box holding these songs, with both players in it. */
async function filled(...titles: string[]) {
  openLoot({ ...DEFAULT_LOOT_SETUP, titles: 5, towers: 0, carry: 1, seconds: 60 });
  finds.at(-1)!.give(songs(...titles));
  await settle();
  step(1);
  step(2);
}

/** Walks a player onto a card. */
async function reach(id: number, card: number) {
  for (let n = 0; n < 40; n += 1) {
    await vi.advanceTimersByTimeAsync(250);
    const view = step(id);
    const goal = view.cards.find((entry) => entry.id === card);
    if (!goal) throw new Error("card out of sight");
    const { me } = step(id, {}, goal);
    if (Math.hypot(me.x - goal.x, me.y - goal.y) < 2) return;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  // Everyone lands in the middle, where every card is in sight.
  vi.spyOn(Math, "random").mockReturnValue(0.5);
});
afterEach(() => {
  closeLoot();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a looting round", () => {
  it("lets players walk while songs are found, and shows no cards before the start", async () => {
    openLoot();
    finds.at(-1)!.found(3);
    expect(status()).toMatchObject({ phase: "preparing", wanted: 60, found: 3 });
    expect(step(1)).toMatchObject({ phase: "preparing", cards: [], msLeft: null });
    expect(startLoot()).toBe(false);
    finds.at(-1)!.give(songs("A", "B"));
    await settle();
    expect(status()).toMatchObject({ phase: "ready", found: 2, error: null });
    expect(step(1).cards).toEqual([]);
    expect(startLoot()).toBe(true);
    expect(step(1).cards).toHaveLength(2);
    expect(step(1).msLeft).toBe(90_000);
  });

  it("sends the map once, and again when it changed", async () => {
    openLoot();
    const { id } = step(1).terrain!;
    const again = (map: number) => walkLoot(1, { target: null, take: null, drop: null, map })!.terrain;
    expect(again(id)).toBeNull();
    finds.at(-1)!.give(songs("A", "B"));
    await settle();
    expect(again(id)!.id).not.toBe(id);
  });

  it("opens on a map of another kind than the one before", () => {
    vi.mocked(Math.random).mockRestore();
    const looks = Array.from({ length: 12 }, () => {
      openLoot();
      return step(1).terrain!.id;
    }).map((id) => terrainLook((id ^ step(1).size) >>> 0));
    looks.slice(1).forEach((look, n) => {
      expect(look.layout).not.toBe(looks[n]!.layout);
      expect(look.theme).not.toBe(looks[n]!.theme);
    });
  });

  it("keeps each bag secret from the other player", async () => {
    await filled("Alpha", "Beta");
    startLoot();
    await reach(1, 0);
    expect(step(1, { take: 0 })).toMatchObject({ took: "taken", bag: [{ id: 0, title: "Alpha" }] });
    await reach(2, 1);
    const other = step(2);
    expect(other.cards.map(({ id }) => id)).toEqual([1]);
    expect(JSON.stringify(other)).not.toContain("Alpha");
  });

  it("tells the host who holds what, and the big screen only the map", async () => {
    await filled("Alpha", "Beta");
    expect(lootStage()).toMatchObject({ phase: "ready", cards: [], msLeft: null });
    startLoot();
    await reach(1, 0);
    step(1, { take: 0 });
    expect(lootBags()).toMatchObject({ left: 1, players: [{ name: "Mika", bag: ["Alpha"] }, { name: "Ren", bag: [] }] });
    const stage = lootStage()!;
    expect(stage.cards.map(Object.keys)).toEqual([["id", "x", "y", "tower"]]);
    expect(Object.keys(stage).sort()).toEqual(["cards", "msLeft", "phase", "size", "terrain"]);
    expect(JSON.stringify(stage)).not.toContain("Mika");
    closeLoot();
    expect([lootBags(), lootStage()]).toEqual([null, null]);
  });

  it("stops everyone when the time is up, with what they hold", async () => {
    await filled("Alpha", "Beta");
    startLoot();
    await reach(1, 0);
    step(1, { take: 0 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(status()).toMatchObject({ phase: "over", endsAt: null });
    const { me } = step(1);
    expect(step(1, { drop: 0 }, { x: me.x + 200, y: me.y })).toMatchObject({ me, cards: [], bag: [{ id: 0 }], msLeft: null });
  });

  it("makes a quiz of the collected songs only, each with its owner and bonus", async () => {
    await filled("Alpha", "Beta", "Gamma");
    startLoot();
    await reach(1, 0);
    step(1, { take: 0 });
    await reach(2, 2);
    step(2, { take: 2 });
    expect(startLootQuiz()).toBe(false);
    finishLoot();
    expect(startLootQuiz()).toBe(true);
    expect(quizzes.at(-1)).toMatchObject([{ cardId: 0, loot: { playerId: 1, bonus: 1 } }, { cardId: 2, loot: { playerId: 2, bonus: 1 } }]);
    expect([lootBags(), startLootQuiz()]).toEqual([null, false]);
  });

  it("plays only as many as asked, one from each player first, and remembers the size", async () => {
    await filled("Alpha", "Beta", "Gamma");
    startLoot();
    await reach(1, 0);
    step(1, { take: 0 });
    await reach(1, 1);
    step(1, { take: 1 });
    await reach(2, 2);
    step(2, { take: 2 });
    finishLoot();
    expect(startLootQuiz(2)).toBe(true);
    expect(quizzes.at(-1)!.map((item) => item.loot!.playerId).sort()).toEqual([1, 2]);
    expect(stored.at(-1)).toMatchObject({ quiz: 2 });
  });

  it("has no quiz when nobody collected anything, and keeps the box open", async () => {
    await filled("Alpha");
    startLoot();
    finishLoot();
    expect(startLootQuiz()).toBe(false);
    expect(status()!.phase).toBe("over");
  });

  it("can be ended early, and only once", async () => {
    await filled("Alpha");
    finishLoot();
    expect(status()!.phase).toBe("ready");
    startLoot();
    finishLoot();
    expect(status()!.phase).toBe("over");
    expect(startLoot()).toBe(false);
  });

  it("ignores songs that arrive for a box that is gone", async () => {
    openLoot();
    const late = finds.at(-1)!;
    openLoot();
    expect(late.found(9)).toBe(false);
    late.give(songs("Old"));
    await settle();
    expect(status()).toMatchObject({ phase: "preparing", found: 0 });
    closeLoot();
    finds.at(-1)!.give(songs("New"));
    await settle();
    expect(status()).toBeNull();
    expect(walkLoot(1, { target: null, take: null, drop: null, map: null })).toBeNull();
  });

  it("stays open with the reason when no songs come", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    openLoot();
    finds.at(-1)!.fail(new Error("Provider down"));
    await settle();
    expect(status()).toMatchObject({ phase: "ready", found: 0, error: "Provider down" });
    openLoot();
    finds.at(-1)!.give(songs());
    await settle();
    expect(status()!.error).toBe("No songs match these choices.");
    expect(startLoot()).toBe(false);
  });
});
