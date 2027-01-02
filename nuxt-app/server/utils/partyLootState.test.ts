import { describe, expect, it } from "vitest";
import {
  applyPartyCommand,
  canBuzz,
  initialPartyState,
  parsePartyCommand,
  skipVote,
  toPlayerState,
  type PartyGameState,
  type PartyLootPhase,
  type PartyQueueItem,
} from "./partyGame.ts";
import { EMPTY_ANSWER_FACTS } from "./partyAnswerFacts.ts";
import { EMPTY_DETAILS } from "./partyLightning.ts";
import { parseLootPoint } from "./partyLootWorld.ts";

function item(n: number): PartyQueueItem {
  return {
    token: `t${n}`,
    cardId: n,
    clip: { kind: "video", source: { type: "local", path: `/lib/${n}.webm` } },
    details: EMPTY_DETAILS,
    answer: { animeTitleEnglish: "Show", animeTitleRomaji: "Show", animeTitleNative: "Show", songTitle: `Song ${n}`, artistName: "Artist", themeSlot: "OP1", coverImageUrl: null, facts: EMPTY_ANSWER_FACTS },
  };
}

function playing(): PartyGameState {
  let state = applyPartyCommand(initialPartyState(), { type: "playerJoin", name: "Mika", claimId: null });
  state = applyPartyCommand(state, { type: "playerConnection", id: 1, connected: true });
  state = applyPartyCommand(state, { type: "buzzer", enabled: true });
  state = applyPartyCommand(state, { type: "voteSkip", enabled: true });
  state = applyPartyCommand(state, { type: "load", cardIds: [1, 2] }, { loaded: [item(1), item(2)] });
  return applyPartyCommand(state, { type: "play" });
}
const loot = (state: PartyGameState, phase: PartyLootPhase | null) => applyPartyCommand(state, { type: "loot", status: phase && { phase, wanted: 5, found: 5, carry: 3, seconds: 60, endsAt: null, error: null } });

describe("the looting box over a game", () => {
  it("pauses the song and keeps it paused whatever the host presses", () => {
    const open = loot(playing(), "ready");
    expect(open.playing).toBe(false);
    expect(applyPartyCommand(open, { type: "play" }).playing).toBe(false);
    expect(applyPartyCommand(open, { type: "next" })).toMatchObject({ index: 1, playing: false });
  });

  it("closes the buzzer and the skip vote until the box is gone", () => {
    const before = playing();
    expect([canBuzz(before, 1), skipVote(before) !== null]).toEqual([true, true]);
    const open = loot(before, "ready");
    expect([canBuzz(open, 1), skipVote(open)]).toEqual([false, null]);
  });

  it("brings the same song back, still paused", () => {
    const before = playing();
    const after = loot(loot(before, "ready"), null);
    expect(after).toMatchObject({ index: before.index, phase: before.phase, playing: false, loot: null });
    expect(applyPartyCommand(after, { type: "play" }).playing).toBe(true);
  });

  it("plays the looted songs next and drops whatever was still waiting", () => {
    const looted = [item(1), item(7), item(8)].map((song) => ({ ...song, token: `loot${song.cardId}`, loot: { playerId: 1, bonus: 1 } }));
    const quiz = applyPartyCommand(loot(playing(), "over"), { type: "lootQuiz" }, { loaded: looted });
    expect(quiz).toMatchObject({ index: 1, phase: "guessing", playing: true, loot: null });
    expect(quiz.queue[0]!.token).toBe("t1");
    // The song on screen can be looted too, and still gets its turn.
    expect(quiz.queue.slice(1).map(({ token }) => token).sort()).toEqual(["loot1", "loot7", "loot8"]);
    expect(applyPartyCommand(quiz, { type: "previous" }).index).toBe(0);
  });

  it("keeps AMQ answers and the own-card bonus for a looted quiz", () => {
    const amq = applyPartyCommand(playing(), { type: "typing", enabled: true });
    const loaded = [{ ...item(7), loot: { playerId: 1, bonus: 2 } }];
    const quiz = applyPartyCommand(loot(amq, "over"), { type: "lootQuiz" }, { loaded });
    expect(toPlayerState(quiz, 1).typing).not.toBeNull();
    const answered = applyPartyCommand(quiz, { type: "typedAnswer", playerId: 1, song: 2, ready: true, answer: { anime: "Show", slot: "OP1", song: "", artist: "" } });
    const revealed = applyPartyCommand(answered, { type: "reveal" });
    expect(revealed.marks.t7?.[1]).toEqual({ anime: 1, slot: 1, own: 2 });
  });

  it("leaves an endless playlist running, whose new songs and setting changes stay behind the looted ones", () => {
    const config = { difficulties: null, downloadedOnly: false, popularity: "any" as const, outsideLibrary: false, scope: { type: "all" as const }, filtered: false };
    const endless = applyPartyCommand(playing(), { type: "endless", config });
    const quiz = applyPartyCommand(loot(endless, "over"), { type: "lootQuiz" }, { loaded: [item(7), item(8)] });
    expect(quiz.endless).toEqual(config);
    const more = applyPartyCommand(quiz, { type: "load", cardIds: [9], append: true }, { loaded: [item(9)] });
    const cards = ({ queue }: PartyGameState) => queue.slice(1).map(({ cardId }) => cardId);
    expect([cards(more).slice(0, 2).sort(), cards(more)[2]]).toEqual([[7, 8], 9]);
    const changed = applyPartyCommand(more, { type: "endless", config: { ...config, downloadedOnly: true } });
    expect(cards(changed).sort()).toEqual([7, 8]);
  });

  it("starts from the first looted song when no game was running", () => {
    const quiz = applyPartyCommand(loot(initialPartyState(), "over"), { type: "lootQuiz" }, { loaded: [item(7), item(8)] });
    expect(quiz).toMatchObject({ index: 0, playing: true, loot: null });
    expect(quiz.queue).toHaveLength(2);
  });

  it("tells the phones only how far it has got", () => {
    expect(toPlayerState(loot(playing(), "over"), 1).loot).toBe("over");
    expect(toPlayerState(playing(), 1).loot).toBeNull();
  });

  it("goes away with End game and cannot be opened by a host command", () => {
    expect(applyPartyCommand(loot(playing(), "ready"), { type: "clear" }).loot).toBeNull();
    expect(parsePartyCommand({ type: "loot", status: { phase: "ready" } })).toHaveProperty("error");
  });
});

describe("parseLootPoint", () => {
  it("takes only a pair of real numbers", () => {
    expect(parseLootPoint({ x: 1, y: 2.5 })).toEqual({ x: 1, y: 2.5 });
    for (const bad of [undefined, null, {}, { x: 1 }, { x: "1", y: 2 }, { x: Number.NaN, y: 1 }]) expect(parseLootPoint(bad)).toBeNull();
  });
});
