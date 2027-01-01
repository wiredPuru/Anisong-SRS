import { describe, expect, it } from "vitest";
import { DEFAULT_PARTY_OPTIONS } from "./partyOptions.ts";
import type { CardWithDetails } from "./cards.ts";
import {
  BLUR_MAX,
  NO_EFFECTS,
  PIXELATE_MAX,
  DEFAULT_LIGHTNING,
  applyPartyCommand,
  initialPartyState,
  lightningStep,
  listPartyClips,
  nextPartyClip,
  parsePartyCommand,
  parsePartyEffects,
  parsePartyLightning,
  scoreRows,
  pickPartyClip,
  toDisplayState,
  typingSeriesIds,
  withThemeHistory,
  planJoin,
  planRename,
  toPlayerState,
  toPhonePreview,
  canBuzz,
  buildSummary,
  timerMayReveal,
  toHostState,
  toQueueItem,
  withClipStatus,
  type PartyGameState,
  type PartyPlayer,
  type PartyQueueItem,
} from "./partyGame.ts";

const AMQ = "https://naedist.animemusicquiz.com/abc.webm";
const AMQ_AUDIO = "https://naedist.animemusicquiz.com/abc.mp3";
const THEMES = "https://v.animethemes.moe/Show-OP1.webm";

function card(overrides: Partial<CardWithDetails> = {}): CardWithDetails {
  return {
    id: 7,
    songId: 70,
    localVideoPath: null,
    localAudioPath: null,
    animethemesVideoUrl: null,
    animethemesAudioUrl: null,
    notes: null,
    suspended: false,
    box: 1,
    streak: 0,
    nextReviewAt: new Date(0),
    createdAt: new Date(0),
    songTitle: "GO! GO! MANIAC",
    songTitleNative: "GO! GO! MANIAC",
    themeSlot: "OP1",
    artistId: 3,
    artistName: "Ho-Kago Tea Time",
    animeId: 9,
    animeAniListId: 7791,
    animeAnimethemesSlug: null,
    animethemesVideoSlug: null,
    animeTitleEnglish: "K-On! Season 2",
    animeTitleRomaji: "K-On!!",
    animeTitleNative: "けいおん！！",
    animeCoverImageUrl: "https://img.anili.st/k-on.jpg",
    animeYear: 2010,
    animeStudios: ["Kyoto Animation"],
    animeTags: [],
    ...overrides,
  };
}

const AUTO = { clipSource: "both" as const, playbackMode: "auto" as const };

describe("nextPartyClip", () => {
  const settings = { clipSource: "both" as const, playbackMode: "auto" as const };
  const both = card({ localVideoPath: null, localAudioPath: null, animethemesVideoUrl: AMQ, animethemesAudioUrl: AMQ_AUDIO });

  it("moves to the next clip in preference order and wraps round", () => {
    const clips = listPartyClips(both, settings);
    expect(clips.map((clip) => clip.kind)).toEqual(["video", "audio"]);
    expect(nextPartyClip(clips, clips[0]!)).toEqual(clips[1]);
    expect(nextPartyClip(clips, clips[1]!)).toEqual(clips[0]);
  });

  it("has nothing to change to when only one clip plays", () => {
    const clips = listPartyClips(card({ animethemesVideoUrl: AMQ, animethemesAudioUrl: null }), settings);
    expect(nextPartyClip(clips, clips[0]!)).toBeNull();
  });
});

describe("pickPartyClip", () => {
  it("prefers readable local audio over a remote video offline without treating missing files as local", () => {
    const source = card({ localVideoPath: "/lib/missing.webm", animethemesVideoUrl: AMQ, localAudioPath: "/lib/audio.wav" });
    const settings = { clipSource: "both" as const, playbackMode: "auto" as const, offlineMode: true };
    const usable = (path: string) => path === "/lib/audio.wav";
    expect(pickPartyClip(source, settings, usable)?.source).toEqual({ type: "local", path: "/lib/audio.wav" });
    expect(pickPartyClip(source, { ...settings, offlineMode: false }, usable)?.source).toEqual({ type: "remote", url: AMQ });
  });
  it("prefers local video, then remote video, then local audio, then remote audio", () => {
    const all = card({ localVideoPath: "/lib/v.webm", animethemesVideoUrl: AMQ, localAudioPath: "/lib/a.mp3", animethemesAudioUrl: AMQ_AUDIO });
    expect(pickPartyClip(all, AUTO)).toEqual({ kind: "video", source: { type: "local", path: "/lib/v.webm" } });
    expect(pickPartyClip({ ...all, localVideoPath: null }, AUTO)).toEqual({ kind: "video", source: { type: "remote", url: AMQ } });
    expect(pickPartyClip({ ...all, localVideoPath: null, animethemesVideoUrl: null }, AUTO)).toEqual({
      kind: "audio",
      source: { type: "local", path: "/lib/a.mp3" },
    });
    expect(pickPartyClip(card({ animethemesAudioUrl: AMQ_AUDIO }), AUTO)).toEqual({
      kind: "audio",
      source: { type: "remote", url: AMQ_AUDIO },
    });
  });

  it("never picks video under Audio only", () => {
    const both = card({ localVideoPath: "/lib/v.webm", animethemesAudioUrl: AMQ_AUDIO });
    expect(pickPartyClip(both, { ...AUTO, playbackMode: "audioOnly" })?.kind).toBe("audio");
    expect(pickPartyClip(card({ localVideoPath: "/lib/v.webm" }), { ...AUTO, playbackMode: "audioOnly" })).toBeNull();
  });

  it("skips a remote URL the clip source excludes", () => {
    const themesOnly = card({ animethemesVideoUrl: THEMES, animethemesAudioUrl: AMQ_AUDIO });
    expect(pickPartyClip(themesOnly, { ...AUTO, clipSource: "anisongdb" })).toEqual({
      kind: "audio",
      source: { type: "remote", url: AMQ_AUDIO },
    });
    expect(pickPartyClip(card({ animethemesVideoUrl: THEMES }), { ...AUTO, clipSource: "anisongdb" })).toBeNull();
  });

  it("passes over a local file that is not usable", () => {
    const stale = card({ localVideoPath: "/lib/gone.webm", animethemesVideoUrl: AMQ, localAudioPath: "/lib/gone.mp3" });
    const usable = (path: string) => !path.includes("gone");
    expect(pickPartyClip(stale, AUTO, usable)).toEqual({ kind: "video", source: { type: "remote", url: AMQ } });
    expect(pickPartyClip(card({ localAudioPath: "/lib/gone.mp3" }), AUTO, usable)).toBeNull();
  });

  it("never picks a remote clip when downloaded-only", () => {
    const local = { ...AUTO, downloadedOnly: true };
    const both = card({ localAudioPath: "/lib/a.mp3", animethemesVideoUrl: AMQ });
    expect(pickPartyClip(both, local)).toEqual({ kind: "audio", source: { type: "local", path: "/lib/a.mp3" } });
    expect(pickPartyClip(card({ animethemesVideoUrl: AMQ, animethemesAudioUrl: AMQ_AUDIO }), local)).toBeNull();
    // A stored path whose file is gone counts as not downloaded.
    expect(pickPartyClip(card({ localVideoPath: "/lib/gone.webm", animethemesVideoUrl: AMQ }), local, () => false)).toBeNull();
    // Audio only on a card with just a local video has nothing downloaded to play.
    expect(pickPartyClip(card({ localVideoPath: "/lib/v.webm", animethemesAudioUrl: AMQ_AUDIO }), { ...local, playbackMode: "audioOnly" })).toBeNull();
  });

  it("returns null with no source at all", () => {
    expect(pickPartyClip(card(), AUTO)).toBeNull();
  });
});

describe("parsePartyCommand", () => {
  it("accepts the argument-free commands", () => {
    for (const type of ["play", "pause", "next", "previous", "reveal", "clear"]) {
      expect(parsePartyCommand({ type })).toEqual({ type });
    }
  });

  it("validates seek", () => {
    expect(parsePartyCommand({ type: "seek", seconds: 12.5 })).toEqual({ type: "seek", seconds: 12.5 });
    for (const seconds of [-1, "3", Number.NaN, Infinity, undefined]) {
      expect(parsePartyCommand({ type: "seek", seconds })).toHaveProperty("error");
    }
  });

  it("validates the skip flag on seek", () => {
    expect(parsePartyCommand({ type: "seek", seconds: 12, skip: true })).toEqual({ type: "seek", seconds: 12, skip: true });
    expect(parsePartyCommand({ type: "seek", seconds: 12, skip: false })).toEqual({ type: "seek", seconds: 12 });
    for (const skip of ["yes", 1, null]) {
      expect(parsePartyCommand({ type: "seek", seconds: 12, skip })).toHaveProperty("error");
    }
  });

  it("validates and dedupes load", () => {
    expect(parsePartyCommand({ type: "load", cardIds: [3, 1, 3] })).toEqual({
      type: "load",
      cardIds: [3, 1],
      shuffle: false,
      downloadedOnly: false,
      append: false,
    });
    expect(parsePartyCommand({ type: "load", cardIds: [1], shuffle: true, downloadedOnly: true })).toEqual({
      type: "load",
      cardIds: [1],
      shuffle: true,
      downloadedOnly: true,
      append: false,
    });
    expect(parsePartyCommand({ type: "load", cardIds: [1], downloadedOnly: 1 })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "load", cardIds: [] })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "load", cardIds: [1.5] })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "load", cardIds: [0] })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "load", cardIds: Array.from({ length: 2001 }, (_, i) => i + 1) })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "load", cardIds: [1], shuffle: "yes" })).toHaveProperty("error");
  });

  it("rejects unknown and malformed commands", () => {
    expect(parsePartyCommand({ type: "explode" })).toHaveProperty("error");
    expect(parsePartyCommand(null)).toHaveProperty("error");
    expect(parsePartyCommand("play")).toHaveProperty("error");
  });
});

function items(count: number): PartyQueueItem[] {
  return Array.from({ length: count }, (_, i) =>
    toQueueItem(card({ id: i + 1 }), { kind: "video", source: { type: "remote", url: AMQ } }, `t${i + 1}`),
  );
}

function loaded(count = 3): PartyGameState {
  return applyPartyCommand(initialPartyState(), { type: "load", cardIds: [1] }, { loaded: items(count) });
}

