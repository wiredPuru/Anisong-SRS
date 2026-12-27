import { describe, expect, it, vi } from "vitest";
import { createCensorRunner, type CensorRunnerDeps } from "./partyCensorRunner.ts";
import type { PartyCensorBox } from "./partyCensorScan.ts";
import { CENSOR_HOLD_SECONDS, initialPartyState, toDisplayState, type PartyGameState, type PartyQueueItem } from "./partyGame.ts";

const BOX: PartyCensorBox = { start: 1, end: 2, x: 0, y: 0, w: 0.5, h: 0.5, kind: "anime" };
const OTHER: PartyCensorBox = { ...BOX, start: 5, end: 6 };
const SCANNED_AT = 1_700_000_000_000;
const USAGE = { inputTokens: 10, outputTokens: 2, costUsd: 0.01 };

function song(token: string, kind: "video" | "audio" = "video"): PartyQueueItem {
  return {
    token,
    cardId: 1,
    clip: { kind, source: { type: "local", path: token } },
    details: {} as PartyQueueItem["details"],
    answer: { animeTitleEnglish: token, songTitle: "s" } as PartyQueueItem["answer"],
  };
}

function setup(tokens: string[], over: Partial<CensorRunnerDeps> = {}, auto = true) {
  const saved = new Map<string, PartyCensorBox[]>();
  let state: PartyGameState = { ...initialPartyState(), queue: tokens.map((token) => song(token)), index: 0, phase: "guessing" };
  state = { ...state, censorSettings: { ...state.censorSettings, auto } };
  const scan = vi.fn(async (_path: string) => ({ boxes: [BOX, OTHER], usage: USAGE }));
  const runner = createCensorRunner({
    getState: () => state,
    commit: (next) => (state = next),
    clipFile: (item) => (item.clip.source.type === "local" ? item.clip.source.path : null),
    clipKey: (path) => `key-${path}`,
    load: (key) => (saved.has(key) ? { boxes: saved.get(key)!, scannedAt: SCANNED_AT } : null),
    save: (key, _label, boxes) => void saved.set(key, [...boxes]),
    scan,
    canScan: () => true,
    level: async () => "hard",
    ...over,
  });
  return { runner, scan, saved, state: () => state, set: (patch: Partial<PartyGameState>) => (state = { ...state, ...patch }) };
}

const scanned = (scan: ReturnType<typeof setup>["scan"]) => scan.mock.calls.map(([path]) => path);

