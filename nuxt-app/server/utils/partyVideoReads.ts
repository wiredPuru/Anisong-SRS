import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, song } from "../db/schema.ts";
import { searchSongs, searchSongsByAnime, type AnisongSongResult } from "../lib/anisongdb.ts";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import { LocalToolError } from "../lib/localTools.ts";
import { readVideoAnswers } from "../lib/videoAnswerReader.ts";
import { getIncludeInsertSongs } from "./mediaLibrary.ts";
import { answerSlot, isExact, pickMatch, longestWord, type MatchCandidate, type VideoAnswer } from "./partyVideoAnswers.ts";
import { getPartyVideo, partyVideoAnswersPath, partyVideoPath, type PartyVideo } from "./partyVideos.ts";
import { createSetListFromVideo, rememberSetSongs } from "./partySetLists.ts";

/** A set list being made from a saved video, or how that ended. */
export interface PartyVideoRead {
  id: string;
  step: "reading" | "matching";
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
  return reads.delete(id);
}

const isRunning = (id: string) => {
  const state = reads.get(id)?.state;
  return state !== undefined && !state.error && !state.result;
};

/** Starts making a set list from a saved video in the background. */
export function startPartyVideoRead(id: string): { started: true } | { error: string; status: number } {
  const video = getPartyVideo(id);
  if (!video) return { error: "Video not found", status: 404 };
  if (isRunning(id)) return { started: true };
  if (listPartyVideoReads().some((read) => isRunning(read.id))) return { error: "Another video is being read. Try again when it is done.", status: 409 };
  if (video.duration > READ_MAX_SECONDS) return { error: "Only videos up to 2 hours long can be made into a set list.", status: 400 };
  const state: PartyVideoRead = { id, step: "reading", percent: 0, error: null, result: null };
  const stop = new AbortController();
  reads.set(id, { state, stop });
  void run(video, state, stop.signal);
  return { started: true };
}

/** The same for a video that has just downloaded, when nobody is waiting for a reply: the panel shows why it could not. */
export function readSavedVideo(id: string): void {
  const read = startPartyVideoRead(id);
  if ("error" in read) reads.set(id, { state: { id, step: "reading", percent: 0, error: read.error, result: null }, stop: new AbortController() });
}

async function run(video: PartyVideo, state: PartyVideoRead, signal: AbortSignal): Promise<void> {
  try {
    const answers = await answersOf(video, state, signal);
    state.step = "matching";
    state.percent = 0;
    const picks = await matchAnswers(answers, (done) => (state.percent = Math.round(done * 100)), signal);
    signal.throwIfAborted();
    const { id: setListId, ...made } = createSetListFromVideo(video.title, picks);
    state.result = { setListId, ...made };
  } catch (error) {
    if (signal.aborted) return;
    const shown = error instanceof LocalToolError || error instanceof ProviderUnavailableError;
    state.error = shown ? error.message : "The set list could not be made.";
    if (!shown) console.warn("Party video set list:", error);
  }
}

/** Reading costs Claude allowance, so what a video said is kept beside it. */
async function answersOf(video: PartyVideo, state: PartyVideoRead, signal: AbortSignal): Promise<VideoAnswer[]> {
  const file = partyVideoAnswersPath(video.id);
  if (existsSync(file)) {
    try {
      return JSON.parse(readFileSync(file, "utf8")) as VideoAnswer[];
    } catch {
      // Unreadable: read the video again.
    }
  }
  const answers = await readVideoAnswers(partyVideoPath(video.id), video.duration, (done) => (state.percent = Math.round(done * 100)), signal);
  if (!answers.length) throw new LocalToolError("No answers were found in this video. It has to show the anime or the song as text.");
  // Deleted while it was being read: leave nothing behind.
  if (getPartyVideo(video.id)) writeFileSync(file, JSON.stringify(answers));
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
