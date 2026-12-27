import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolveDbPath } from "../db/dataDir.ts";
import { LocalToolError } from "../lib/localTools.ts";
import { downloadVideo, isYoutubeId, lookUpVideo } from "../lib/youtube.ts";

/** A YouTube video saved on this computer, ready to play in a game. */
export interface PartyVideo {
  id: string;
  title: string;
  channel: string;
  duration: number;
  addedAt: number;
  sizeBytes: number;
}

export interface PartyVideoJob {
  id: string;
  /** Null until YouTube has named it. */
  title: string | null;
  percent: number;
  error: string | null;
  /** Whether a set list is to be made from it once it is saved. */
  setList: boolean;
}

/** The saved videos' folder beside the database. */
export function partyVideoFolder(): string {
  return join(dirname(resolveDbPath(process.env, process.cwd())), "party-videos");
}

export const partyVideoPath = (id: string) => join(partyVideoFolder(), `${id}.mp4`);
/** What was read from the video's answer screens, kept for making a set list again. */
export const partyVideoAnswersPath = (id: string) => join(partyVideoFolder(), `${id}.answers`);
const detailsPath = (id: string) => join(partyVideoFolder(), `${id}.json`);

/**
 * A queue id for a video. Queue ids below zero have no library card; AMQ songs
 * take the small ones, so these start far beyond them.
 */
export function partyVideoCardId(id: string): number {
  return -(1e10 + createHash("sha1").update(id).digest().readUInt32BE(0));
}

export function getPartyVideo(id: string): PartyVideo | null {
  if (!isYoutubeId(id)) return null;
  try {
    const { title, channel, duration, addedAt } = JSON.parse(readFileSync(detailsPath(id), "utf8")) as PartyVideo;
    if (typeof title !== "string" || typeof duration !== "number") return null;
    return { id, title, channel, duration, addedAt, sizeBytes: statSync(partyVideoPath(id)).size };
  } catch {
    return null;
  }
}

/** Newest first; a video whose file or details are gone is left out. */
export function listPartyVideos(): PartyVideo[] {
  let names: string[];
  try {
    names = readdirSync(partyVideoFolder());
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .flatMap((name) => getPartyVideo(name.slice(0, -".json".length)) ?? [])
    .sort((a, b) => b.addedAt - a.addedAt);
}

export function removePartyVideo(id: string): boolean {
  if (!getPartyVideo(id)) return false;
  rmSync(detailsPath(id), { force: true });
  rmSync(partyVideoPath(id), { force: true });
  rmSync(partyVideoAnswersPath(id), { force: true });
  return true;
}

const jobs = new Map<string, PartyVideoJob>();
export const listPartyVideoJobs = (): PartyVideoJob[] => [...jobs.values()];

/** Forgets a download that failed; one still running is left alone. */
export function dismissPartyVideoJob(id: string): boolean {
  return Boolean(jobs.get(id)?.error) && jobs.delete(id);
}

/** Starts saving a video in the background. One already on its way only takes note of a wanted set list. */
export function savePartyVideo(id: string, setList: boolean, onSaved: (job: PartyVideoJob) => void): void {
  const running = jobs.get(id);
  if (running && !running.error) {
    running.setList ||= setList;
    return;
  }
  const job: PartyVideoJob = { id, title: null, percent: 0, error: null, setList };
  jobs.set(id, job);
  void runJob(job, onSaved);
}

const PARTIAL = ".partial-";

/** Drops what a server stopped mid-download left behind, sparing the other downloads running now. */
function clearLeftovers(ownId: string): void {
  if (!existsSync(partyVideoFolder())) return;
  for (const name of readdirSync(partyVideoFolder())) {
    if (!name.startsWith(PARTIAL)) continue;
    const id = name.slice(PARTIAL.length);
    const job = jobs.get(id);
    if (id === ownId || !job || job.error) rmSync(join(partyVideoFolder(), name), { recursive: true, force: true });
  }
}

async function runJob(job: PartyVideoJob, onSaved: (job: PartyVideoJob) => void): Promise<void> {
  // Downloaded aside, so a half-finished file is never listed or played.
  const partial = join(partyVideoFolder(), `${PARTIAL}${job.id}`);
  try {
    clearLeftovers(job.id);
    mkdirSync(partial, { recursive: true });
    const info = await lookUpVideo(job.id);
    job.title = info.title;
    const file = join(partial, "video.mp4");
    await downloadVideo(job.id, file, (percent) => (job.percent = percent));
    if (!existsSync(file)) throw new LocalToolError("The download finished without a video.");
    renameSync(file, partyVideoPath(job.id));
    writeFileSync(detailsPath(job.id), JSON.stringify({ ...info, addedAt: Date.now() }));
    jobs.delete(job.id);
    onSaved(job);
  } catch (error) {
    job.error = error instanceof LocalToolError ? error.message : "The video could not be saved.";
    if (!(error instanceof LocalToolError)) console.warn("Party video:", error);
  } finally {
    rmSync(partial, { recursive: true, force: true });
  }
}
