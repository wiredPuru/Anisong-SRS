import { shallowRef } from "vue";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { useDiscoverKeep } from "./useDiscoverKeep";
import type { DiscoverSong } from "../utils/discover";

const song = (annSongId: number) => ({ annSongId, songTitle: `Song ${annSongId}` } as DiscoverSong);
const refused = (statusMessage: string) => Object.assign(new Error(statusMessage), { data: { statusMessage } });
let calls: { path: string; body: Record<string, unknown> }[];
let failing: Record<string, string>;
let stored: Record<string, string>;
const paths = () => calls.map((call) => call.path);

beforeEach(() => {
  calls = [];
  failing = {};
  stored = {};
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored[key] ?? null, setItem: (key: string, value: string) => { stored[key] = value; } });
  vi.stubGlobal("$fetch", vi.fn(async (path: string, request: { body: Record<string, unknown> }) => {
    calls.push({ path, body: request.body });
    if (failing[path]) throw refused(failing[path]!);
    if (path === "/api/lookup/song-import") return { songId: 1, videoUrl: "v", audioUrl: null, existingCard: null, noAnimethemesMatch: false };
    if (path === "/api/cards") return { card: { id: 70 } };
    if (path === "/api/decks") return { deck: { id: 5 } };
    return {};
  }));
});
afterEach(() => vi.unstubAllGlobals());

function setup() {
  const current = shallowRef<DiscoverSong | null>(song(1));
  const next = vi.fn(() => { current.value = song(2); });
  return { current, next, keep: useDiscoverKeep({ current, next }) };
}

describe("adding a discovered song", () => {
  it("makes a card, asks to keep whatever holds the slot, and touches no deck", async () => {
    const { keep } = setup();
    await keep.add(song(1));
    expect(paths()).toEqual(["/api/lookup/song-import", "/api/cards"]);
    expect(calls[0]!.body).toMatchObject({ annSongId: 1, keepExisting: true });
    expect(keep.addLabel(song(1))).toBeNull();
    expect(keep.addLabel(song(2))).toBe("Add to library");
  });

  it("puts it in the picked deck, and only the deck step is left for another one", async () => {
    const { keep } = setup();
    keep.target.value = { mode: "existing", deckId: 3 };
    await keep.add(song(1));
    expect(calls.at(-1)).toEqual({ path: "/api/decks/cards", body: { deckId: 3, cardId: 70 } });
    expect(keep.addLabel(song(1))).toBeNull();
    keep.target.value = { mode: "existing", deckId: 4 };
    expect(keep.addLabel(song(1))).toBe("Add to deck");
    calls = [];
    await keep.add(song(1));
    expect(paths()).toEqual(["/api/decks/cards"]);
  });

  it("makes a new deck once and stays on it, remembered for the next visit", async () => {
    const { keep } = setup();
    keep.target.value = { mode: "new", name: " Found " };
    await keep.add(song(1));
    await keep.add(song(2));
    expect(paths().filter((path) => path === "/api/decks")).toHaveLength(1);
    expect(keep.target.value).toEqual({ mode: "existing", deckId: 5 });
    await Promise.resolve();
    expect(setup().keep.target.value).toEqual({ mode: "existing", deckId: 5 });
  });

  it("waits for a new deck's name", async () => {
    const { keep } = setup();
    keep.target.value = { mode: "new", name: " " };
    await keep.add(song(1));
    expect(calls).toEqual([]);
    expect(keep.states[1]!.message).toEqual({ text: "Name the new deck first.", failed: true });
  });

  it("keeps the card when the deck is gone, and lets the deck be tried again", async () => {
    const { keep } = setup();
    keep.target.value = { mode: "existing", deckId: 3 };
    failing["/api/decks/cards"] = "Deck or card not found";
    await keep.add(song(1));
    expect(keep.states[1]!.message).toEqual({ text: "It's in your library, but not in the deck: Deck or card not found", failed: true });
    expect(keep.addLabel(song(1))).toBe("Add to deck");
  });

  it("says why a song was refused, makes no deck for it, and can be tried again", async () => {
    const { keep } = setup();
    keep.target.value = { mode: "new", name: "Found" };
    failing["/api/lookup/song-import"] = "Can't be added";
    await keep.add(song(1));
    expect(keep.states[1]!).toMatchObject({ busy: false, message: { text: "Can't be added", failed: true } });
    expect(paths()).toEqual(["/api/lookup/song-import"]);
    expect(keep.addLabel(song(1))).toBe("Add to library");
  });

  it("adds once on a double click", async () => {
    const { keep } = setup();
    await Promise.all([keep.add(song(1)), keep.add(song(1))]);
    expect(paths()).toEqual(["/api/lookup/song-import", "/api/cards"]);
  });
});

describe("Not interested", () => {
  it("saves the song, moves on, and offers Undo for one song", async () => {
    const { keep, next, current } = setup();
    await keep.setDismissed(song(1), true);
    expect(calls[0]).toMatchObject({ path: "/api/listen/discover/dismiss", body: { dismissed: true } });
    expect(next).toHaveBeenCalledOnce();
    expect(keep.undoable.value?.annSongId).toBe(1);
    current.value = song(3);
    expect(keep.undoable.value).toBeNull();
  });

  it("takes a song back without moving", async () => {
    const { keep, next } = setup();
    await keep.setDismissed(song(1), true);
    await keep.setDismissed(song(1), false);
    expect(keep.undoable.value).toBeNull();
    expect(keep.states[1]!.dismissed).toBe(false);
    expect(next).toHaveBeenCalledOnce();
  });

  it("stays on the song when saving fails", async () => {
    const { keep, next } = setup();
    failing["/api/listen/discover/dismiss"] = "Nope";
    await keep.setDismissed(song(1), true);
    expect(next).not.toHaveBeenCalled();
    expect(keep.states[1]!).toMatchObject({ dismissed: false, message: { text: "Nope", failed: true } });
  });

  it("does not skip the song playing when another one is dismissed", async () => {
    const { keep, next } = setup();
    await keep.setDismissed(song(8), true);
    expect(next).not.toHaveBeenCalled();
  });
});
