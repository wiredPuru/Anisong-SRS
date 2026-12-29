import { LocalToolError, runTool } from "./localTools.ts";
import { missingTool } from "../utils/installHint.ts";

const YTDLP_MISSING = missingTool("yt-dlp");
const LOOKUP_TIMEOUT_MS = 60_000;
const DOWNLOAD_TIMEOUT_MS = 60 * 60_000;
export const MAX_VIDEO_SECONDS = 6 * 60 * 60;
// H.264 with AAC plays in every browser the display might be; anything else is a fallback.
const FORMAT = "bv*[vcodec^=avc1][height<=1080]+ba[ext=m4a]/b[ext=mp4]/bv*[height<=1080]+ba/b";
const PROGRESS_MARK = "gaq-progress";

const VIDEO_ID = /^[\w-]{11}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

export function isYoutubeId(value: unknown): value is string {
  return typeof value === "string" && VIDEO_ID.test(value);
}

/** The video id in any of the links YouTube hands out, or null when it is not one. */
export function parseYoutubeId(text: string): string | null {
  const trimmed = text.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const [first = "", second = ""] = url.pathname.split("/").filter(Boolean);
  if (url.hostname === "youtu.be") return isYoutubeId(first) ? first : null;
  if (!HOSTS.has(url.hostname)) return null;
  const id = ["shorts", "embed", "live", "v"].includes(first) ? second : url.searchParams.get("v");
  return isYoutubeId(id) ? id : null;
}

export interface YoutubeInfo {
  title: string;
  channel: string;
  duration: number;
}

const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** What yt-dlp says about a video, or why it cannot be used. */
export function parseVideoInfo(json: string): YoutubeInfo | { error: string } {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return { error: "YouTube gave no details for that video." };
  }
  if (raw.is_live === true || raw.live_status === "is_upcoming") return { error: "Live streams can't be saved. Try again once it has ended." };
  const { title, duration } = raw;
  if (typeof title !== "string" || typeof duration !== "number" || !(duration > 0)) return { error: "YouTube gave no details for that video." };
  if (duration > MAX_VIDEO_SECONDS) return { error: "That video is longer than 6 hours." };
  const channel = [raw.channel, raw.uploader].find((name): name is string => typeof name === "string" && name !== "") ?? "YouTube";
  return { title, channel, duration };
}

/** yt-dlp's own last complaint, without its prefixes. */
export function toolErrorMessage(stderr: string): string {
  const line = stderr.split("\n").filter((text) => text.startsWith("ERROR:")).pop();
  return line?.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?([\w-]{11}:\s*)?/, "").slice(0, 200) || "YouTube would not give that video.";
}

export async function lookUpVideo(id: string): Promise<YoutubeInfo> {
  const result = await runTool("yt-dlp", ["--no-playlist", "--skip-download", "--dump-json", "--no-warnings", "--", watchUrl(id)], {
    timeoutMs: LOOKUP_TIMEOUT_MS,
    missing: YTDLP_MISSING,
  });
  if (result.code !== 0) throw new LocalToolError(toolErrorMessage(result.stderr));
  const info = parseVideoInfo(result.stdout.toString());
  if ("error" in info) throw new LocalToolError(info.error);
  return info;
}

/** Picture then sound download one after the other, so the picture fills most of the bar. */
export function createProgressReader(onPercent: (percent: number) => void): (chunk: string) => void {
  const PICTURE_SHARE = 0.9;
  let part = 0;
  let last = 0;
  let shown = 0;
  let rest = "";
  return (chunk) => {
    const lines = (rest + chunk).split(/\r?\n/);
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const match = new RegExp(`^${PROGRESS_MARK}\\s+([\\d.]+)%`).exec(line.trim());
      if (!match) continue;
      const percent = Number(match[1]);
      if (percent < last - 50) part++;
      last = percent;
      const overall = part === 0 ? percent * PICTURE_SHARE : 100 * PICTURE_SHARE + percent * (1 - PICTURE_SHARE);
      shown = Math.max(shown, Math.min(99, Math.floor(overall)));
      onPercent(shown);
    }
  };
}

/** Saves the video to `path`, which must end in .mp4. */
export async function downloadVideo(id: string, path: string, onPercent: (percent: number) => void): Promise<void> {
  const args = [
    "--no-playlist", "--no-warnings", "--no-mtime", "-N", "4", "-f", FORMAT, "--merge-output-format", "mp4", "--remux-video", "mp4",
    "--newline", "--progress", "--progress-template", `download:${PROGRESS_MARK} %(progress._percent_str)s`,
    // A percent sign in the folder name would read as one of yt-dlp's own fields.
    "-o", path.replaceAll("%", "%%"), "--", watchUrl(id),
  ];
  const read = createProgressReader(onPercent);
  const result = await runTool("yt-dlp", args, { timeoutMs: DOWNLOAD_TIMEOUT_MS, missing: YTDLP_MISSING, onOutput: read });
  if (result.code !== 0) throw new LocalToolError(toolErrorMessage(result.stderr));
}