describe("applyPartyCommand", () => {
  it("loads a queue at the first item, paused and guessing", () => {
    const state = loaded();
    expect(state).toMatchObject({ version: 1, index: 0, phase: "guessing", playing: false });
    expect(state.queue.map((item) => item.token)).toEqual(["t1", "t2", "t3"]);
  });

  it("shuffles with the injected random source", () => {
    const state = applyPartyCommand(initialPartyState(), { type: "load", cardIds: [1], shuffle: true }, {
      loaded: items(3),
      random: () => 0,
    });
    expect(state.queue.map((item) => item.token)).toEqual(["t2", "t3", "t1"]);
  });

  describe("clip status and swaps", () => {
    it("sets, clears and drops statuses for songs no longer queued", () => {
      const start = loaded(3);
      const fetching = withClipStatus(start, "t2", "fetching");
      expect(fetching.clipStatus).toEqual({ t2: "fetching" });
      expect(fetching.version).toBe(start.version + 1);
      expect(withClipStatus(fetching, "t2", "fetching")).toBe(fetching);
      expect(withClipStatus(fetching, "t2", null).clipStatus).toEqual({});
      expect(withClipStatus(start, "gone", "failed")).toMatchObject({ clipStatus: {} });
    });

    it("puts a new clip on an upcoming song under a new token, dropping its status", () => {
      const start = withClipStatus(loaded(3), "t3", "failed");
      const replacement = { ...start.queue[2]!, token: "t3b" };
      const swapped = applyPartyCommand(start, { type: "queueClip", index: 2 }, { loaded: [replacement] });
      expect(swapped.queue.map((item) => item.token)).toEqual(["t1", "t2", "t3b"]);
      expect(swapped.clipStatus).toEqual({});
      expect(applyPartyCommand(start, { type: "queueClip", index: 2 })).toBe(start);
    });

    it("puts a new clip on a song already played, leaving the current one's position alone", () => {
      const moved = applyPartyCommand(loaded(3), { type: "next" });
      const replacement = { ...moved.queue[0]!, token: "t1b" };
      const playing = { ...moved, position: { token: "t2", currentTime: 9 } as never };
      const swapped = applyPartyCommand(playing, { type: "queueClip", index: 0 }, { loaded: [replacement] });
      expect(swapped.queue[0]!.token).toBe("t1b");
      expect(swapped).toMatchObject({ index: 1, position: { currentTime: 9 } });
    });

    it("lists each song's status, provider and whether it can switch for the host", () => {
      const host = toHostState(withClipStatus(loaded(2), "t1", "failed"));
      expect(host.queue[0]).toMatchObject({ status: "failed", provider: "anisongdb", canSwap: true });
      expect(host.queue[1]).toMatchObject({ status: null });
    });

    it("parses retry and switch with an index", () => {
      expect(parsePartyCommand({ type: "queueRetry", index: 2 })).toEqual({ type: "queueRetry", index: 2 });
      expect(parsePartyCommand({ type: "queueSwapSource", index: -1 })).toHaveProperty("error");
    });
  });

  describe("display theme", () => {
    it("starts neutral, switches, and survives End game", () => {
      const glass = applyPartyCommand(loaded(), { type: "displayTheme", theme: "glass" });
      expect(toDisplayState(loaded()).theme).toBe("neutral");
      expect(toDisplayState(glass).theme).toBe("glass");
      expect(applyPartyCommand(glass, { type: "displayTheme", theme: "glass" })).toBe(glass);
      expect(applyPartyCommand(glass, { type: "clear" }).displayTheme).toBe("glass");
    });

    it("parses only known themes", () => {
      expect(parsePartyCommand({ type: "displayTheme", theme: "moe" })).toEqual({ type: "displayTheme", theme: "moe" });
      expect(parsePartyCommand({ type: "displayTheme", theme: "purple" })).toHaveProperty("error");
    });
  });

  it("reads the endless song popularity, any when left out", () => {
    const send = (popularity?: unknown) => parsePartyCommand({ type: "endless", config: { difficulties: null, downloadedOnly: false, popularity } });
    expect(send()).toMatchObject({ config: { popularity: "any" } });
    expect(send("liked")).toMatchObject({ config: { popularity: "liked" } });
    expect(send("loved")).toHaveProperty("error");
  });

  describe("endless changes", () => {
    const config = { difficulties: { easy: 50 }, downloadedOnly: false, popularity: "any" as const, outsideLibrary: false, scope: { type: "all" as const }, filtered: false };
    function withManual(state: PartyGameState, index: number): PartyGameState {
      return { ...state, queue: state.queue.map((item, i) => (i === index ? { ...item, manual: true } : item)) };
    }

    it("drops endless songs still to come, keeping the current and hand-added ones", () => {
      const running = applyPartyCommand(withManual(applyPartyCommand(loaded(5), { type: "next" }), 3), { type: "endless", config });
      const changed = applyPartyCommand(running, { type: "endless", config: { ...config, downloadedOnly: true } });
      expect(changed.queue.map((item) => item.token)).toEqual(["t1", "t2", "t4"]);
      expect(changed.index).toBe(1);
      expect(changed.endless?.downloadedOnly).toBe(true);
    });

    it("leaves the queue alone when endless starts or stops", () => {
      const start = loaded(4);
      const running = applyPartyCommand(start, { type: "endless", config });
      expect(running.queue).toBe(start.queue);
      expect(applyPartyCommand(running, { type: "endless", config: null }).queue).toBe(start.queue);
    });

    it("keeps songs to come when told the settings did not change", () => {
      const running = applyPartyCommand(loaded(4), { type: "endless", config });
      expect(applyPartyCommand(running, { type: "endless", config }, { keepUpcoming: true }).queue).toBe(running.queue);
    });
  });

  it("ignores a load that resolved no playable cards", () => {
    const start = initialPartyState();
    expect(applyPartyCommand(start, { type: "load", cardIds: [1] }, { loaded: [] })).toBe(start);
  });

  it("plays and pauses, no-op when already in that state", () => {
    const playing = applyPartyCommand(loaded(), { type: "play" });
    expect(playing).toMatchObject({ playing: true, version: 2 });
    expect(applyPartyCommand(playing, { type: "play" })).toBe(playing);
    expect(applyPartyCommand(playing, { type: "pause" })).toMatchObject({ playing: false, version: 3 });
  });

  it("bumps seekSeq on every seek, even to the same second", () => {
    const once = applyPartyCommand(loaded(), { type: "seek", seconds: 30 });
    const twice = applyPartyCommand(once, { type: "seek", seconds: 30 });
    expect([once.seekTo, once.seekSeq, twice.seekSeq]).toEqual([30, 1, 2]);
  });

  it("bumps skipSeq only on a skip seek, and keeps it across End game", () => {
    const plain = applyPartyCommand(loaded(), { type: "seek", seconds: 30 });
    expect(plain.skipSeq).toBe(0);
    const skipped = applyPartyCommand(plain, { type: "seek", seconds: 87, skip: true });
    expect([skipped.seekTo, skipped.seekSeq, skipped.skipSeq]).toEqual([87, 2, 1]);
    const moved = applyPartyCommand(skipped, { type: "next" });
    expect(moved.skipSeq).toBe(1);
    expect(applyPartyCommand(skipped, { type: "clear" }).skipSeq).toBe(1);
    expect(applyPartyCommand(initialPartyState(), { type: "seek", seconds: 5, skip: true }).skipSeq).toBe(0);
  });

  it("keeps a playing game playing across moves and a paused one paused", () => {
    const playing = applyPartyCommand(loaded(3), { type: "play" });
    for (const command of [{ type: "next" }, { type: "jump", index: 2 }] as const) {
      expect(applyPartyCommand(playing, command).playing).toBe(true);
      expect(applyPartyCommand(loaded(3), command).playing).toBe(false);
    }
    const second = applyPartyCommand(playing, { type: "next" });
    expect(applyPartyCommand(second, { type: "previous" }).playing).toBe(true);
    expect(applyPartyCommand(applyPartyCommand(second, { type: "pause" }), { type: "previous" }).playing).toBe(false);
  });

  it("starts a newly loaded or cleared game paused", () => {
    const playing = applyPartyCommand(loaded(2), { type: "play" });
    expect(applyPartyCommand(playing, { type: "load", cardIds: [1] }, { loaded: items(2) }).playing).toBe(false);
    expect(applyPartyCommand(playing, { type: "clear" }).playing).toBe(false);
  });

  it("moves between items, resetting playback, and stops at both ends (Next at the end shows results)", () => {
    let state = applyPartyCommand(loaded(2), { type: "play" });
    state = applyPartyCommand(state, { type: "reveal" });
    state = { ...state, position: { token: "t1", currentTime: 5, duration: 90, playing: true, blocked: false, elapsed: 5 } };
    const second = applyPartyCommand(state, { type: "next" });
    expect(second).toMatchObject({ index: 1, phase: "guessing", playing: true, startAt: 0, seekTo: null, position: null });
    const ended = applyPartyCommand(second, { type: "next" });
    expect(ended).toMatchObject({ index: 1, summaryVisible: true });
    const first = applyPartyCommand(second, { type: "previous" });
    expect(first.index).toBe(0);
    expect(applyPartyCommand(first, { type: "previous" })).toBe(first);
  });

  it("reveals once", () => {
    const revealed = applyPartyCommand(loaded(), { type: "reveal" });
    expect(revealed.phase).toBe("revealed");
    expect(applyPartyCommand(revealed, { type: "reveal" })).toBe(revealed);
  });

  it("clears back to the initial state while keeping the version moving", () => {
    const cleared = applyPartyCommand(loaded(), { type: "clear" });
    expect(cleared).toEqual({ ...initialPartyState(), version: 2 });
  });

  it("does nothing without a game", () => {
    const empty = initialPartyState();
    for (const command of [{ type: "play" }, { type: "seek", seconds: 1 }, { type: "next" }, { type: "reveal" }, { type: "clear" }] as const) {
      expect(applyPartyCommand(empty, command)).toBe(empty);
    }
  });
});

describe("toDisplayState", () => {
  it("carries no answer, path, URL, or card id before reveal", () => {
    const display = toDisplayState(loaded());
    expect(display.answer).toBeNull();
    expect(display.item).toEqual({ token: "t1", kind: "video", number: 1, total: 3, round: 1 });
    expect(display.skipSeq).toBe(0);
    const json = JSON.stringify(display);
    expect(json).not.toContain("animemusicquiz");
    expect(json).not.toContain("K-On");
    expect(json).not.toContain("cardId");
    expect(json).not.toContain("artistId");
  });

  it("lists the next two tokens to buffer, and nothing else about them", () => {
    const first = toDisplayState(loaded(4));
    expect(first.upcoming).toEqual(["t2", "t3"]);
    const last = toDisplayState(applyPartyCommand(loaded(4), { type: "jump", index: 3 }));
    expect(last.upcoming).toEqual([]);
    expect(toDisplayState(applyPartyCommand(loaded(4), { type: "jump", index: 2 })).upcoming).toEqual(["t4"]);
    expect(toDisplayState(initialPartyState()).upcoming).toEqual([]);
  });

  it("carries the answer once revealed", () => {
    const display = toDisplayState(applyPartyCommand(loaded(), { type: "reveal" }));
    expect(display.answer?.animeTitleRomaji).toBe("K-On!!");
    expect(JSON.stringify(display)).not.toContain("animemusicquiz");
  });

  it("shows no item with no game", () => {
    expect(toDisplayState(initialPartyState())).toMatchObject({ phase: "idle", item: null, answer: null });
  });
});

describe("toHostState", () => {
  it("lists the whole queue with answers but no clip sources", () => {
    const host = toHostState(loaded(2));
    expect(host.queue).toHaveLength(2);
    expect(host.queue[0]).toMatchObject({ cardId: 1, kind: "video" });
    expect(host.queue[0]!.answer.songTitle).toBe("GO! GO! MANIAC");
    expect(JSON.stringify(host)).not.toContain("animemusicquiz");
  });

  it("carries each song's artist id, and null for one with none", () => {
    const state = loaded(2);
    const { artistId: _, ...catalogSong } = state.queue[1]!;
    const host = toHostState({ ...state, queue: [state.queue[0]!, catalogSong] });
    expect(host.queue.map((entry) => entry.artistId)).toEqual([3, null]);
  });

  it("gives the host each cover by token, never the SRS's own cover path", () => {
    const state = loaded(2);
    const host = toHostState(state);
    expect(host.queue[0]!.answer.coverImageUrl).toBe(`/api/party/host/cover?t=${encodeURIComponent(state.queue[0]!.token)}`);
    expect(JSON.stringify(host.queue)).not.toContain("anili.st");
  });

  it("gives the display the revealed cover by token, and none while hidden", () => {
    const state = loaded();
    expect(toDisplayState(state).answer).toBeNull();
    const revealed = applyPartyCommand(state, { type: "reveal" });
    expect(toDisplayState(revealed).answer?.coverImageUrl).toBe(`/api/party/display/cover?t=${encodeURIComponent(state.queue[0]!.token)}`);
  });

  it("keeps the artist id off the display, even after the reveal", () => {
    const revealed = applyPartyCommand(loaded(), { type: "reveal" });
    expect(JSON.stringify(toDisplayState(revealed))).not.toContain("artistId");
  });
});