describe("createCensorRunner", () => {
  it("scans the current song and the next three, in order", async () => {
    const { runner, scan, state } = setup(["a", "b", "c", "d", "e"]);
    await runner.sync();
    expect(scanned(scan)).toEqual(["a", "b", "c", "d"]);
    expect(state().censor.d).toMatchObject({ status: "ready", boxes: [BOX, OTHER] });
    expect(state().censor.e).toBeUndefined();
  });

  it("reuses a saved scan, even with automatic scans off", async () => {
    const { runner, scan, saved, state } = setup(["a", "b"], {}, false);
    saved.set("key-a", [BOX]);
    await runner.sync();
    expect(scan).not.toHaveBeenCalled();
    expect(state().censor.a).toMatchObject({ status: "ready", boxes: [BOX], scannedAt: SCANNED_AT });
    expect(state().censor.b).toBeUndefined();
  });

  it("skips audio songs and videos not on this computer yet", async () => {
    const { runner, scan, set } = setup(["a"], { clipFile: (item) => (item.token === "b" ? null : item.token) });
    set({ queue: [song("a", "audio"), song("b"), song("c")] });
    await runner.sync();
    expect(scanned(scan)).toEqual(["c"]);
  });

  it("holds a requested scan until the video arrives", async () => {
    let arrived = false;
    const { runner, scan, state } = setup(["a", "b"], { clipFile: (item) => (arrived ? item.token : null) }, false);
    await runner.request(1);
    expect(scan).not.toHaveBeenCalled();
    expect(state().censor.b).toMatchObject({ status: "queued" });
    arrived = true;
    await runner.sync();
    expect(scanned(scan)).toEqual(["b"]);
    expect(state().censor.b).toMatchObject({ status: "ready" });
  });

  it("scans one clip once when it is queued twice", async () => {
    const { runner, scan, state } = setup(["a", "b"], { clipKey: () => "same" });
    await runner.sync();
    expect(scan).toHaveBeenCalledTimes(1);
    expect(state().censor.b?.status).toBe("ready");
  });

  it("does not scan offline", async () => {
    const { runner, scan } = setup(["a"], { canScan: () => false });
    await runner.sync();
    expect(scan).not.toHaveBeenCalled();
  });

  it("keeps the reason a scan failed and does not retry by itself", async () => {
    const scan = vi.fn(async () => Promise.reject(new Error("no ffmpeg")));
    const { runner, state } = setup(["a"], { scan });
    await runner.sync();
    await runner.sync();
    expect(scan).toHaveBeenCalledTimes(1);
    expect(state().censor.a).toMatchObject({ status: "failed", error: "no ffmpeg" });
  });

  it("scans again on request and keeps the old boxes until it is done", async () => {
    let during: PartyCensorBox[] | undefined;
    const { runner, saved, state } = setup(["a"], {
      scan: async () => {
        during = state().censor.a?.boxes;
        return { boxes: [OTHER], usage: USAGE };
      },
    }, false);
    saved.set("key-a", [BOX]);
    await runner.sync();
    await runner.request(0);
    expect(during).toEqual([BOX]);
    expect(saved.get("key-a")).toEqual([OTHER]);
    expect(state().censor.a!.scannedAt).toBeGreaterThan(SCANNED_AT);
  });

  it("keeps the saved boxes and their date when scanning again fails", async () => {
    const { runner, saved, state } = setup(["a"], { scan: async () => Promise.reject(new Error("limit reached")) }, false);
    saved.set("key-a", [BOX]);
    await runner.sync();
    await runner.request(0);
    expect(state().censor.a).toMatchObject({ status: "failed", boxes: [BOX], scannedAt: SCANNED_AT });
    expect(saved.get("key-a")).toEqual([BOX]);
  });

  it("scans the waiting songs once automatic scans are turned on", async () => {
    const { runner, scan, state, set } = setup(["a", "b"], {}, false);
    await runner.sync();
    expect(scan).not.toHaveBeenCalled();
    set({ censorSettings: { ...state().censorSettings, auto: true } });
    runner.settingsChanged();
    await vi.waitFor(() => expect(state().censor.b?.status).toBe("ready"));
    expect(scanned(scan)).toEqual(["a", "b"]);
  });

  it("scans only shows at a ticked difficulty, but always a requested one", async () => {
    const level = async (item: PartyQueueItem) => (item.token === "a" ? "easy" as const : item.token === "b" ? "medium" as const : "hard" as const);
    const { runner, scan, saved, state, set } = setup(["a", "b", "c", "d"], { level });
    set({ censorSettings: { ...state().censorSettings, levels: ["medium"] } });
    saved.set("key-d", [BOX]);
    await runner.sync();
    expect(scanned(scan)).toEqual(["b"]);
    expect(state().censor.a).toBeUndefined();
    expect(state().censor.d).toMatchObject({ status: "ready", boxes: [BOX] });
    await runner.request(0);
    expect(scanned(scan)).toEqual(["b", "a"]);
  });

  it("goes by the settings as they are once the difficulty is known", async () => {
    let known = (_level: "hard") => {};
    const { runner, scan, saved, state, set } = setup(["a", "b"], { level: () => new Promise((resolve) => (known = resolve)) });
    set({ queue: [song("a"), song("b")].slice(0, 1) });
    const done = runner.sync();
    set({ censorSettings: { ...state().censorSettings, levels: ["easy"] } });
    known("hard");
    await done;
    expect(scan).not.toHaveBeenCalled();
    expect(saved.size).toBe(0);
  });

  it("scans every difficulty without looking any up, and none when none is ticked", async () => {
    const level = vi.fn(async () => "hard" as const);
    const { runner, scan, state, set } = setup(["a"], { level });
    set({ censorSettings: { ...state().censorSettings, levels: [] } });
    await runner.sync();
    expect(scan).not.toHaveBeenCalled();
    set({ censorSettings: { ...state().censorSettings, levels: ["easy", "medium", "hard"] } });
    await runner.sync();
    expect(scanned(scan)).toEqual(["a"]);
    expect(level).not.toHaveBeenCalled();
  });

  it("removes one box or all, and remembers it", async () => {
    const { runner, scan, saved, state } = setup(["a"]);
    await runner.sync();
    runner.removeBox(0, 0);
    expect(saved.get("key-a")).toEqual([OTHER]);
    runner.removeBox(0);
    expect(state().censor.a).toMatchObject({ status: "ready", boxes: [] });
    await runner.sync();
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it("drops waiting songs when automatic scans go off", async () => {
    let finish = () => {};
    const scan = vi.fn(() => new Promise<{ boxes: PartyCensorBox[]; usage: typeof USAGE }>((resolve) => (finish = () => resolve({ boxes: [], usage: USAGE }))));
    const { runner, state, set } = setup(["a", "b"], { scan });
    const done = runner.sync();
    await vi.waitFor(() => expect(scan).toHaveBeenCalled());
    set({ censorSettings: { ...state().censorSettings, auto: false } });
    runner.settingsChanged();
    finish();
    await done;
    expect(scan).toHaveBeenCalledTimes(1);
    expect(state().censor.b).toBeUndefined();
  });
});

describe("display censor", () => {
  it("reaches the display only while guessing, without saying what a box hides", async () => {
    const { runner, state, set } = setup(["a"]);
    await runner.sync();
    const { kind: _kind, ...area } = BOX;
    expect(toDisplayState(state()).censor?.boxes[0]).toEqual({ ...area, end: BOX.end + CENSOR_HOLD_SECONDS });
    expect(state().censor.a!.boxes[0]).toEqual(BOX);
    set({ phase: "revealed", queue: [] });
    expect(toDisplayState(state()).censor).toBeNull();
  });
});
