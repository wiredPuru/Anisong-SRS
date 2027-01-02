import { describe, expect, it } from "vitest";
import type { PartyHostState } from "~/composables/usePartyHost";
import { sampleHostState as sampleState } from "./testing/partyHostState";
import {
  HOST_ACTIONS,
  buildHostAction,
  canScanTitles,
  hostActionById,
  hostActionForKey,
  hostActionKeyLabel,
  type HostActionContext,
  type HostActionId,
} from "./partyHostActions";
import { FULL_BLUR, FULL_PIXELATE, NO_EFFECTS } from "./partyEffectOptions";

const noGame = { index: -1, queue: [] };

function context(): HostActionContext {
  return {};
}

function run(id: HostActionId, state: PartyHostState | null, ctx = context()) {
  return buildHostAction(hostActionById(id), state, ctx);
}

describe("HOST_ACTIONS", () => {
  it("has unique ids and unique keys", () => {
    const ids = HOST_ACTIONS.map((action) => action.id);
    const keys = HOST_ACTIONS.flatMap((action) => action.keys);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("maps each hotkey to its action, ignoring case", () => {
    expect(hostActionForKey(" ")?.id).toBe("playPause");
    expect(hostActionForKey("X")?.id).toBe("pixelate");
    expect(hostActionForKey("ArrowRight")?.id).toBe("effectsUp");
    expect(hostActionForKey("ArrowLeft")?.id).toBe("effectsDown");
    expect(hostActionForKey("d")).toBeNull();
    expect(hostActionForKey("?")).toBeNull();
  });

  it("labels the first key for display", () => {
    expect(hostActionKeyLabel(hostActionById("playPause"))).toBe("Space");
    expect(hostActionKeyLabel(hostActionById("next"))).toBe("N");
    expect(hostActionKeyLabel(hostActionById("pixelate"))).toBe("X");
  });
});

describe("buildHostAction", () => {
  it("gives blur, pixelate, bubbles and the music player a key each, for this song only", () => {
    const expected = { b: { blur: FULL_BLUR }, x: { pixelate: FULL_PIXELATE }, o: { picture: "bubbles" }, l: { picture: "music" } };
    const muted = { ...NO_EFFECTS, muted: true };
    const press = (key: string, effects: PartyHostState["effects"]) => buildHostAction(hostActionForKey(key)!, sampleState({ effects }), context());
    for (const [key, change] of Object.entries(expected)) {
      const on = { ...muted, ...change } as PartyHostState["effects"];
      for (const other of Object.values(expected)) {
        if (other === change) continue;
        expect(press(key, { ...muted, ...other } as PartyHostState["effects"]), key).toEqual({ type: "effects", target: "current", effects: on, once: true });
      }
      expect(press(key, on), key).toEqual({ type: "effects", target: "current", effects: muted, once: true });
    }
    expect(run("bubbles", sampleState(noGame))).toBeNull();
  });

  it("moves on from a team event's winners and scores with Next and Play", () => {
    const during = (phase: string) => sampleState({ teamEvent: { phase } as PartyHostState["teamEvent"] });
    for (const id of ["next", "playPause"] as const) {
      expect(run(id, during("winner"))).toEqual({ type: "teamEvent", op: "continue" });
      expect(run(id, during("scores"))).toEqual({ type: "teamEvent", op: "continue" });
      expect(run(id, during("playing"))).toEqual({ type: id === "next" ? "next" : "pause" });
    }
    expect(run("reveal", during("winner"))).toEqual({ type: "reveal" });
  });

  it("returns null without a state", () => {
    expect(run("scoreboard", null)).toBeNull();
  });

  it("returns null for needs-game actions without a game, but still mutes and shows scores", () => {
    const idle = sampleState(noGame);
    for (const action of HOST_ACTIONS.filter((candidate) => candidate.needsGame)) {
      expect(buildHostAction(action, idle, context())).toBeNull();
    }
    expect(run("mute", idle)).toMatchObject({ type: "effects", effects: { muted: true } });
    expect(run("scoreboard", idle)).toEqual({ type: "score", op: "show", visible: true });
  });

  it("plays or pauses from the current state", () => {
    expect(run("playPause", sampleState({ playing: true }))).toEqual({ type: "pause" });
    expect(run("playPause", sampleState({ playing: false }))).toEqual({ type: "play" });
  });

  it("sends the plain transport commands", () => {
    expect(run("reveal", sampleState())).toEqual({ type: "reveal" });
    expect(run("next", sampleState())).toEqual({ type: "next" });
    expect(run("previous", sampleState())).toEqual({ type: "previous" });
  });

  it("skips to the last 3 seconds, or not at all while the duration is unknown", () => {
    expect(run("skip", sampleState())).toEqual({ type: "seek", seconds: 87, skip: true });
    expect(run("skip", sampleState({ position: null }))).toBeNull();
  });

  it("clears all current effects with V without changing later songs", () => {
    const host = sampleState({ effects: { ...NO_EFFECTS, blur: 40, muted: true } });
    expect(buildHostAction(hostActionForKey("v")!, host, context())).toEqual({ type: "effects", target: "current", effects: NO_EFFECTS, once: true });
  });

  it("asks for a title scan of the next song only when that would do something", () => {
    const [video] = sampleState().queue;
    const scan = (next: Partial<NonNullable<typeof video>>) => run("blurTitles", sampleState({ queue: [video!, { ...video!, ...next }] }));
    const failed = { status: "failed" } as NonNullable<NonNullable<typeof video>["censor"]>;
    const ready = { status: "ready" } as NonNullable<NonNullable<typeof video>["censor"]>;
    expect(scan({})).toEqual({ type: "censorScan", index: 1 });
    expect(scan({ censor: failed })).toEqual({ type: "censorScan", index: 1 });
    expect(scan({ censor: ready })).toBeNull();
    expect(scan({ kind: "audio" })).toBeNull();
    expect(run("blurTitles", sampleState())).toBeNull();
    expect(canScanTitles(sampleState(), 0)).toBe(true);
  });

  it("toggles the scoreboard's visibility", () => {
    const shown = sampleState({ scoreboard: { ...sampleState().scoreboard, visible: true } });
    expect(run("scoreboard", shown)).toEqual({ type: "score", op: "show", visible: false });
  });
});

describe("effect strength arrows", () => {
  const withEffects = (patch: Partial<PartyHostState["effects"]>) => sampleState({ effects: { ...sampleState().effects, blur: 0, pixelate: 0, ...patch } });

  it("steps whichever effect is on, stopping at full", () => {
    expect(run("effectsDown", withEffects({ pixelate: 64 }))).toMatchObject({ target: "current", effects: { pixelate: 48, blur: 0 } });
    expect(run("effectsUp", withEffects({ pixelate: 77 }))).toMatchObject({ once: true, effects: { pixelate: FULL_PIXELATE } });
    expect(run("effectsUp", withEffects({ pixelate: FULL_PIXELATE }))).toMatchObject({ effects: { pixelate: FULL_PIXELATE } });
  });

  it("does nothing with no effect on, unless the arrows just took one to off", () => {
    const ctx = context();
    expect(run("effectsUp", withEffects({}), ctx)).toBeNull();
    expect(run("effectsDown", withEffects({ blur: 8 }), ctx)).toMatchObject({ effects: { blur: 0 } });
    expect(run("effectsDown", withEffects({}), ctx)).toBeNull();
    expect(run("effectsUp", withEffects({}), ctx)).toMatchObject({ effects: { blur: 8, pixelate: 0 } });
    expect(run("effectsUp", withEffects({ picture: "music" }), ctx)).toBeNull();
  });
});

describe("on a YouTube video", () => {
  const state = sampleState();
  const video = { ...state, queue: [{ ...state.queue[0]!, video: true }] };

  it("R moves to the next question, and nothing jumps to the end or scans it", () => {
    expect(run("reveal", video)).toEqual({ type: "newRound" });
    expect(run("skip", video)).toBeNull();
    expect(canScanTitles(video, 0)).toBe(false);
  });
});