describe("jump and random parts", () => {
  it("parses jump", () => {
    expect(parsePartyCommand({ type: "jump", index: 2 })).toEqual({ type: "jump", index: 2 });
    expect(parsePartyCommand({ type: "jump", index: -1 })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "jump", index: 1.5 })).toHaveProperty("error");
  });

  it("jumps within the queue only", () => {
    const state = loaded(3);
    expect(applyPartyCommand(state, { type: "jump", index: 2 }).index).toBe(2);
    expect(applyPartyCommand(state, { type: "jump", index: 3 })).toBe(state);
    expect(applyPartyCommand(state, { type: "jump", index: 0 })).toBe(state);
    const empty = initialPartyState();
    expect(applyPartyCommand(empty, { type: "jump", index: 0 })).toBe(empty);
  });

  it("rolls a start fraction on every move while random parts are on", () => {
    const random = () => 0.25;
    let state = applyPartyCommand(initialPartyState(), { type: "options", options: { ...DEFAULT_PARTY_OPTIONS, songPart: { enabled: true, seconds: 20 } } });
    expect(state).toMatchObject({ startFraction: 0, version: 1 });
    state = applyPartyCommand(state, { type: "load", cardIds: [1] }, { loaded: items(3), random });
    expect(state.startFraction).toBe(0.25);
    for (const command of [{ type: "next" }, { type: "previous" }, { type: "jump", index: 2 }] as const) {
      state = applyPartyCommand({ ...state, startFraction: 0 }, command, { random });
      expect(state.startFraction).toBe(0.25);
    }
  });

  it("starts at the beginning while random parts are off", () => {
    const state = applyPartyCommand(loaded(3), { type: "next" }, { random: () => 0.9 });
    expect(state.startFraction).toBe(0);
  });

  it("plays a random part of each song from the next one on, but never of a lightning round's", () => {
    const random = () => 0.5;
    const on = applyPartyCommand(loaded(3), { type: "options", options: { ...DEFAULT_PARTY_OPTIONS, songPart: { enabled: true, seconds: 20 } } });
    expect(toDisplayState(on).partSeconds).toBeNull();
    const next = applyPartyCommand(on, { type: "next" }, { random });
    expect(toDisplayState(next)).toMatchObject({ partSeconds: 20, startFraction: 0.5 });
    const lightning = { mode: "regular" as const, guessSeconds: 10, revealSeconds: 5 };
    expect(applyPartyCommand({ ...on, lightning }, { type: "next" }, { random }).partSeconds).toBeNull();
  });

  it("carries the fraction to the display", () => {
    expect(toDisplayState({ ...loaded(), startFraction: 0.4 }).startFraction).toBe(0.4);
  });
});


describe("effects", () => {
  const blur = { blur: 12, pixelate: 0, decay: false, decaySeconds: 20, muted: false, picture: "video" as const };

  it("parses and clamps effects", () => {
    expect(parsePartyEffects({ ...blur, blur: 400, decaySeconds: 500 })).toEqual({ ...blur, blur: 100, decaySeconds: 120 });
    expect(parsePartyEffects({ ...blur, pixelate: 2 })).toMatchObject({ blur: 0, pixelate: 4 });
    expect(parsePartyEffects({ ...blur, pixelate: -3, decaySeconds: 1 })).toMatchObject({ pixelate: 0, decaySeconds: 5 });
    expect(parsePartyEffects({ ...blur, picture: "sepia" })).toHaveProperty("error");
    expect(parsePartyEffects({ ...blur, blur: "12" })).toHaveProperty("error");
    expect(parsePartyEffects({ ...blur, muted: 1 })).toHaveProperty("error");
    expect(parsePartyEffects(null)).toHaveProperty("error");
  });

  it("parses the effects command", () => {
    expect(parsePartyCommand({ type: "effects", target: "next", effects: blur })).toEqual({ type: "effects", target: "next", effects: blur });
    expect(parsePartyCommand({ type: "effects", target: "next", effects: blur, once: true })).toMatchObject({ once: true });
    expect(parsePartyCommand({ type: "effects", target: "current", effects: null })).toEqual({ type: "effects", target: "current", effects: null });
    expect(parsePartyCommand({ type: "effects", target: "later", effects: blur })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "effects", target: "current", effects: { blur: 1 } })).toHaveProperty("error");
  });

  it("sets the current song's effects, and null resets them", () => {
    const on = applyPartyCommand(loaded(), { type: "effects", target: "current", effects: blur });
    expect(on.effects).toEqual(blur);
    expect(applyPartyCommand(on, { type: "effects", target: "current", effects: null }).effects).toEqual(NO_EFFECTS);
  });

  it("clears this song without clearing kept or queued effects", () => {
    const current = { ...loaded(), effects: blur, keptEffects: blur, nextEffects: { ...blur, muted: true } };
    const cleared = applyPartyCommand(current, { type: "effects", target: "current", effects: NO_EFFECTS, once: true });
    expect(cleared).toMatchObject({ effects: NO_EFFECTS, keptEffects: blur, nextEffects: current.nextEffects });
  });

  it("keeps effects for every song until told to stop", () => {
    const kept = applyPartyCommand(loaded(), { type: "effectsKeep", effects: blur });
    const second = applyPartyCommand(kept, { type: "next" });
    expect(second.effects).toEqual(blur);
    expect(applyPartyCommand(second, { type: "next" }).effects).toEqual(blur);
    const stepped = applyPartyCommand(second, { type: "effects", target: "current", effects: { ...blur, blur: 64 } });
    expect(applyPartyCommand(stepped, { type: "next" }).effects.blur).toBe(64);
    const stopped = applyPartyCommand(second, { type: "effectsKeep", effects: null });
    expect(applyPartyCommand(stopped, { type: "next" }).effects).toEqual(NO_EFFECTS);
  });

  it("lets a one-song change stand in for kept effects once", () => {
    const kept = applyPartyCommand(loaded(), { type: "effectsKeep", effects: blur });
    const armed = applyPartyCommand(kept, { type: "effects", target: "next", effects: NO_EFFECTS, once: true });
    const second = applyPartyCommand(armed, { type: "next" });
    expect(second.effects).toEqual(NO_EFFECTS);
    expect(applyPartyCommand(second, { type: "next" }).effects).toEqual(blur);
  });

  it("keeps random set for the next song on every song after, when effects are kept", () => {
    const random = { ...NO_EFFECTS, random: true };
    const rolls = (value: number) => ({ random: () => value });
    const set = (keep: boolean) => {
      const start = keep ? applyPartyCommand(loaded(4), { type: "effectsKeep", effects: blur }) : loaded(4);
      return applyPartyCommand(start, { type: "effects", target: "next", effects: random });
    };
    expect(set(true).effects).toEqual(NO_EFFECTS);
    const second = applyPartyCommand(set(true), { type: "next" }, rolls(0.5));
    expect(second.effects).toMatchObject({ pixelate: PIXELATE_MAX, random: true });
    const third = applyPartyCommand(second, { type: "next" }, rolls(0.9));
    expect(third.effects).toMatchObject({ picture: "bubbles", random: true });
    const off = applyPartyCommand(third, { type: "effects", target: "next", effects: { ...NO_EFFECTS, muted: true } });
    expect(off.keptEffects).toEqual({ ...NO_EFFECTS, muted: true });

    const once = applyPartyCommand(set(false), { type: "next" }, rolls(0.5));
    expect(applyPartyCommand(once, { type: "next" }).effects).toEqual(NO_EFFECTS);
  });

  it("carries a change to this song into the next one while effects are kept", () => {
    const kept = applyPartyCommand(loaded(3), { type: "effectsKeep", effects: NO_EFFECTS });
    const armed = applyPartyCommand(kept, { type: "effects", target: "next", effects: blur });
    const muted = applyPartyCommand(armed, { type: "effects", target: "current", effects: { ...NO_EFFECTS, muted: true } });
    const second = applyPartyCommand(muted, { type: "next" });
    expect(second.effects).toEqual({ ...blur, muted: true });
    expect(applyPartyCommand(second, { type: "next" }).effects).toEqual({ ...blur, muted: true });
  });

  it("keeps only the host's change when the next song has an effect of its own", () => {
    const kept = applyPartyCommand(loaded(3), { type: "effectsKeep", effects: NO_EFFECTS });
    const queue = kept.queue.map((item, at) => (at === 1 ? { ...item, effects: blur, effectsFrom: "auto" as const } : item));
    const armed = applyPartyCommand({ ...kept, queue }, { type: "effects", target: "next", effects: { ...blur, muted: true } });
    expect(armed.keptEffects).toEqual({ ...NO_EFFECTS, muted: true });
    expect(applyPartyCommand(armed, { type: "next" }).effects).toEqual({ ...blur, muted: true });
  });

  it("resets the next song and stops keeping effects", () => {
    const kept = applyPartyCommand(loaded(), { type: "effectsKeep", effects: blur });
    expect(applyPartyCommand(kept, { type: "effects", target: "next", effects: null })).toMatchObject({ nextEffects: null, keptEffects: null });
  });

  it("applies an armed preset on every kind of move, once", () => {
    for (const command of [{ type: "next" }, { type: "jump", index: 2 }] as const) {
      const armed = applyPartyCommand(loaded(3), { type: "effects", target: "next", effects: blur });
      expect(armed.effects).toEqual(NO_EFFECTS);
      const moved = applyPartyCommand(armed, command);
      expect(moved.effects).toEqual(blur);
      expect(moved.nextEffects).toBeNull();
    }
    const armedAtTwo = applyPartyCommand(applyPartyCommand(loaded(3), { type: "next" }), { type: "effects", target: "next", effects: blur });
    expect(applyPartyCommand(armedAtTwo, { type: "previous" }).effects).toEqual(blur);
    const armedEmpty = applyPartyCommand(initialPartyState(), { type: "effects", target: "next", effects: blur });
    expect(applyPartyCommand(armedEmpty, { type: "load", cardIds: [1] }, { loaded: items(2) }).effects).toEqual(blur);
  });

  it("rolls a new effect and bubble look on every song while random is kept", () => {
    const rolls = (value: number) => ({ random: () => value });
    const random = { ...NO_EFFECTS, random: true };
    let state = applyPartyCommand(loaded(4), { type: "effectsKeep", effects: NO_EFFECTS });
    state = applyPartyCommand(state, { type: "effects", target: "current", effects: random }, rolls(0));
    expect(state.effects).toMatchObject({ blur: BLUR_MAX, random: true });
    expect(state.keptEffects).toEqual(random);
    const second = applyPartyCommand(state, { type: "next" }, rolls(0.5));
    expect(second.effects).toMatchObject({ blur: 0, pixelate: PIXELATE_MAX, random: true });
    const third = applyPartyCommand(second, { type: "next" }, rolls(0.9));
    expect(third.effects).toMatchObject({ pixelate: 0, picture: "bubbles", random: true });
    expect(toDisplayState(third).bubbles).toEqual(third.bubbleLook);
    expect(toDisplayState(third).bubbles).not.toEqual(second.bubbleLook);
    const muted = applyPartyCommand(third, { type: "effects", target: "current", effects: { ...third.effects, muted: true } }, rolls(0));
    expect(muted.effects.picture).toBe("bubbles");
    expect(muted.keptEffects).toEqual({ ...random, muted: true });
    const off = applyPartyCommand(muted, { type: "effects", target: "current", effects: NO_EFFECTS });
    expect(applyPartyCommand(off, { type: "next" }).effects).toEqual(NO_EFFECTS);
  });

  it("uses the slider bubbles unless bubbles are random", () => {
    const state = applyPartyCommand(loaded(), { type: "effects", target: "current", effects: { ...NO_EFFECTS, picture: "bubbles" } });
    expect(toDisplayState(state).bubbles).toEqual(state.options.bubbles);
    const random = { ...state, options: { ...state.options, randomBubbles: true } };
    expect(toDisplayState(random).bubbles).toEqual(state.bubbleLook);
    expect(toHostState(random).bubbles).toEqual(state.bubbleLook);
  });

  it("lets the host change the look a song rolled, for that song only", () => {
    const bubbles = { speed: 40, size: 300, count: 50, pulse: 10 };
    const command = parsePartyCommand({ type: "bubbleLook", bubbles: { ...bubbles, speed: 1 } });
    expect(command).toEqual({ type: "bubbleLook", bubbles: { ...bubbles, speed: 25 } });
    expect(parsePartyCommand({ type: "bubbleLook", bubbles: { size: 100 } })).toHaveProperty("error");
    const playing = loaded(3);
    const random = { ...playing, options: { ...playing.options, randomBubbles: true } };
    const changed = applyPartyCommand(random, { type: "bubbleLook", bubbles });
    expect(toDisplayState(changed).bubbles).toEqual(bubbles);
    expect(changed.options.bubbles).toEqual(random.options.bubbles);
    expect(toDisplayState(applyPartyCommand(changed, { type: "next" })).bubbles).not.toEqual(bubbles);
  });

  it("counts Clear over from an effect turned on late, and from the start of the next song", () => {
    const clearing = { ...NO_EFFECTS, decay: true, decaySeconds: 20 };
    const state = applyPartyCommand(loaded(), { type: "effectsKeep", effects: clearing });
    const late = {
      ...state,
      effects: clearing,
      position: { token: state.queue[0]!.token, currentTime: 45, duration: 90, playing: true, blocked: false, elapsed: 45 },
    };
    const on = applyPartyCommand(late, { type: "effects", target: "current", effects: { ...clearing, picture: "bubbles" } });
    expect(on.clearFrom).toBe(45);
    expect(toDisplayState(on).clearFrom).toBe(45);
    expect(applyPartyCommand(on, { type: "next" })).toMatchObject({ clearFrom: 0, effects: { picture: "bubbles", decay: true } });
  });

  it("clears a song's own effects over the kept time", () => {
    const kept = applyPartyCommand(loaded(), { type: "effectsKeep", effects: { ...NO_EFFECTS, decay: true, decaySeconds: 30 } });
    const own = applyPartyCommand(kept, { type: "queueEffects", index: 1, effects: { ...NO_EFFECTS, picture: "music" } });
    expect(applyPartyCommand(own, { type: "next" }).effects).toMatchObject({ picture: "music", decay: true, decaySeconds: 30 });
  });

  it("cancels an armed preset with null", () => {
    const armed = applyPartyCommand(loaded(), { type: "effects", target: "next", effects: blur });
    expect(applyPartyCommand(armed, { type: "effects", target: "next", effects: null }).nextEffects).toBeNull();
  });

  it("clears the current effects on the next song, but keeps them through clear", () => {
    const on = applyPartyCommand(loaded(3), { type: "effects", target: "current", effects: blur });
    expect(applyPartyCommand(on, { type: "next" }).effects).toEqual(NO_EFFECTS);
    expect(applyPartyCommand(on, { type: "clear" }).effects).toEqual(blur);
  });

  it("sends effects to both views and the armed preset to the host only", () => {
    const armed = applyPartyCommand(
      applyPartyCommand(loaded(), { type: "effects", target: "current", effects: blur }),
      { type: "effects", target: "next", effects: { ...blur, muted: true } },
    );
    expect(toDisplayState(armed).effects).toEqual(blur);
    expect(toDisplayState(armed)).not.toHaveProperty("nextEffects");
    expect(toHostState(armed).nextEffects?.muted).toBe(true);
  });
});

