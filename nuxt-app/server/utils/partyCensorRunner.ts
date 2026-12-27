import type { SavedCensor } from "./partyCensorStore.ts";
import type { CensorUsage, PartyCensorBox } from "./partyCensorScan.ts";
import { PARTY_READY_AHEAD, withSongCensor, type PartyAnswer, type PartyGameState, type PartyQueueItem, type PartySongCensor } from "./partyGame.ts";

export interface CensorRunnerDeps {
  getState(): PartyGameState;
  commit(next: PartyGameState): void;
  clipFile(item: PartyQueueItem): string | null;
  clipKey(path: string): string | null;
  load(key: string): SavedCensor | null;
  save(key: string, label: string, boxes: readonly PartyCensorBox[], usage?: CensorUsage): void;
  scan(path: string, answer: PartyAnswer, model: string): Promise<{ boxes: PartyCensorBox[]; usage: CensorUsage }>;
  canScan(): boolean;
}

const NO_FILE_YET = "";
const labelOf = ({ answer }: PartyQueueItem) => `${answer.animeTitleEnglish} · ${answer.songTitle}`;

/**
 * Keeps the current song and the next few scanned for title cards, one scan at
 * a time. Saved scans are reused, so a clip is only ever sent to Claude once
 * unless the host asks again.
 */
export function createCensorRunner(deps: CensorRunnerDeps) {
  let running = false;

  const entryOf = (token: string) => deps.getState().censor[token] ?? null;
  const setEntry = (token: string, entry: PartySongCensor | null) => deps.commit(withSongCensor(deps.getState(), token, entry));

  /** Every queued copy of the same clip. */
  const tokensWithKey = (key: string) => Object.entries(deps.getState().censor).filter(([, entry]) => entry.key === key).map(([token]) => token);

  function enqueue(item: PartyQueueItem, manual: boolean): void {
    // A quiz video hides its own titles, and its length would cost a lot to scan.
    if (item.video) return;
    const path = deps.clipFile(item);
    const key = path && deps.clipKey(path);
    if (!key) {
      // Asked for before the video arrived: hold the request until sync() finds the file.
      if (manual && !entryOf(item.token)) setEntry(item.token, { status: "queued", key: NO_FILE_YET, boxes: [], scannedAt: null, error: null, manual });
      return;
    }
    const saved = deps.load(key);
    const { boxes, scannedAt } = saved ?? { boxes: [], scannedAt: null };
    if (saved && !manual) setEntry(item.token, { status: "ready", key, boxes, scannedAt, error: null });
    else if (manual || (deps.getState().censorSettings.auto && deps.canScan())) {
      setEntry(item.token, { status: "queued", key, boxes, scannedAt, error: null, ...(manual ? { manual } : {}) });
    }
  }

  /** A held request whose video may be here now; a saved scan answers it without another one. */
  function enqueueArrived(item: PartyQueueItem): void {
    const path = deps.clipFile(item);
    const key = path && deps.clipKey(path);
    if (key) enqueue(item, deps.load(key) === null);
  }

  function nextQueued(): PartyQueueItem | null {
    const { queue, index, censor } = deps.getState();
    const waiting = (item: PartyQueueItem) => censor[item.token]?.status === "queued" && censor[item.token]?.key !== NO_FILE_YET;
    // Songs still to come first; one already played can wait.
    return queue.slice(Math.max(index, 0)).find(waiting) ?? queue.find(waiting) ?? null;
  }

  async function scanOne(item: PartyQueueItem): Promise<void> {
    const entry = entryOf(item.token)!;
    const saved = entry.manual ? null : deps.load(entry.key);
    if (saved) return setEntry(item.token, { status: "ready", key: entry.key, ...saved, error: null });
    const fail = (error: string) => setEntry(item.token, { ...entry, boxes: entryOf(item.token)?.boxes ?? entry.boxes, manual: false, status: "failed", error });
    const path = deps.clipFile(item);
    if (!path) return fail("The video is no longer on this computer");
    if (!deps.canScan()) return fail("Scanning needs online mode");
    setEntry(item.token, { ...entry, status: "scanning" });
    try {
      const { boxes, usage } = await deps.scan(path, item.answer, deps.getState().censorSettings.model);
      deps.save(entry.key, labelOf(item), boxes, usage);
      const scannedAt = Date.now();
      for (const token of new Set([item.token, ...tokensWithKey(entry.key)])) setEntry(token, { status: "ready", key: entry.key, boxes, scannedAt, error: null });
    } catch (error) {
      fail(error instanceof Error ? error.message : "The scan failed");
    }
  }

  async function work(): Promise<void> {
    if (running) return;
    running = true;
    try {
      for (let item = nextQueued(); item; item = nextQueued()) await scanOne(item);
    } finally {
      running = false;
    }
  }

  /** Looks at the current and next songs whose video has arrived since last time. */
  async function sync(): Promise<void> {
    const { queue, index } = deps.getState();
    for (const item of queue.slice(Math.max(index, 0), index + 1 + PARTY_READY_AHEAD)) {
      if (item.clip.kind !== "video") continue;
      const entry = entryOf(item.token);
      if (!entry) enqueue(item, false);
      else if (entry.key === NO_FILE_YET) enqueueArrived(item);
    }
    await work();
  }

  return {
    sync,

    /** The host asked for this song to be scanned, again or for the first time. */
    async request(index: number): Promise<void> {
      const item = deps.getState().queue[index];
      if (!item || item.clip.kind !== "video" || entryOf(item.token)?.status === "scanning") return;
      enqueue(item, true);
      await work();
    },

    removeBox(index: number, box?: number): void {
      const item = deps.getState().queue[index];
      const entry = item && entryOf(item.token);
      if (!entry) return;
      const boxes = box === undefined ? [] : entry.boxes.filter((_, i) => i !== box);
      deps.save(entry.key, labelOf(item), boxes);
      for (const token of tokensWithKey(entry.key)) setEntry(token, { ...entryOf(token)!, boxes });
    },

    forget(key: string): void {
      for (const token of tokensWithKey(key)) if (entryOf(token)?.status !== "scanning") setEntry(token, null);
    },

    /** Turning scans off drops the ones still waiting; turning them on tries failed songs again. */
    settingsChanged(): void {
      const { auto } = deps.getState().censorSettings;
      for (const [token, entry] of Object.entries(deps.getState().censor)) {
        if (auto ? entry.status === "failed" : entry.status === "queued" && !entry.manual) setEntry(token, null);
      }
      void sync();
    },
  };
}
