import { readFileSync, writeFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, song } from "../db/schema.ts";
import { searchSongs, searchSongsByAnime, type AnisongSongResult } from "../lib/anisongdb.ts";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import { LocalToolError } from "../lib/localTools.ts";
import { readVideoAnswers } from "../lib/videoAnswerReader.ts";
import { getIncludeInsertSongs } from "./mediaLibrary.ts";
import { answerSlot, isExact, hasTimes, pickMatch, longestWord, type MatchCandidate, type TimedVideoAnswer, type VideoAnswer } from "./partyVideoAnswers.ts";
import { getPartyVideo, partyVideoAnswersPath, partyVideoPath, type PartyVideo } from "./partyVideos.ts";
import { createSetListFromVideo, rememberSetSongs } from "./partySetLists.ts";

/** A saved video being read for its answers, or how that ended. */
export interface PartyVideoRead {
  id: string;
  /** Whether a set list is made of the answers, or they are only kept as the host's answer key. */
  setList: boolean;
  step: "waiting" | "reading" | "matching";
  percent: number;
  error: string | null;
  result: { setListId: number; name: string; found: number; missing: number } | null;
}

/** Longer videos would use a large share of the host's Claude allowance. */
export const READ_MAX_SECONDS = 2 * 60 * 60;

const reads = new Map<string, { state: PartyVideoRead; stop: AbortController }>();
export const listPartyVideoReads = (): PartyVideoRead[] => [...reads.values()].map(({ state }) => state);

/** Stops a reading, or forgets one that ended. */
export function dropPartyVideoRead(id: string): boolean {
  reads.get(id)?.stop.abort();
  const dropped = reads.delete(id);
  readNext();
  return dropped;
}

const isOpen = (state: PartyVideoRead) => !state.error && !state.result;

function add(id: string, setList: boolean, error: string | null = null): void {
  reads.set(id, { state: { id, setList, step: "waiting", percent: 0, error, result: null }, stop: new AbortController() });
}

/** One video at a time, in the order they were asked for. */
function readNext(): void {
  const open = [...reads.values()].filter(({ state }) => isOpen(state));
  if (open.some(({ state }) => state.step !== "waiting")) return;
  const next = open[0];
  const video = next && getPartyVideo(next.state.id);
  if (!next) return;
  if (!video) {
    reads.delete(next.state.id);
    return readNext();
  }
  next.state.step = "reading";
  void run(video, next.state, next.stop.signal).finally(readNext);
}

/** Reads a saved video in the background, for the host's answer key or also to make a set list. */
export function startPartyVideoRead(id: string, setList: boolean): { started: true } | { error: string; status: number } {
  const video = getPartyVideo(id);
  if (!video) return { error: "Video not found", status: 404 };
  const running = reads.get(id)?.state;
  if (running && isOpen(running)) {
    running.setList ||= setList;
    return { started: true };
  }
  if (video.duration > READ_MAX_SECONDS) return { error: "Only videos up to 2 hours long can be read.", status: 400 };
  add(id, setList);
  readNext();
  return { started: true };
}

/** The same for a video that has just downloaded, when nobody is waiting for a reply: the panel shows why it could not. */
export function readSavedVideo(id: string, setList: boolean): void {
  const read = startPartyVideoRead(id, setList);
  if ("error" in read) add(id, setList, read.error);
}

/** When each answer is shown, or null while the video has not been read for that. */
export function videoAnswerKey(id: string): TimedVideoAnswer[] | null {
  const answers = savedAnswers(id);
  return answers && hasTimes(answers) ? answers : null;
}

async function run(video: PartyVideo, state: PartyVideoRead, signal: AbortSignal): Promise<void> {
  try {
    const answers = await answersOf(video, state, signal);
    signal.throwIfAborted();
    if (!state.setList) {
      reads.delete(video.id);
      return;
    }
    state.step = "matching";
    state.percent = 0;
    const picks = await matchAnswers(answers, (done) => (state.percent = Math.round(done * 100)), signal);
    signal.throwIfAborted();
    const { id: setListId, ...made } = createSetListFromVideo(video.title, picks);
    state.result = { setListId, ...made };
  } catch (error) {
    if (signal.aborted) return;
    const shown = error instanceof LocalToolError || error instanceof ProviderUnavailableError;
    state.error = shown ? error.message : state.setList ? "The set list could not be made." : "The answers could not be read.";
    if (!shown) console.warn("Party video answers:", error);
  }
}