describe("lightning", () => {
  const cfg = { mode: "clues" as const, guessSeconds: 10, revealSeconds: 4 };

  function running(count = 3): PartyGameState {
    let state = applyPartyCommand(loaded(count), { type: "lightning", config: cfg });
    state = applyPartyCommand(state, { type: "play" });
    return state;
  }
  const at = (state: PartyGameState, elapsed: number, playing = true, token = state.queue[state.index]!.token): PartyGameState => ({
    ...state,
    position: { token, currentTime: elapsed, duration: 90, playing, blocked: false, elapsed },
  });

  it("parses and clamps a config", () => {
    expect(parsePartyLightning({ mode: "title", guessSeconds: 2, revealSeconds: 99 })).toEqual({ mode: "title", guessSeconds: 5, revealSeconds: 30 });
    expect(parsePartyLightning({ mode: "emoji", guessSeconds: 10, revealSeconds: 5 })).toHaveProperty("error");
    expect(parsePartyLightning({ mode: "tags", guessSeconds: "10", revealSeconds: 5 })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "lightning", config: null })).toEqual({ type: "lightning", config: null });
    expect(parsePartyCommand({ type: "lightning", config: DEFAULT_LIGHTNING })).toEqual({ type: "lightning", config: DEFAULT_LIGHTNING });
  });

  it("keeps the config through clear, and shows the display its mode", () => {
    const state = running();
    expect(applyPartyCommand(state, { type: "clear" }).lightning).toEqual(cfg);
    expect(toDisplayState(state).lightning).toMatchObject({ mode: "clues", guessSeconds: 10 });
    expect(toHostState(state).lightning).toEqual(cfg);
    expect(applyPartyCommand(state, { type: "lightning", config: null }).lightning).toBeNull();
  });

  it("starts every lightning song at a random point", () => {
    const moved = applyPartyCommand(running(), { type: "next" }, { random: () => 0.6 });
    expect(moved.startFraction).toBe(0.6);
  });

  it("records the play time a reveal happened at", () => {
    const revealed = applyPartyCommand(at(running(), 7), { type: "reveal" });
    expect(revealed.revealedAtElapsed).toBe(7);
    expect(applyPartyCommand(revealed, { type: "next" }).revealedAtElapsed).toBeNull();
  });

  it("reveals once the guess time has played", () => {
    expect(lightningStep(at(running(), 9.5))).toBeNull();
    expect(lightningStep(at(running(), 10))).toBe("reveal");
  });

  it("moves on after the answer has shown for revealSeconds", () => {
    const revealed = applyPartyCommand(at(running(), 10), { type: "reveal" });
    expect(lightningStep(at(revealed, 13.9))).toBeNull();
    expect(lightningStep(at(revealed, 14))).toBe("next");
  });

  it("times an early manual reveal from when it happened", () => {
    const early = applyPartyCommand(at(running(), 3), { type: "reveal" });
    expect(lightningStep(at(early, 6.9))).toBeNull();
    expect(lightningStep(at(early, 7))).toBe("next");
  });

  it("stops at the end of the queue", () => {
    const last = applyPartyCommand(running(2), { type: "next" });
    const playing = applyPartyCommand(last, { type: "play" });
    const revealed = applyPartyCommand(at(playing, 10), { type: "reveal" });
    expect(lightningStep(at(revealed, 20))).toBe("stop");
  });

  it("does nothing when paused, off, or reported for another song", () => {
    expect(lightningStep(at(applyPartyCommand(running(), { type: "pause" }), 30))).toBeNull();
    expect(lightningStep(at(running(), 30, false))).toBeNull();
    const active = at(running(), 30);
    const blocked = { ...active, position: { ...active.position!, blocked: true } };
    expect(lightningStep(blocked)).toBeNull();
    expect(toHostState(blocked).position).toEqual(blocked.position);
    expect(lightningStep(at(applyPartyCommand(running(), { type: "lightning", config: null }), 30))).toBeNull();
    expect(lightningStep(at(running(), 30, true, "stale"))).toBeNull();
    expect(lightningStep(running())).toBeNull();
  });
});

describe("lightning hints in the display state", () => {
  const details = { year: 2010, season: "SPRING", format: "TV", averageScore: 85, genres: ["Music"], tags: [] };
  function withDetails(mode: "clues" | "title"): PartyGameState {
    const queue = items(2).map((item) => ({ ...item, details }));
    let state = applyPartyCommand(initialPartyState(), { type: "load", cardIds: [1] }, { loaded: queue });
    state = applyPartyCommand(state, { type: "lightning", config: { mode, guessSeconds: 12, revealSeconds: 5 } });
    return state;
  }
  const at = (state: PartyGameState, elapsed: number): PartyGameState => ({
    ...state,
    position: { token: state.queue[state.index]!.token, currentTime: elapsed, duration: 90, playing: true, blocked: false, elapsed },
  });

  it("sends only the clues revealed so far", () => {
    const state = withDetails("clues");
    expect(toDisplayState(state).lightning?.hints).toEqual({ kind: "clues", items: [{ label: "Aired", value: "Spring 2010" }] });
    const json = JSON.stringify(toDisplayState(state));
    expect(json).not.toContain("85%");
    expect(json).not.toContain("Music");
    expect(toDisplayState(at(state, 12)).lightning?.hints).toMatchObject({ items: { length: 4 } });
  });

  it("never sends the unmasked title before the deadline", () => {
    const state = withDetails("title");
    expect(JSON.stringify(toDisplayState(at(state, 11)))).not.toContain("K-On! Season 2");
    expect(toDisplayState(at(state, 0)).lightning?.hints).toEqual({ kind: "title", masked: "_-__! ______ _" });
    const revealed = applyPartyCommand(state, { type: "reveal" });
    expect(toDisplayState(revealed).lightning?.hints).toEqual({ kind: "title", masked: "K-On! Season 2" });
  });
});


describe("timer, scoreboard, banner, and music", () => {
  const now = () => 1_000_000;

  it("starts a timer on a song, ends it on a move, and stops it on request", () => {
    const timed = applyPartyCommand(loaded(2), { type: "timer", seconds: 15, autoReveal: true }, { now });
    expect(timed.timer).toEqual({ seconds: 15, endsAt: 1_015_000, autoReveal: true });
    expect(applyPartyCommand(timed, { type: "next" }).timer).toBeNull();
    expect(applyPartyCommand(timed, { type: "timerStop" }).timer).toBeNull();
    const empty = initialPartyState();
    expect(applyPartyCommand(empty, { type: "timer", seconds: 10, autoReveal: false })).toBe(empty);
  });

  it("validates timer, banner, and music commands", () => {
    expect(parsePartyCommand({ type: "timer", seconds: 2, autoReveal: true })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "timer", seconds: 10.5, autoReveal: true })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "timer", seconds: 10, autoReveal: "yes" })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "banner", text: "  Round 2  " })).toEqual({ type: "banner", text: "Round 2" });
    expect(parsePartyCommand({ type: "banner", text: " " })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "banner", text: "x".repeat(61) })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "music", enabled: true, volume: 3 })).toEqual({ type: "music", enabled: true, volume: 1 });
    expect(parsePartyCommand({ type: "music", enabled: "on", volume: 0.5 })).toHaveProperty("error");
  });

  it("runs a scoreboard", () => {
    let state = applyPartyCommand(loaded(), { type: "score", op: "add", name: "Aki" });
    state = applyPartyCommand(state, { type: "score", op: "add", name: "Bea" });
    const [aki, bea] = state.scoreboard.players;
    expect([aki?.id, bea?.id]).toEqual([1, 2]);
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 2, delta: 3 });
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 1, delta: -1 });
    state = applyPartyCommand(state, { type: "score", op: "rename", id: 1, name: "Akira" });
    expect(state.scoreboard.players).toEqual([
      { id: 1, name: "Akira", score: -1, phone: false, connected: false, teamId: null },
      { id: 2, name: "Bea", score: 3, phone: false, connected: false, teamId: null },
    ]);
    const shown = applyPartyCommand(state, { type: "score", op: "show", visible: true });
    expect(toDisplayState(shown).scoreboard?.map((p) => p.name)).toEqual(["Bea", "Akira"]);
    expect(toDisplayState(state).scoreboard).toBeNull();
    const reset = applyPartyCommand(state, { type: "score", op: "reset" });
    expect(reset.scoreboard.players.every((p) => p.score === 0)).toBe(true);
    expect(applyPartyCommand(reset, { type: "score", op: "reset" })).toBe(reset);
    const removed = applyPartyCommand(state, { type: "score", op: "remove", id: 1 });
    expect(removed.scoreboard.players.map((p) => p.id)).toEqual([2]);
    expect(applyPartyCommand(removed, { type: "score", op: "adjust", id: 1, delta: 1 })).toBe(removed);
  });

  it("keeps new player ids unique after a removal and caps the roster", () => {
    let state = applyPartyCommand(loaded(), { type: "score", op: "add", name: "A" });
    state = applyPartyCommand(state, { type: "score", op: "remove", id: 1 });
    state = applyPartyCommand(state, { type: "score", op: "add", name: "B" });
    expect(state.scoreboard.players[0]?.id).toBe(2);
    for (let i = 0; i < 25; i++) state = applyPartyCommand(state, { type: "score", op: "add", name: `P${i}` });
    expect(state.scoreboard.players).toHaveLength(20);
  });

  it("validates score commands", () => {
    expect(parsePartyCommand({ type: "score", op: "add", name: "  Kai  " })).toEqual({ type: "score", op: "add", name: "Kai" });
    expect(parsePartyCommand({ type: "score", op: "add", name: "" })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "score", op: "add", name: "x".repeat(25) })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "score", op: "adjust", id: 1, delta: 0.5 })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "score", op: "set", id: 1, score: -4 })).toEqual({ type: "score", op: "set", id: 1, score: -4 });
    for (const score of [0.5, "4", 100_000, null]) expect(parsePartyCommand({ type: "score", op: "set", id: 1, score })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "score", op: "remove", id: 0 })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "score", op: "explode" })).toHaveProperty("error");
  });

  it("shows and clears a banner", () => {
    const shown = applyPartyCommand(loaded(), { type: "banner", text: "Round 2" }, { now });
    expect(toDisplayState(shown).banner).toEqual({ text: "Round 2", shownAt: 1_000_000 });
    expect(applyPartyCommand(shown, { type: "banner", text: null }).banner).toBeNull();
  });

  it("keeps the scoreboard and music but drops the banner and timer on clear", () => {
    let state = applyPartyCommand(loaded(), { type: "score", op: "add", name: "Kai" });
    state = applyPartyCommand(state, { type: "music", enabled: true, volume: 0.6 });
    state = applyPartyCommand(state, { type: "banner", text: "Final" }, { now });
    state = applyPartyCommand(state, { type: "timer", seconds: 10, autoReveal: false }, { now });
    const cleared = applyPartyCommand(state, { type: "clear" });
    expect(cleared.scoreboard.players).toHaveLength(1);
    expect(cleared.music).toEqual({ enabled: true, volume: 0.6 });
    expect(cleared.banner).toBeNull();
    expect(cleared.timer).toBeNull();
    expect(applyPartyCommand(cleared, { type: "score", op: "add", name: "Next" }).scoreboard.players[1]?.id).toBe(2);
  });
});

