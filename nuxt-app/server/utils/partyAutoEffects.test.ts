import { describe, expect, it } from "vitest";
import { levelOfRank, markItem, rankedLevels, withAutoEffects } from "./partyAutoEffects.ts";
import { applyPartyCommand, initialPartyState, NO_EFFECTS, PIXELATE_MAX, type PartyGameState, type PartyQueueItem } from "./partyGame.ts";
import { DEFAULT_PARTY_OPTIONS, type PartyOptions } from "./partyOptions.ts";

const song = (token: string, aniListId?: number, extra: Partial<PartyQueueItem> = {}): PartyQueueItem => ({
  token, cardId: Number(token.slice(1)), clip: { kind: "video", source: { type: "local", path: "/a.webm" } },
  details: { year: null, season: null, format: null, averageScore: null, genres: [], tags: [] } as never,
  answer: { animeTitleEnglish: "Show", animeTitleRomaji: "Show", animeTitleNative: "Show", songTitle: "S", artistName: "A", themeSlot: "OP1", coverImageUrl: null } as never,
  ...(aniListId === undefined ? {} : { aniListId }),
  ...extra,
});
const levels = { veryEasy: "mute", easy: "random", medium: "none", hard: "pixelate" } as const;
const options: PartyOptions = { ...DEFAULT_PARTY_OPTIONS, autoEffects: { enabled: true, levels } };
const levelOf = rankedLevels([{ aniListId: 1, malId: 1, rank: 5 }, { aniListId: 2, malId: 2, rank: 300 }, { aniListId: 3, malId: 3, rank: 900 }]);

function game(items: PartyQueueItem[], set = options): PartyGameState {
  const state = applyPartyCommand(initialPartyState(), { type: "options", options: set });
  return applyPartyCommand(state, { type: "load", cardIds: [1] }, { loaded: items });
}

describe("automatic effects", () => {
  it("goes by AniList rank, with anything unranked counted as hard", () => {
    expect([1, 100, 101, 500, 501, 1000, 1001, undefined].map(levelOfRank)).toEqual(["veryEasy", "veryEasy", "easy", "easy", "medium", "medium", "hard", "hard"]);
  });

  it("marks the songs still to come, and only once", () => {
    const marked = withAutoEffects(game([song("t1", 1), song("t2", 1), song("t3", 2), song("t4", 3), song("t5")]), levelOf);
    expect(marked.queue.map((item) => item.effects ?? null)).toEqual([null, { ...NO_EFFECTS, muted: true }, { ...NO_EFFECTS, random: true }, null, { ...NO_EFFECTS, pixelate: PIXELATE_MAX }]);
    expect(withAutoEffects(marked, levelOf)).toBe(marked);
  });

  it("takes its marks back when it is turned off, but never the host's", () => {
    const marked = withAutoEffects(game([song("t1", 1), song("t2", 1), song("t3", 1)]), levelOf);
    const cleared = applyPartyCommand(marked, { type: "queueEffects", index: 1, effects: null });
    expect(withAutoEffects(cleared, levelOf).queue[1]!.effects).toBeUndefined();
    const own = applyPartyCommand(marked, { type: "queueEffects", index: 2, effects: { ...NO_EFFECTS, blur: 40 } });
    const off = withAutoEffects(applyPartyCommand(own, { type: "options", options: DEFAULT_PARTY_OPTIONS }), levelOf);
    expect(off.queue.map((item) => item.effects?.blur ?? null)).toEqual([null, null, 40]);
  });

  it("leaves videos, unknown levels, and muting a song with no picture alone", () => {
    const auto = options.autoEffects;
    const video = song("t1", 1, { video: { id: "abc" } });
    const audio = song("t2", 1, { clip: { kind: "audio", source: { type: "local", path: "/a.ogg" } } });
    expect(markItem(video, auto, levelOf)).toBe(video);
    expect(markItem(audio, auto, levelOf)).toBe(audio);
    const waiting = song("t3", 1);
    expect(markItem(waiting, auto, () => null)).toBe(waiting);
  });

  it("can mute a song on top of its random effect, unless sound is all it has", () => {
    const auto = { enabled: true, levels: { ...levels, veryEasy: "randomMute" } } as const;
    expect(markItem(song("t1", 1), auto, levelOf).effects).toEqual({ ...NO_EFFECTS, random: true, muted: true });
    const audio = song("t2", 1, { clip: { kind: "audio", source: { type: "local", path: "/a.ogg" } } });
    expect(markItem(audio, auto, levelOf).effects).toEqual({ ...NO_EFFECTS, random: true });
    const started = applyPartyCommand(withAutoEffects(game([song("t3"), song("t4", 1)], { ...options, autoEffects: auto }), levelOf), { type: "next" });
    expect(started.effects).toMatchObject({ random: true, muted: true });
    expect(started.effects.blur > 0 || started.effects.pixelate > 0 || started.effects.picture === "bubbles").toBe(true);
  });

  it("gives way to what the host armed for the next song, but not to effects kept for every song", () => {
    const marked = withAutoEffects(game([song("t1"), song("t2", 1), song("t3", 1)]), levelOf);
    const blur = { ...NO_EFFECTS, blur: 40 };
    const armed = applyPartyCommand(applyPartyCommand(marked, { type: "effects", target: "next", effects: blur }), { type: "next" });
    expect(armed.effects).toEqual(blur);
    const kept = applyPartyCommand(applyPartyCommand(marked, { type: "effectsKeep", effects: blur }), { type: "next" });
    expect(kept.effects).toEqual({ ...NO_EFFECTS, muted: true });
  });

  it("gives way on looted songs to effects kept for every song, and comes back without them", () => {
    const looted = (token: string) => song(token, 1, { loot: { playerId: 1, bonus: 1 } });
    const music = { ...NO_EFFECTS, picture: "music" as const };
    const marked = withAutoEffects(game([song("t1"), looted("t2"), looted("t3"), song("t4", 1)]), levelOf);
    expect(marked.queue[1]!.effects).toMatchObject({ muted: true });
    const kept = withAutoEffects(applyPartyCommand(marked, { type: "effectsKeep", effects: music }), levelOf);
    const second = applyPartyCommand(kept, { type: "next" });
    const third = applyPartyCommand(second, { type: "next" });
    expect([second.effects, third.effects]).toEqual([music, music]);
    expect(applyPartyCommand(third, { type: "next" }).effects).toEqual({ ...NO_EFFECTS, muted: true });
    expect(withAutoEffects(applyPartyCommand(kept, { type: "effectsKeep", effects: null }), levelOf).queue[1]!.effects).toMatchObject({ muted: true });
  });
});