function savedAnswers(id: string): VideoAnswer[] | null {
  try {
    return JSON.parse(readFileSync(partyVideoAnswersPath(id), "utf8")) as VideoAnswer[];
  } catch {
    // Not read yet, or unreadable: the video can be read again.
    return null;
  }
}

/** Reading costs Claude allowance, so what a video said is kept beside it. */
async function answersOf(video: PartyVideo, state: PartyVideoRead, signal: AbortSignal): Promise<VideoAnswer[]> {
  const saved = savedAnswers(video.id);
  if (saved && (state.setList || hasTimes(saved))) return saved;
  const answers = await readVideoAnswers(partyVideoPath(video.id), video.duration, (done) => (state.percent = Math.round(done * 100)), signal);
  if (!answers.length) throw new LocalToolError("No answers were found in this video. It has to show the anime or the song as text.");
  // Deleted while it was being read: leave nothing behind.
  if (getPartyVideo(video.id)) writeFileSync(partyVideoAnswersPath(video.id), JSON.stringify(answers));
  return answers;
}

interface LibraryCandidate extends MatchCandidate {
  cardId: number;
}
type CatalogCandidate = MatchCandidate & { song: AnisongSongResult };

function libraryCandidates(): LibraryCandidate[] {
  return db
    .select({
      cardId: card.id, aniListId: anime.aniListId, english: anime.titleEnglish, romaji: anime.titleRomaji, native: anime.titleNative,
      themeSlot: song.themeSlot, title: song.title, titleNative: song.titleNative, artistName: artist.name,
    })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .all()
    .map(({ english, romaji, native, title, titleNative, ...rest }) => ({ ...rest, animeTitles: [english, romaji, native], songTitles: titleNative ? [title, titleNative] : [title] }));
}

const RETRY_MS = 2000;
async function patiently<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    return work();
  }
}

async function catalogCandidates({ type, song: title, anime: show }: Pick<VideoAnswer, "type" | "song" | "anime">): Promise<CatalogCandidate[]> {
  const options = { includeInserts: type === "IN" || getIncludeInsertSongs() };
  const found = await Promise.all([
    title ? patiently(() => searchSongs(title, options)) : [],
    show ? patiently(() => searchSongsByAnime(show, options)) : [],
  ]);
  return found.flat().map((song) => ({
    song, aniListId: song.animeAniListId, animeTitles: [song.animeTitleRomaji], themeSlot: song.themeSlot, songTitles: [song.songTitle], artistName: song.artistName ?? "",
  }));
}

type Picks = Parameters<typeof createSetListFromVideo>[1];
const SEARCHES_AT_ONCE = 3;

async function matchAnswers(answers: VideoAnswer[], onProgress: (done: number) => void, signal: AbortSignal): Promise<Picks> {
  const library = libraryCandidates();
  const owned = new Map(library.map((entry) => [`${entry.aniListId} ${entry.themeSlot}`, entry.cardId]));
  const picks: Picks = [];
  const picked: AnisongSongResult[] = [];
  let next = 0;
  let done = 0;
  const work = async () => {
    while (next < answers.length) {
      signal.throwIfAborted();
      const at = next++;
      // Comparing against a large library takes a moment; a game may be running.
      await new Promise((resolve) => setImmediate(resolve));
      picks[at] = await matchOne(answers[at]!, library, owned, picked).catch((error) => {
        next = answers.length;
        throw error;
      });
      onProgress(++done / answers.length);
    }
  };
  await Promise.all(Array.from({ length: SEARCHES_AT_ONCE }, work));
  rememberSetSongs(picked);
  return picks;
}

async function matchOne(answer: VideoAnswer, library: LibraryCandidate[], owned: Map<string, number>, picked: AnisongSongResult[]): Promise<Picks[number]> {
  const own = pickMatch(answer, library);
  let other = own && isExact(answer, own.match) ? null : pickMatch(answer, await catalogCandidates(answer));
  // The search is stricter about spacing and symbols than the match is, so one word of the title can find more.
  const word = own || other ? null : longestWord(answer.anime);
  if (word) other = pickMatch(answer, await catalogCandidates({ type: answer.type, song: null, anime: word }));
  if (own && (!other || own.score >= other.score)) return { cardId: own.match.cardId };
  if (!other) return { animeTitle: answer.anime, themeSlot: answerSlot(answer), songTitle: answer.song, artistName: answer.artist };
  const cardId = owned.get(`${other.match.aniListId} ${other.match.themeSlot}`);
  if (cardId !== undefined) return { cardId };
  picked.push(other.match.song);
  return { annSongId: other.match.song.annSongId };
}