describe("phone players (feature 90a)", () => {
  const player = (id: number, name: string, extra: Partial<PartyPlayer> = {}): PartyPlayer => ({
    id, name, score: 0, phone: false, connected: false, teamId: null, ...extra,
  });

  it("plans a join: add, claim a host-added or disconnected player, refuse a connected name", () => {
    const players = [player(1, "Aki"), player(2, "Bea", { phone: true, connected: false }), player(3, "Cid", { phone: true, connected: true })];
    expect(planJoin(players, "Dee")).toEqual({ add: true });
    expect(planJoin(players, "  aki ")).toEqual({ claimId: 1 });
    expect(planJoin(players, "BEA")).toEqual({ claimId: 2 });
    expect(planJoin(players, "cid")).toEqual({ error: "taken" });
  });

  it("refuses blank, too-long, and non-string names, and a full game", () => {
    expect(planJoin([], "   ")).toEqual({ error: "invalid" });
    expect(planJoin([], "x".repeat(25))).toEqual({ error: "invalid" });
    expect(planJoin([], 42)).toEqual({ error: "invalid" });
    const full = Array.from({ length: 20 }, (_, i) => player(i + 1, `P${i + 1}`));
    expect(planJoin(full, "New")).toEqual({ error: "full" });
    expect(planJoin(full, "p3")).toEqual({ claimId: 3 });
  });

  it("plans a rename against every other player's name", () => {
    const players = [player(1, "Aki"), player(2, "Bea")];
    expect(planRename(players, 1, "bea")).toEqual({ error: "taken" });
    expect(planRename(players, 1, "AKI")).toEqual({ name: "AKI" });
    expect(planRename(players, 1, "")).toEqual({ error: "invalid" });
  });

  it("adds or claims through playerJoin and tracks connection for phone players only", () => {
    let state = applyPartyCommand(initialPartyState(), { type: "score", op: "add", name: "Aki" });
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 1, delta: 2 });
    state = applyPartyCommand(state, { type: "playerJoin", name: "aki", claimId: 1 });
    expect(state.scoreboard.players).toEqual([player(1, "aki", { score: 2, phone: true })]);

    state = applyPartyCommand(state, { type: "playerJoin", name: "Bea", claimId: null });
    expect(state.scoreboard.players[1]).toEqual(player(2, "Bea", { phone: true }));
    expect(state.nextPlayerId).toBe(3);

    const online = applyPartyCommand(state, { type: "playerConnection", id: 2, connected: true });
    expect(online.scoreboard.players[1]?.connected).toBe(true);
    expect(online.version).toBe(state.version + 1);
    expect(applyPartyCommand(online, { type: "playerConnection", id: 2, connected: true })).toBe(online);

    const host = applyPartyCommand(initialPartyState(), { type: "score", op: "add", name: "Host" });
    expect(applyPartyCommand(host, { type: "playerConnection", id: 1, connected: true })).toBe(host);
  });

  it("never parses a phone command from the host route", () => {
    expect(parsePartyCommand({ type: "playerJoin", name: "Eve", claimId: null })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "playerConnection", id: 1, connected: true })).toHaveProperty("error");
  });

  it("shows join info on the idle screen always and in a game only while the chip is on", () => {
    const join = { code: "ABCD", urls: ["http://192.168.1.2:4003"] };
    expect(toDisplayState(initialPartyState(), join).join).toEqual(join);
    expect(toDisplayState(loaded(), join).join).toEqual(join);
    const hidden = applyPartyCommand(loaded(), { type: "joinInfo", visible: false });
    expect(toDisplayState(hidden, join).join).toBeNull();
    expect(toDisplayState(applyPartyCommand(hidden, { type: "clear" }), join).join).toEqual(join);
    expect(applyPartyCommand(hidden, { type: "clear" }).joinInfoVisible).toBe(false);
    expect(parsePartyCommand({ type: "joinInfo", visible: "no" })).toHaveProperty("error");
  });

  it("gives a phone its own view with no token or card id, and no answer before the reveal", () => {
    const guessing = applyPartyCommand(loaded(2), { type: "playerJoin", name: "Aki", claimId: null });
    const item = guessing.queue[0]!;
    const before = JSON.stringify(toPlayerState(guessing, 1));
    expect(before).not.toContain(item.answer.animeTitleEnglish);
    expect(before).not.toContain(item.answer.songTitle);
    expect(toPlayerState(guessing, 1).answer).toBeNull();

    const state = applyPartyCommand(guessing, { type: "reveal" });
    const view = toPlayerState(state, 1);
    expect(view).toMatchObject({ me: { id: 1, name: "Aki", score: 0 }, phase: "revealed", song: { number: 1, total: 2 } });
    expect(view.answer).toMatchObject({ anime: item.answer.animeTitleEnglish, song: item.answer.songTitle, artist: item.answer.artistName, slot: item.answer.themeSlot });
    const json = JSON.stringify(view);
    expect(json).not.toContain(item.token);
    expect(json).not.toContain("cardId");
    expect(toPlayerState(state, 99).me).toBeNull();
  });
});

describe("buzzer rounds (feature 90b)", () => {
  function withPlayers(state: PartyGameState, names: string[]) {
    return names.reduce((acc, name) => applyPartyCommand(acc, { type: "playerJoin", name, claimId: null }), state);
  }
  function ready() {
    let state = withPlayers(loaded(3), ["Aki", "Bea"]);
    state = applyPartyCommand(state, { type: "buzzer", enabled: true });
    return applyPartyCommand(state, { type: "play" });
  }

  it("refuses buzzes while multiple choice is on", () => {
    const state = applyPartyCommand(ready(), { type: "choices", enabled: true }, {
      choices: { category: "title", question: "Which?", options: ["A", "B"], correct: 0, guess: null, source: null },
    });
    expect(toPlayerState(state, 1).buzzer.canBuzz).toBe(false);
    expect(applyPartyCommand(state, { type: "buzz", playerId: 1 })).toBe(state);
  });

  it("accepts the first buzz, pauses, and lines up a second while answering", () => {
    const buzzed = applyPartyCommand(ready(), { type: "buzz", playerId: 1 });
    expect(buzzed).toMatchObject({ playing: false, buzz: { playerId: 1, lockedOut: [], winnerId: null } });
    expect(applyPartyCommand(buzzed, { type: "buzz", playerId: 1 })).toBe(buzzed);
    expect(toDisplayState(buzzed).buzz).toEqual({ answering: "Aki", waiting: [] });
    expect(toPlayerState(buzzed, 1).buzzer).toMatchObject({ answeringIsMe: true, canBuzz: false });
    expect(toPlayerState(buzzed, 2).buzzer).toMatchObject({ answering: "Aki", answeringIsMe: false, canBuzz: true, place: null });

    const queued = applyPartyCommand(buzzed, { type: "buzz", playerId: 2 });
    expect(queued).toMatchObject({ playing: false, buzz: { playerId: 1, waiting: [2] } });
    expect(applyPartyCommand(queued, { type: "buzz", playerId: 2 })).toBe(queued);
    expect(toDisplayState(queued).buzz).toEqual({ answering: "Aki", waiting: ["Bea"] });
    expect(toPlayerState(queued, 2).buzzer).toMatchObject({ canBuzz: false, place: 1 });
  });

  it("resets the buzzers: everyone may buzz again, at no cost, and the song plays on", () => {
    const buzzed = applyPartyCommand(applyPartyCommand(ready(), { type: "buzz", playerId: 1 }), { type: "buzz", playerId: 2 });
    const reset = applyPartyCommand(buzzed, { type: "buzzReset" });
    expect(reset).toMatchObject({ playing: true, phase: "guessing", buzz: { playerId: null, waiting: [], lockedOut: [], winnerId: null } });
    expect(reset.scoreboard).toEqual(buzzed.scoreboard);
    const wrong = applyPartyCommand(applyPartyCommand(ready(), { type: "buzz", playerId: 1 }), { type: "play" });
    expect(canBuzz(wrong, 1)).toBe(false);
    expect(canBuzz(applyPartyCommand(wrong, { type: "buzzReset" }), 1)).toBe(true);
    const paused = applyPartyCommand(applyPartyCommand(wrong, { type: "pause" }), { type: "buzzReset" });
    expect(paused.playing).toBe(false);
    expect(applyPartyCommand(reset, { type: "buzzReset" })).toBe(reset);
    expect(parsePartyCommand({ type: "buzzReset" })).toEqual({ type: "buzzReset" });
  });

  it("resets one player's buzzer and leaves everyone else's alone", () => {
    const line = applyPartyCommand(applyPartyCommand(ready(), { type: "buzz", playerId: 1 }), { type: "buzz", playerId: 2 });
    const reset = (state: PartyGameState, id: number) => applyPartyCommand(state, { type: "buzzReset", id });
    expect(reset(line, 1)).toMatchObject({ playing: false, buzz: { playerId: 2, waiting: [], lockedOut: [] } });
    expect(reset(line, 2)).toMatchObject({ playing: false, buzz: { playerId: 1, waiting: [] } });
    expect(reset(reset(line, 1), 2)).toMatchObject({ playing: true, buzz: { playerId: null }, scoreboard: line.scoreboard });
    const bothWrong = applyPartyCommand(applyPartyCommand(line, { type: "play" }), { type: "play" });
    const one = reset(bothWrong, 1);
    expect([canBuzz(one, 1), canBuzz(one, 2)]).toEqual([true, false]);
    expect(reset(one, 1)).toBe(one);
    expect(parsePartyCommand({ type: "buzzReset", id: 2 })).toEqual({ type: "buzzReset", id: 2 });
    expect(parsePartyCommand({ type: "buzzReset", id: "2" })).toHaveProperty("error");
  });

  it("shows the host a player's phone, or a sample one when nobody has joined", () => {
    const state = ready();
    expect(toPhonePreview(state, 1)).toEqual(toPlayerState(state, 1));
    expect(toPhonePreview(state, 99)).toMatchObject({ me: { name: "Player", score: 0 }, buzzer: { canBuzz: true } });
  });

  it("refuses a buzz with the buzzer off, after the reveal, or from an unknown player", () => {
    const off = applyPartyCommand(ready(), { type: "buzzer", enabled: false });
    expect(applyPartyCommand(off, { type: "buzz", playerId: 1 })).toBe(off);
    const revealed = applyPartyCommand(ready(), { type: "reveal" });
    expect(applyPartyCommand(revealed, { type: "buzz", playerId: 1 })).toBe(revealed);
    const on = ready();
    expect(applyPartyCommand(on, { type: "buzz", playerId: 42 })).toBe(on);
    const idle = applyPartyCommand(withPlayers(initialPartyState(), ["Aki"]), { type: "buzzer", enabled: true });
    expect(applyPartyCommand(idle, { type: "buzz", playerId: 1 })).toBe(idle);
  });

  it("points for whoever is answering record the winner and play on, with the answer still hidden", () => {
    let state = applyPartyCommand(ready(), { type: "buzz", playerId: 2 });
    state = applyPartyCommand(state, { type: "score", op: "mark", id: 2, mark: "anime", on: true });
    expect(state).toMatchObject({ phase: "guessing", playing: true, buzz: { playerId: null, winnerId: 2 } });
    expect(toDisplayState(state).answer).toBeNull();
    const more = applyPartyCommand(state, { type: "score", op: "mark", id: 2, mark: "song", on: true });
    expect(more).toMatchObject({ phase: "guessing", playing: true });
    const second = applyPartyCommand(applyPartyCommand(more, { type: "buzz", playerId: 1 }), { type: "score", op: "adjust", id: 1, delta: 1 });
    expect(second).toMatchObject({ phase: "guessing", playing: true, buzz: { playerId: null, winnerId: 2 } });
    expect(applyPartyCommand(state, { type: "reveal" })).toMatchObject({ phase: "revealed", buzz: { winnerId: 2 } });
    expect(state.scoreboard.players.find((p) => p.id === 2)?.score).toBe(1);
    expect(toDisplayState(state).buzz).toEqual({ answering: null, waiting: [] });
    expect(toDisplayState(state).roundPoints).toEqual([{ id: 2, name: "Bea", points: 1, marks: ["anime"] }]);
    expect(toPlayerState(state, 1).buzzer.winner).toBe("Bea");
  });

  it("playing on locks the player out, resumes, and lets another player buzz", () => {
    let state = applyPartyCommand(ready(), { type: "buzz", playerId: 1 });
    state = applyPartyCommand(state, { type: "play" });
    expect(state).toMatchObject({ phase: "guessing", playing: true, buzz: { playerId: null, lockedOut: [1] } });
    expect(state.scoreboard.players.every((p) => p.score === 0)).toBe(true);
    expect(applyPartyCommand(state, { type: "buzz", playerId: 1 })).toBe(state);
    expect(toPlayerState(state, 1).buzzer).toMatchObject({ lockedOut: true, canBuzz: false });
    expect(applyPartyCommand(state, { type: "buzz", playerId: 2 }).buzz.playerId).toBe(2);
  });

  it("holds an auto-reveal timer while someone answers and reveals once they are wrong", () => {
    let state = applyPartyCommand(ready(), { type: "timer", seconds: 10, autoReveal: true }, { now: () => 1_000 });
    state = applyPartyCommand(state, { type: "buzz", playerId: 1 });
    expect(timerMayReveal(state)).toBe(false);
    const late = applyPartyCommand(state, { type: "play" }, { now: () => 20_000 });
    expect(late).toMatchObject({ phase: "revealed", buzz: { lockedOut: [1] } });
    const early = applyPartyCommand(state, { type: "play" }, { now: () => 5_000 });
    expect(early.phase).toBe("guessing");
    expect(timerMayReveal(early)).toBe(true);
  });

  it("clears the buzz on a move and on End game, and keeps the buzzer setting", () => {
    let state = applyPartyCommand(ready(), { type: "buzz", playerId: 1 });
    state = applyPartyCommand(state, { type: "play" });
    const moved = applyPartyCommand(state, { type: "next" });
    expect(moved.buzz).toEqual({ playerId: null, waiting: [], lockedOut: [], winnerId: null });
    const cleared = applyPartyCommand(state, { type: "clear" });
    expect(cleared.buzz).toEqual({ playerId: null, waiting: [], lockedOut: [], winnerId: null });
    expect(cleared.buzzerEnabled).toBe(true);
  });

  const lineUp = () => [1, 2].reduce((state, playerId) => applyPartyCommand(state, { type: "buzz", playerId }), ready());

  it("playing on hands the answer to the next in line, and the song resumes after the last", () => {
    let state = applyPartyCommand(lineUp(), { type: "play" });
    expect(state).toMatchObject({ phase: "guessing", playing: false, buzz: { playerId: 2, waiting: [], lockedOut: [1] } });
    expect(applyPartyCommand(state, { type: "buzz", playerId: 1 })).toBe(state);
    state = applyPartyCommand(state, { type: "play" });
    expect(state).toMatchObject({ playing: true, buzz: { playerId: null, waiting: [], lockedOut: [1, 2] } });
  });

  it("clears the line on a right answer, on a reveal, and when the buzzer goes off", () => {
    expect(applyPartyCommand(lineUp(), { type: "score", op: "mark", id: 1, mark: "anime", on: true }).buzz).toMatchObject({ playerId: null, waiting: [], winnerId: 1 });
    expect(applyPartyCommand(lineUp(), { type: "reveal" }).buzz).toMatchObject({ playerId: null, waiting: [] });
    expect(applyPartyCommand(lineUp(), { type: "buzzer", enabled: false }).buzz).toMatchObject({ playerId: 1, waiting: [] });
  });

  it("holds an expired timer's reveal until everyone in line has answered", () => {
    const late = { now: () => 20_000 };
    let state = applyPartyCommand(ready(), { type: "timer", seconds: 10, autoReveal: true }, { now: () => 0 });
    for (const playerId of [1, 2]) state = applyPartyCommand(state, { type: "buzz", playerId });
    state = applyPartyCommand(state, { type: "play" }, late);
    expect(state).toMatchObject({ phase: "guessing", buzz: { playerId: 2 } });
    expect(applyPartyCommand(state, { type: "play" }, late).phase).toBe("revealed");
  });

  it("keeps waiting while points go to someone else", () => {
    expect(applyPartyCommand(lineUp(), { type: "score", op: "adjust", id: 2, delta: 1 })).toMatchObject({ phase: "guessing", playing: false, buzz: { playerId: 1 } });
  });

  it("moves the line up when a player in it is removed", () => {
    expect(applyPartyCommand(lineUp(), { type: "score", op: "remove", id: 1 }).buzz).toMatchObject({ playerId: 2, waiting: [] });
    expect(applyPartyCommand(lineUp(), { type: "score", op: "remove", id: 2 }).buzz).toMatchObject({ playerId: 1, waiting: [] });
  });

  it("drops a buzz whose player is removed and leaves playback paused", () => {
    let state = applyPartyCommand(ready(), { type: "buzz", playerId: 1 });
    state = applyPartyCommand(state, { type: "score", op: "remove", id: 1 });
    expect(state).toMatchObject({ playing: false, buzz: { playerId: null } });
    expect(applyPartyCommand(state, { type: "play" })).toMatchObject({ playing: true, buzz: { lockedOut: [] } });
  });

  it("never parses a buzz from the host route, but parses the host's own buzzer commands", () => {
    expect(parsePartyCommand({ type: "buzz", playerId: 1 })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "buzzer", enabled: true })).toEqual({ type: "buzzer", enabled: true });
  });
});

