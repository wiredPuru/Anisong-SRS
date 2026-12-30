import { computed, effectScope, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useListenSession } from "./useListenSession";
import type { CardWithDetails } from "./useStudySession";
import type { ClipSource } from "../utils/clipSource";
import type { DiscoverSong, ListenScope } from "../utils/discover";
import type { PartyDifficulties } from "../utils/endlessDifficulties";
import { libraryListenTrack } from "../utils/listenRequests";
import { EMPTY_STUDY_FILTERS } from "../utils/studyFilters";

const song = (annSongId: number) => ({
  annSongId, tier: null, resultKey: `adb:${annSongId}`, animeAniListId: annSongId, themeSlot: "OP1", songTitle: `Song ${annSongId}`, animeTitleRomaji: "Show",
  videoUrl: "https://naedist.animemusicquiz.com/a.webm", audioUrl: null, clipBlocked: false,
} as DiscoverSong);
const libraryCard = (id: number) => ({ id, songTitle: `Card ${id}`, localVideoPath: "/a.webm", localAudioPath: null, animethemesVideoUrl: null, animethemesAudioUrl: null } as CardWithDetails);

type Batch = { songs: DiscoverSong[] };
let batches: { body: { difficulties: PartyDifficulties; upcoming: DiscoverSong[] }; resolve: (batch: Batch) => void; reject: (error: Error) => void }[];
let played: number[];
const scopes: ReturnType<typeof effectScope>[] = [];
const flush = async () => { for (let i = 0; i < 6; i++) { await Promise.resolve(); await nextTick(); } };
const give = async (at: number, ...ids: number[]) => { batches[at]!.resolve({ songs: ids.map(song) }); await flush(); };

beforeEach(() => {
  batches = [];
  played = [];
  vi.stubGlobal("$fetch", vi.fn((path: string, request: { body: never }) => {
    if (path.endsWith("/next")) return new Promise((resolve, reject) => { batches.push({ body: request.body, resolve, reject }); });
    if (path.endsWith("/played")) played.push((request.body as { song: DiscoverSong }).song.annSongId);
    return Promise.resolve({ cards: [libraryCard(1)], total: 1 });
  }));
  online = ref(true);
  vi.stubGlobal("useNetworkMode", () => ({ canUseRemote: online }));
});
let online = ref(true);
afterEach(() => { scopes.splice(0).forEach((scope) => scope.stop()); vi.unstubAllGlobals(); });

function setup(clips: ClipSource = "anisongdb") {
  const scope = effectScope(); scopes.push(scope);
  const source = ref<ListenScope | null>({ type: "discover" });
  const difficulties = ref<PartyDifficulties>(null);
  const clipSource = ref<ClipSource>(clips);
  const session = scope.run(() => useListenSession(computed(() => source.value), ref({ ...EMPTY_STUDY_FILTERS }), ref(true),
    computed(() => false), computed(() => clipSource.value), difficulties))!;
  return { session, source, difficulties, clipSource, scope };
}
const current = (session: ReturnType<typeof setup>["session"]) => session.currentCard.value?.songTitle;

describe("Discover's queue", () => {
  it("starts on the first song and asks for more before it runs out", async () => {
    const { session } = setup(); await flush();
    expect(current(session)).toBeUndefined();
    await give(0, 1, 2, 3, 4, 5);
    expect(current(session)).toBe("Song 1");
    expect(session.startOnMount.value).toBe(true);
    expect(batches).toHaveLength(1);
    session.next(); await flush();
    expect(batches).toHaveLength(2);
    expect(batches[1]!.body.upcoming.map((entry) => entry.annSongId)).toEqual([1, 2, 3, 4, 5]);
    const key = session.presentationKey.value;
    await give(1, 5, 6);
    expect(session.presentationKey.value).toBe(key);
    expect(session.total.value).toBe(6);
  });

  it("waits at the end instead of finishing, then plays on", async () => {
    const { session } = setup(); await flush();
    await give(0, 1);
    session.next(); await flush();
    expect(current(session)).toBeUndefined();
    expect(session.finished.value).toBe(false);
    await give(1, 2, 3);
    expect(current(session)).toBe("Song 2");
    session.previous(); expect(current(session)).toBe("Song 1");
  });

  it("plays a request before the next new song", async () => {
    const { session } = setup(); await flush();
    await give(0, 1, 2);
    session.request(libraryListenTrack(libraryCard(9)), "next");
    session.next(); expect(current(session)).toBe("Card 9");
    session.discover.markPlaying();
    session.next(); expect(current(session)).toBe("Song 2");
    expect(played).toEqual([]);
  });

  it("saves a song once, when it plays", async () => {
    const { session } = setup(); await flush();
    await give(0, 1, 2);
    session.discover.markPlaying(); session.discover.markPlaying();
    session.next(); session.discover.markPlaying(); session.previous(); session.discover.markPlaying();
    expect(played).toEqual([1, 2]);
  });

  it("replaces only the songs still to come when the mix changes", async () => {
    const { session, difficulties } = setup(); await flush();
    await give(0, 1, 2, 3);
    session.request(libraryListenTrack(libraryCard(9)), "next"); await flush();
    const stale = batches.length - 1;
    difficulties.value = { hard: 50 }; await flush();
    expect(current(session)).toBe("Song 1");
    expect(session.nextCard.value?.songTitle).toBe("Card 9");
    const latest = batches.length - 1;
    expect(latest).toBeGreaterThan(stale);
    expect(batches[latest]!.body.difficulties).toEqual({ hard: 50 });
    await give(stale, 50);
    expect(session.total.value).toBe(1);
    await give(latest, 60);
    session.next(); session.next(); expect(current(session)).toBe("Song 60");
  });

  it("reports a failure, keeps playing, and tries again on the next song", async () => {
    const { session } = setup(); await flush();
    await give(0, 1, 2);
    batches[1]!.reject(new Error("down")); await flush();
    expect(session.discover.error.value).toBeTruthy();
    expect(current(session)).toBe("Song 1");
    session.next(); await flush();
    expect(batches).toHaveLength(3);
    expect(session.discover.error.value).toBeNull();
  });

  it("says when a mix has nothing left, without asking over and over", async () => {
    const { session } = setup(); await flush();
    await give(0);
    expect(session.discover.exhausted.value).toBe(true);
    expect(batches).toHaveLength(1);
    void session.discover.retry(); await flush();
    expect(batches).toHaveLength(2);
  });

  it("asks for nothing offline or when AnisongDB clips are off", async () => {
    const { session, clipSource } = setup("animethemes"); await flush();
    expect(session.discover.blocked.value).toBe("clipSource");
    online.value = false; await flush();
    expect(session.discover.blocked.value).toBe("offline");
    expect(batches).toHaveLength(0);
    online.value = true; clipSource.value = "both"; await flush();
    expect(batches).toHaveLength(1);
  });

  it("ignores a late reply after switching to a deck", async () => {
    const { session, source } = setup(); await flush();
    source.value = { type: "all" }; await flush();
    await give(0, 1, 2);
    expect(current(session)).toBe("Card 1");
    expect(session.total.value).toBe(1);
    session.next(); expect(session.finished.value).toBe(true);
  });
});