describe("per-song awards (feature 90c)", () => {
  function game() {
    let state = ["Aki", "Bea"].reduce(
      (acc, name) => applyPartyCommand(acc, { type: "playerJoin", name, claimId: null }),
      loaded(3),
    );
    state = applyPartyCommand(state, { type: "reveal" });
    return state;
  }
  const score = (state: PartyGameState, id: number) => state.scoreboard.players.find((p) => p.id === id)?.score;
  const creditedTo = (state: PartyGameState) => state.awards[state.queue[state.index]!.token] ?? [];

  it("credits the song to a player given a point, until it is taken back", () => {
    let state = applyPartyCommand(game(), { type: "score", op: "adjust", id: 2, delta: 1 });
    expect(score(state, 2)).toBe(1);
    expect(creditedTo(state)).toEqual([2]);
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 2, delta: -1 });
    expect(score(state, 2)).toBe(0);
    expect(creditedTo(state)).toEqual([]);
  });

  it("credits nobody for an unknown player or without a song", () => {
    const state = game();
    expect(applyPartyCommand(state, { type: "score", op: "adjust", id: 9, delta: 1 })).toBe(state);
    const idle = applyPartyCommand(initialPartyState(), { type: "playerJoin", name: "Aki", claimId: null });
    expect(applyPartyCommand(idle, { type: "score", op: "adjust", id: 1, delta: 1 }).awards).toEqual({});
  });

  it("records a right buzz, and taking the point back clears the winner", () => {
    let state = ["Aki"].reduce((acc, name) => applyPartyCommand(acc, { type: "playerJoin", name, claimId: null }), loaded(2));
    state = applyPartyCommand(state, { type: "buzzer", enabled: true });
    state = applyPartyCommand(state, { type: "buzz", playerId: 1 });
    state = applyPartyCommand(state, { type: "score", op: "mark", id: 1, mark: "anime", on: true });
    expect(creditedTo(state)).toEqual([1]);
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 1, delta: -1 });
    expect(state.buzz.winnerId).toBeNull();
    expect(score(state, 1)).toBe(0);
  });

  it("keeps awards across moves and resets them on a new load and on End game", () => {
    let state = applyPartyCommand(game(), { type: "score", op: "adjust", id: 1, delta: 1 });
    state = applyPartyCommand(state, { type: "next" });
    expect(creditedTo(state)).toEqual([]);
    state = applyPartyCommand(state, { type: "previous" });
    expect(creditedTo(state)).toEqual([1]);
    const reloaded = applyPartyCommand(state, { type: "load", cardIds: [1] }, { loaded: items(2) });
    expect(reloaded.awards).toEqual({});
    expect(applyPartyCommand(state, { type: "clear" }).awards).toEqual({});
  });
});

describe("card edits reach the queue", () => {
  it("updates every queued copy of the card", () => {
    const state = loaded(3);
    const cardId = state.queue[1]!.cardId;
    const next = applyPartyCommand(state, { type: "cardEdited", cardId, songTitle: "New", themeSlot: "ED2", artistName: "Who" });
    expect(next.queue[1]!.answer).toMatchObject({ songTitle: "New", themeSlot: "ED2", artistName: "Who" });
    expect(next.queue[0]).toBe(state.queue[0]);
    expect(applyPartyCommand(state, { type: "cardEdited", cardId: 9999, songTitle: "x", themeSlot: "OP1", artistName: "y" })).toBe(state);
  });
});

describe("per-song effects from the queue menu", () => {
  const blurred = { blur: 40, pixelate: 0, decay: false, decaySeconds: 20, muted: false, picture: "video" as const };
  const started = () => applyPartyCommand(loaded(4), { type: "jump", index: 1 });

  it("sets and clears an override on upcoming songs only", () => {
    const state = started();
    const set = applyPartyCommand(state, { type: "queueEffects", index: 2, effects: blurred });
    expect(set.queue[2]!.effects).toEqual(blurred);
    expect(toHostState(set).queue[2]!.effects).toEqual(blurred);
    expect(applyPartyCommand(set, { type: "queueEffects", index: 2, effects: null }).queue[2]).not.toHaveProperty("effects");
    expect(applyPartyCommand(state, { type: "queueEffects", index: 1, effects: blurred })).toBe(state);
    expect(applyPartyCommand(state, { type: "queueEffects", index: 9, effects: blurred })).toBe(state);
  });

  it("applies the override when the song starts, ahead of the armed next effects", () => {
    let state = applyPartyCommand(started(), { type: "queueEffects", index: 2, effects: blurred });
    state = applyPartyCommand(state, { type: "effects", target: "next", effects: { ...blurred, blur: 0, muted: true } });
    const moved = applyPartyCommand(state, { type: "next" });
    expect(moved.effects).toEqual(blurred);
    expect(moved.nextEffects).toBeNull();
  });

  it("picks one effect per song for random, which stays on", () => {
    const randomFx = { ...blurred, blur: 0, muted: true, random: true };
    const picks = [0, 0.4, 0.9].map((roll) =>
      applyPartyCommand(applyPartyCommand(started(), { type: "queueEffects", index: 2, effects: randomFx }), { type: "next" }, { random: () => roll }).effects,
    );
    expect(picks.map((fx) => fx.blur > 0 || fx.pixelate > 0 || fx.picture === "bubbles")).toEqual([true, true, true]);
    expect(picks.every((fx) => fx.muted && fx.random === true)).toBe(true);
    expect(new Set(picks.map((fx) => `${fx.blur}-${fx.pixelate}-${fx.picture}`)).size).toBe(3);
  });

  it("parses the command", () => {
    expect(parsePartyCommand({ type: "queueEffects", index: 2, effects: null })).toEqual({ type: "queueEffects", index: 2, effects: null });
    expect(parsePartyCommand({ type: "queueEffects", index: -1, effects: null })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "queueEffects", index: 2, effects: { ...blurred, random: true } })).toMatchObject({ effects: { random: true } });
  });
});

describe("queue editing (feature 90c)", () => {
  const tokens = (state: PartyGameState) => state.queue.map((item) => item.token);
  function playing(count = 5) {
    let state = applyPartyCommand(loaded(count), { type: "jump", index: 1 });
    state = applyPartyCommand(state, { type: "play" });
    return state;
  }

  it("removes and moves only songs still to come", () => {
    const state = playing();
    expect(tokens(applyPartyCommand(state, { type: "queueRemove", index: 3 }))).toEqual(["t1", "t2", "t3", "t5"]);
    expect(applyPartyCommand(state, { type: "queueRemove", index: 1 })).toBe(state);
    expect(applyPartyCommand(state, { type: "queueRemove", index: 0 })).toBe(state);
    expect(applyPartyCommand(state, { type: "queueRemove", index: 9 })).toBe(state);

    const moved = applyPartyCommand(state, { type: "queueMove", from: 4, to: 2 });
    expect(tokens(moved)).toEqual(["t1", "t2", "t5", "t3", "t4"]);
    expect(moved).toMatchObject({ index: 1, playing: true, phase: "guessing" });
    expect(applyPartyCommand(state, { type: "queueMove", from: 4, to: 1 })).toBe(state);
    expect(applyPartyCommand(state, { type: "queueMove", from: 2, to: 5 })).toBe(state);
    expect(applyPartyCommand(state, { type: "queueMove", from: 3, to: 3 })).toBe(state);
  });

  it("drops a removed song's awards", () => {
    let state = applyPartyCommand(playing(), { type: "playerJoin", name: "Aki", claimId: null });
    state = applyPartyCommand(state, { type: "jump", index: 3 });
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 1, delta: 1 });
    state = applyPartyCommand(state, { type: "jump", index: 1 });
    expect(Object.keys(applyPartyCommand(state, { type: "queueRemove", index: 3 }).awards)).toEqual([]);
  });

  it("appends new songs without moving the current one, skipping ones already queued", () => {
    const state = playing(3);
    const extra = [
      toQueueItem(card({ id: 2 }), { kind: "video", source: { type: "remote", url: AMQ } }, "dup"),
      toQueueItem(card({ id: 7 }), { kind: "video", source: { type: "remote", url: AMQ } }, "t7"),
    ];
    const appended = applyPartyCommand(state, { type: "load", cardIds: [2, 7], append: true }, { loaded: extra });
    expect(tokens(appended)).toEqual(["t1", "t2", "t3", "t7"]);
    expect(appended).toMatchObject({ index: 1, playing: true, phase: "guessing" });
    const onlyDup = applyPartyCommand(state, { type: "load", cardIds: [2], append: true }, { loaded: [extra[0]!] });
    expect(onlyDup).toBe(state);
  });

  it("starts a fresh game when appending with nothing loaded", () => {
    const fresh = applyPartyCommand(initialPartyState(), { type: "load", cardIds: [1], append: true }, { loaded: items(2) });
    expect(fresh).toMatchObject({ index: 0, playing: false });
  });

  describe("placing songs into a running game", () => {
    const fresh = (id: number, token: string) =>
      toQueueItem(card({ id }), { kind: "video", source: { type: "remote", url: AMQ } }, token);
    const place = (state: PartyGameState, cardIds: number[], position: "next" | "end" | undefined, extra: PartyQueueItem[] = []) =>
      applyPartyCommand(state, { type: "load", cardIds, append: true, ...(position ? { position } : {}) }, { loaded: extra });

    it("cues a new song right after the current one, or adds it at the bottom", () => {
      expect(tokens(place(playing(), [9], "next", [fresh(9, "n9")]))).toEqual(["t1", "t2", "n9", "t3", "t4", "t5"]);
      expect(tokens(place(playing(), [9], "end", [fresh(9, "n9")]))).toEqual(["t1", "t2", "t3", "t4", "t5", "n9"]);
    });

    it("moves a song already waiting instead of skipping it", () => {
      const cued = place(playing(), [5], "next");
      expect(tokens(cued)).toEqual(["t1", "t2", "t5", "t3", "t4"]);
      expect(cued.queue[2]!.manual).toBe(true);
      expect(cued).toMatchObject({ index: 1, playing: true, phase: "guessing" });
      expect(tokens(place(playing(), [3], "end"))).toEqual(["t1", "t2", "t4", "t5", "t3"]);
    });

    it("leaves the song on screen alone", () => {
      const state = playing();
      expect(place(state, [2], "next", [fresh(2, "dup")])).toBe(state);
      expect(tokens(place(state, [2, 4], "next"))).toEqual(["t1", "t2", "t4", "t3", "t5"]);
    });

    it("queues a fresh copy of a song already played", () => {
      expect(tokens(place(playing(), [1], "next", [fresh(1, "again")]))).toEqual(["t1", "t2", "again", "t3", "t4", "t5"]);
      expect(tokens(place(playing(), [1], "end", [fresh(1, "again")]))).toEqual(["t1", "t2", "t3", "t4", "t5", "again"]);
    });

    it("keeps several songs in the order given, mixing moved and new ones", () => {
      expect(tokens(place(playing(), [5, 9, 3], "next", [fresh(9, "n9")]))).toEqual(["t1", "t2", "t5", "n9", "t3", "t4"]);
      expect(tokens(place(playing(), [5, 9, 3], "end", [fresh(9, "n9")]))).toEqual(["t1", "t2", "t4", "t5", "n9", "t3"]);
    });

    it("adds at the bottom when no position is given, and changes nothing for a no-op move", () => {
      expect(tokens(place(playing(), [9], undefined, [fresh(9, "n9")]))).toEqual(["t1", "t2", "t3", "t4", "t5", "n9"]);
      const state = playing();
      expect(place(state, [3], "next")).toBe(state);
      expect(place(state, [5], "end")).toBe(state);
    });

    it("parses position and rejects anything else", () => {
      expect(parsePartyCommand({ type: "load", cardIds: [1], append: true, position: "next" })).toMatchObject({ position: "next" });
      expect(parsePartyCommand({ type: "load", cardIds: [1], append: true })).not.toHaveProperty("position");
      expect(parsePartyCommand({ type: "load", cardIds: [1], append: true, position: "top" })).toHaveProperty("error");
    });
  });

  it("parses the queue commands and rejects bad indexes", () => {
    expect(parsePartyCommand({ type: "queueRemove", index: 2 })).toEqual({ type: "queueRemove", index: 2 });
    expect(parsePartyCommand({ type: "queueRemove", index: -1 })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "queueMove", from: 1, to: "2" })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "load", cardIds: [1], append: "yes" })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "load", cardIds: [1], append: true })).toMatchObject({ append: true });
  });
});

describe("round summary (feature 90d)", () => {
  function played() {
    let state = ["Aki", "Bea", "Cid"].reduce(
      (acc, name) => applyPartyCommand(acc, { type: "playerJoin", name, claimId: null }),
      loaded(3),
    );
    state = applyPartyCommand(state, { type: "reveal" });
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 2, delta: 1 });
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 3, delta: 1 });
    state = applyPartyCommand(state, { type: "next" });
    return state;
  }

  it("shows and hides on command, and a move hides it", () => {
    const shown = applyPartyCommand(played(), { type: "summary", visible: true });
    expect(toDisplayState(shown).summary).not.toBeNull();
    expect(toHostState(shown).summaryVisible).toBe(true);
    expect(toDisplayState(applyPartyCommand(shown, { type: "summary", visible: false })).summary).toBeNull();
    expect(applyPartyCommand(shown, { type: "next" }).summaryVisible).toBe(false);
    expect(applyPartyCommand(shown, { type: "clear" }).summaryVisible).toBe(false);
    expect(toDisplayState(played()).summary).toBeNull();
  });

  it("shows on Next from the last song", () => {
    let state = applyPartyCommand(played(), { type: "jump", index: 2 });
    state = applyPartyCommand(state, { type: "next" });
    expect(state).toMatchObject({ index: 2, summaryVisible: true });
    expect(applyPartyCommand(state, { type: "next" })).toBe(state);
  });

  it("answers the song on screen and lets it play out when the game ends", () => {
    const playing = { ...applyPartyCommand(played(), { type: "play" }), skipping: true };
    expect(playing.phase).toBe("guessing");
    const over = applyPartyCommand(playing, { type: "summary", visible: true });
    expect(over).toMatchObject({ phase: "revealed", playing: true, index: playing.index, summaryVisible: true, skipping: false, timer: null });
    expect(applyPartyCommand(over, { type: "summary", visible: true })).toBe(over);
    expect(applyPartyCommand(over, { type: "summary", visible: false })).toMatchObject({ summaryVisible: false, index: playing.index });
  });

  it("stops a quiz video at once, and takes no more buzzes on it", () => {
    const state = applyPartyCommand(applyPartyCommand(played(), { type: "buzzer", enabled: true }), { type: "play" });
    const video = { ...state, queue: state.queue.map((item) => ({ ...item, video: true as const })) } as unknown as PartyGameState;
    const over = applyPartyCommand(video, { type: "summary", visible: true });
    expect(over).toMatchObject({ phase: "guessing", playing: false, summaryVisible: true });
    expect(canBuzz(over, 1)).toBe(false);
  });

  it("tells each phone how the game went, only once it is over", () => {
    expect(toPlayerState(played(), 2).over).toBeNull();
    const over = applyPartyCommand(played(), { type: "summary", visible: true });
    expect(toPlayerState(over, 2).over).toEqual({ place: 1, of: 3, score: 1, team: null });
    expect(toPlayerState(over, 1).over).toEqual({ place: 3, of: 3, score: 0, team: null });
    expect(toPlayerState(over, 2).log).toHaveLength(2);
    const scoreless = applyPartyCommand(over, { type: "score", op: "reset" });
    expect(toPlayerState(scoreless, 2).over?.place).toBeNull();
  });

  it("ranks ties together and counts the songs played", () => {
    const summary = buildSummary(played());
    expect(summary.standings).toEqual([
      { id: 2, rank: 1, name: "Bea", score: 1 },
      { id: 3, rank: 1, name: "Cid", score: 1 },
      { id: 1, rank: 3, name: "Aki", score: 0 },
    ]);
    expect(summary.played).toBe(1);
    const stat = { id: "allSong", title: "Most played song ever", winner: "A", detail: "Show, 2 times" };
    const later = buildSummary(played(), { scores: { 2: { sessions: 4, points: 30 } }, stats: [stat] });
    expect(later.standings.map((row) => row.allTime)).toEqual([{ sessions: 4, points: 30 }, undefined, undefined]);
    expect(later.stats.at(-1)).toEqual(stat);
  });

  it("parses the summary command", () => {
    expect(parsePartyCommand({ type: "summary", visible: true })).toEqual({ type: "summary", visible: true });
    expect(parsePartyCommand({ type: "summary", visible: 1 })).toHaveProperty("error");
  });
});

describe("round points (feature 91a)", () => {
  function game(count = 3) {
    return ["Aki", "Bea"].reduce(
      (acc, name) => applyPartyCommand(acc, { type: "playerJoin", name, claimId: null }),
      loaded(count),
    );
  }
  const plus = (state: PartyGameState, id: number, delta = 1) =>
    applyPartyCommand(state, { type: "score", op: "adjust", id, delta });
  const round = (state: PartyGameState) => toDisplayState(state).roundPoints;

  it("adds quick +1s into one tally, ranked by points", () => {
    let state = game();
    for (let i = 0; i < 4; i++) state = plus(state, 1);
    state = plus(state, 2);
    expect(round(state)).toEqual([
      { id: 1, name: "Aki", points: 4, marks: [] },
      { id: 2, name: "Bea", points: 1, marks: [] },
    ]);
  });

  it("keeps a net zero, so the display can show the point going, and a negative net", () => {
    let state = applyPartyCommand(applyPartyCommand(game(), { type: "reveal" }), { type: "score", op: "adjust", id: 2, delta: 1 });
    expect(round(state)).toEqual([{ id: 2, name: "Bea", points: 1, marks: [] }]);
    state = applyPartyCommand(state, { type: "score", op: "adjust", id: 2, delta: -1 });
    expect(round(state)).toEqual([{ id: 2, name: "Bea", points: 0, marks: [] }]);
    expect(round(plus(state, 1, -1))).toContainEqual({ id: 1, name: "Aki", points: -1, marks: [] });
    expect(toHostState(state).roundPoints).toEqual(round(state));
  });

  it("starts empty on every song move, a new load, and End game", () => {
    const scored = plus(game(), 1);
    for (const command of [
      { type: "next" },
      { type: "jump", index: 2 },
      { type: "clear" },
    ] as const) {
      expect(round(applyPartyCommand(scored, command))).toEqual([]);
    }
    const second = plus(applyPartyCommand(game(), { type: "next" }), 1);
    expect(round(applyPartyCommand(second, { type: "previous" }))).toEqual([]);
    const reloaded = applyPartyCommand(scored, { type: "load", cardIds: [1] }, { loaded: items(2) });
    expect(round(reloaded)).toEqual([]);
    const appended = applyPartyCommand(scored, { type: "load", cardIds: [9], append: true }, { loaded: items(5).slice(3) });
    expect(round(appended)).toEqual([{ id: 1, name: "Aki", points: 1, marks: [] }]);
  });

  it("counts no round without a song, and Reset scores or removing a player clears theirs", () => {
    const idle = ["Aki"].reduce((acc, name) => applyPartyCommand(acc, { type: "playerJoin", name, claimId: null }), initialPartyState());
    const adjusted = plus(idle, 1);
    expect(adjusted.scoreboard.players[0]!.score).toBe(1);
    expect(adjusted.roundPoints).toEqual({});
    const scored = plus(plus(game(), 1), 2);
    expect(round(applyPartyCommand(scored, { type: "score", op: "reset" }))).toEqual([]);
    expect(round(applyPartyCommand(scored, { type: "score", op: "remove", id: 1 }))).toEqual([{ id: 2, name: "Bea", points: 1, marks: [] }]);
  });
});

describe("title card settings", () => {
  it("clamps the blur and refuses unknown models", () => {
    expect(parsePartyCommand({ type: "censorSettings", settings: { auto: true, blur: 500, model: "opus", levels: ["hard", "easy"] } })).toEqual({
      type: "censorSettings",
      settings: { auto: true, blur: 100, model: "opus", levels: ["easy", "hard"] },
    });
    for (const settings of [null, { auto: 1, blur: 50, model: "opus", levels: [] }, { auto: true, blur: "50", model: "opus", levels: [] }, { auto: true, blur: 50, model: "gpt", levels: [] }, { auto: true, blur: 50, model: "opus" }]) {
      expect(parsePartyCommand({ type: "censorSettings", settings })).toHaveProperty("error");
    }
  });

  it("checks the song and box numbers", () => {
    expect(parsePartyCommand({ type: "censorScan", index: 2 })).toEqual({ type: "censorScan", index: 2 });
    expect(parsePartyCommand({ type: "censorRemove", index: 2 })).toEqual({ type: "censorRemove", index: 2 });
    expect(parsePartyCommand({ type: "censorRemove", index: 2, box: 1 })).toEqual({ type: "censorRemove", index: 2, box: 1 });
    expect(parsePartyCommand({ type: "censorScan", index: -1 })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "censorRemove", index: 2, box: "1" })).toHaveProperty("error");
  });
});

describe("current clip for the host", () => {
  it("names the playing song's clip, and nothing with no game", () => {
    const game = loaded(2);
    expect(toHostState(game).currentToken).toBe(game.queue[game.index]!.token);
    expect(toHostState(applyPartyCommand(game, { type: "clear" })).currentToken).toBeNull();
  });
});

describe("removed censor", () => {
  it("refuses the old censor commands", () => {
    for (const type of ["censor", "censorStyle", "censorRecord", "censorForget"]) {
      expect(parsePartyCommand({ type, censor: null }), type).toHaveProperty("error");
    }
  });
});

describe("queue shuffle and team rows", () => {
  it("shuffles only the songs still to come", () => {
    const game = applyPartyCommand(loaded(6), { type: "next" });
    const shuffledGame = applyPartyCommand(game, { type: "queueShuffle" }, { random: () => 0 });
    expect(shuffledGame.queue.slice(0, 2)).toEqual(game.queue.slice(0, 2));
    expect(shuffledGame.queue.map((item) => item.token).sort()).toEqual(game.queue.map((item) => item.token).sort());
    expect(shuffledGame.queue.slice(2).map((item) => item.token)).not.toEqual(game.queue.slice(2).map((item) => item.token));
    expect(applyPartyCommand(loaded(2), { type: "queueShuffle" })).toBeDefined();
  });

  it("refuses the removed blackout and cover pictures and accepts music", () => {
    const fx = { blur: 0, pixelate: 0, decay: false, decaySeconds: 20, muted: false };
    expect(parsePartyCommand({ type: "effects", target: "current", effects: { ...fx, picture: "blackout" } })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "effects", target: "current", effects: { ...fx, picture: "cover" } })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "effects", target: "current", effects: { ...fx, picture: "music" } })).not.toHaveProperty("error");
  });

  it("lists a team's players with their own scores, best first", () => {
    let game = loaded(1);
    for (const name of ["Ann", "Bob"]) game = applyPartyCommand(game, { type: "score", op: "add", name });
    game = applyPartyCommand(game, { type: "score", op: "teamAdd", name: "Red" });
    const ids = game.scoreboard.players.map((p) => p.id);
    const teamId = game.scoreboard.teams[0]!.id;
    for (const id of ids) game = applyPartyCommand(game, { type: "score", op: "assign", id, teamId });
    game = applyPartyCommand(game, { type: "score", op: "adjust", id: ids[1]!, delta: 3 });
    const [row] = scoreRows(game);
    expect(row).toMatchObject({ name: "Red", score: 3 });
    expect(row!.memberRows!.map((m) => m.name)).toEqual(["Bob", "Ann"]);
  });
});

describe("rules", () => {
  it("preserves colors after clearing and adjusts display offsets when trimming", () => {
    const colors = [{ start: 2, end: 4, color: "#66ff99" }];
    const command = { type: "rules", text: "  +2 anime", colors } as const;
    expect(parsePartyCommand(command)).toEqual(command);
    expect(parsePartyCommand({ ...command, text: "a" })).toHaveProperty("error");
    const state = applyPartyCommand(initialPartyState(), command);
    expect(toHostState(applyPartyCommand(state, { type: "clear" })).ruleColors).toEqual(colors);
    expect(toDisplayState(applyPartyCommand(state, { type: "score", op: "show", visible: true })).ruleColors)
      .toEqual([{ start: 0, end: 2, color: "#66ff99" }]);
    expect(toDisplayState(applyPartyCommand(state, { type: "score", op: "show", visible: false })).ruleColors).toEqual([]);
  });

  it("keeps the text, gives the display trimmed rules or nothing, and survives End game", () => {
    let s = applyPartyCommand(initialPartyState(), { type: "score", op: "show", visible: true });
    expect(toDisplayState(s).rules).toBeNull();
    s = applyPartyCommand(s, { type: "rules", text: "  Buzz first.\nNo cheating.  " });
    expect(toDisplayState(s).rules).toBe("Buzz first.\nNo cheating.");
    // The rules sit on the scoreboard panel, so S hides both.
    expect(toDisplayState(applyPartyCommand(s, { type: "score", op: "show", visible: false })).rules).toBeNull();
    expect(toHostState(s).rules).toBe("  Buzz first.\nNo cheating.  ");
    expect(applyPartyCommand(s, { type: "clear" }).rules).toBe(s.rules);
    expect(toDisplayState(applyPartyCommand(s, { type: "rules", text: "   " })).rules).toBeNull();
  });

  it("validates the command", () => {
    expect(parsePartyCommand({ type: "rules", text: "x" })).toEqual({ type: "rules", text: "x" });
    expect(parsePartyCommand({ type: "rules" })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "rules", text: "x".repeat(2001) })).toHaveProperty("error");
  });
});

describe("theme history", () => {
  it("accepts an explicit lookup for a song and starts each song without history", () => {
    const lookup = { type: "loadHistory", token: "t1" };
    expect(parsePartyCommand(lookup)).toEqual(lookup);
    expect(parsePartyCommand({ ...lookup, token: "" })).toHaveProperty("error");
    const state = withThemeHistory(loaded(), "t1", []);
    const next = applyPartyCommand(state, { type: "next" });
    expect(next.themeHistory).toBeNull();
    expect(applyPartyCommand(next, { type: "previous" }).themeHistory).toBeNull();
  });

  const entry = (slot: string, match: "playing" | "same" | null) => ({ slot, song: `Song ${slot}`, artist: "A", versions: [], match, slotMatters: false });
  const shows = [{ aniListId: 9, title: "Secret Show", year: 2009, current: true, themes: [entry("OP1", "playing"), entry("OP7", "same"), entry("ED1", null)] }];

  it("reaches the host at once, but players and the display only after the reveal", () => {
    const guessing = withThemeHistory(loaded(), "t1", shows);
    expect(toHostState(guessing).themeHistory).toEqual(shows);
    expect(JSON.stringify([toPlayerState(guessing, 1), toDisplayState(guessing)])).not.toContain("Secret Show");
    const revealed = applyPartyCommand(guessing, { type: "reveal" });
    expect(toPlayerState(revealed, 1).themeHistory).toEqual(shows);
    expect(toDisplayState(revealed).alsoUsed[0]!.themes.map((theme) => theme.slot)).toEqual(["OP7"]);
  });

  it("lists the show on the display only when the host asks, once revealed, at the row the host scrolled to", () => {
    const guessing = withThemeHistory(loaded(), "t1", shows);
    expect(applyPartyCommand(guessing, { type: "showList", enabled: true })).toBe(guessing);
    const answered = applyPartyCommand(guessing, { type: "reveal" });
    expect(toDisplayState(answered).showList).toBeNull();
    const revealed = applyPartyCommand(applyPartyCommand(answered, { type: "showList", enabled: true }), { type: "showListScroll", token: "t1", line: 1.5 });
    expect(toHostState(revealed)).toMatchObject({ showList: true, showListLine: 1.5 });
    expect(toDisplayState(revealed).showList).toEqual({ shows, line: 1.5 });
    expect(toDisplayState(applyPartyCommand(revealed, { type: "showList", enabled: false })).showList).toBeNull();
    expect(toDisplayState({ ...revealed, revealFields: { ...revealed.revealFields, song: false } }).showList).toBeNull();
  });

  it("takes the list off at the next song, and ignores a scroll meant for the last one", () => {
    const scrolled = applyPartyCommand(applyPartyCommand(applyPartyCommand(loaded(), { type: "reveal" }), { type: "showList", enabled: true }), { type: "showListScroll", token: "t1", line: 4 });
    const next = applyPartyCommand(scrolled, { type: "next" });
    expect(next).toMatchObject({ showList: false, showListLine: 0 });
    expect(applyPartyCommand(next, { type: "reveal" }).showList).toBe(false);
    expect(applyPartyCommand(next, { type: "showListScroll", token: "t1", line: 4 })).toBe(next);
    expect(applyPartyCommand(scrolled, { type: "clear" }).showList).toBe(false);
  });

  it("validates the list commands", () => {
    expect(parsePartyCommand({ type: "showList", enabled: true })).toEqual({ type: "showList", enabled: true });
    expect(parsePartyCommand({ type: "showListScroll", token: "t1", line: 2.5 })).toEqual({ type: "showListScroll", token: "t1", line: 2.5 });
    for (const line of [-1, Number.NaN, "2", undefined, 1e9]) expect(parsePartyCommand({ type: "showListScroll", token: "t1", line })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "showListScroll", line: 1 })).toHaveProperty("error");
  });

  it("ignores an answer that arrives after the song changed, and never shows it on the next", () => {
    const state = loaded();
    expect(withThemeHistory(state, "t2", shows)).toBe(state);
    expect(toHostState(applyPartyCommand(withThemeHistory(state, "t1", shows), { type: "next" })).themeHistory).toBeNull();
  });
});

describe("typingSeriesIds", () => {
  const queue = [7, 8, 8, undefined, 9, 10].map((aniListId, n) => ({ ...items(1)[0]!, token: `s${n}`, aniListId }));

  it("covers the song on screen and the next few while AMQ mode is on", () => {
    expect(typingSeriesIds({ typingEnabled: true, queue, index: 0 })).toEqual([7, 8]);
    expect(typingSeriesIds({ typingEnabled: true, queue, index: 2 })).toEqual([8, 9, 10]);
  });

  it("asks for nothing with AMQ mode off or no song on", () => {
    expect(typingSeriesIds({ typingEnabled: false, queue, index: 0 })).toEqual([]);
    expect(typingSeriesIds({ typingEnabled: true, queue, index: -1 })).toEqual([]);
  });
});
