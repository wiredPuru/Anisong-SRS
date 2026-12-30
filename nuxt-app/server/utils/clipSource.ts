export const CLIP_SOURCES = ["anisongdb", "both", "animethemes"] as const;

export type ClipSource = (typeof CLIP_SOURCES)[number];

// Which setting values let each provider's hosts serve clip files. AnisongDB's
// clips live on AMQ's distribution hosts, not on anisongdb.com itself.
const PROVIDER_HOSTS: { provider: "anisongdb" | "animethemes"; domain: string; allowedBy: readonly ClipSource[] }[] = [
  { provider: "anisongdb", domain: "animemusicquiz.com", allowedBy: ["anisongdb", "both"] },
  { provider: "animethemes", domain: "animethemes.moe", allowedBy: ["animethemes", "both"] },
];

export function isClipSource(value: unknown): value is ClipSource {
  return typeof value === "string" && (CLIP_SOURCES as readonly string[]).includes(value);
}

function clipHost(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "https:") return undefined;
  return PROVIDER_HOSTS.find(({ domain }) => parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`));
}

export function clipProvider(url: string): "anisongdb" | "animethemes" | null {
  return clipHost(url)?.provider ?? null;
}

export function isClipUrlAllowed(url: string, clipSource: ClipSource): boolean {
  return clipHost(url)?.allowedBy.includes(clipSource) ?? false;
}

export interface FilteredClipUrls {
  videoUrl: string | null;
  audioUrl: string | null;
  // True only when a URL existed and the setting rejected all of it - not
  // when the provider simply never had a clip here to begin with.
  clipBlocked: boolean;
}

export function filterClipUrls(
  videoUrl: string | null,
  audioUrl: string | null,
  clipSource: ClipSource,
): FilteredClipUrls {
  // Normalize undefined to null too - some upstream shapes (loosely-typed
  // provider responses, test doubles) don't always set these fields
  // explicitly even though the real type contract promises string | null.
  const rawVideo = videoUrl ?? null;
  const rawAudio = audioUrl ?? null;
  const allowedVideo = rawVideo !== null && isClipUrlAllowed(rawVideo, clipSource) ? rawVideo : null;
  const allowedAudio = rawAudio !== null && isClipUrlAllowed(rawAudio, clipSource) ? rawAudio : null;
  const hadSomething = rawVideo !== null || rawAudio !== null;

  return {
    videoUrl: allowedVideo,
    audioUrl: allowedAudio,
    clipBlocked: hadSomething && allowedVideo === null && allowedAudio === null,
  };
}

// Only an animethemes.moe URL is worth moving. An AMQ host is already the fast
// one, and a card with a local file for that kind never streams at all.
export function isAnimethemesUrl(url: string | null): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const { hostname } = parsed;
  return parsed.protocol === "https:" && (hostname === "animethemes.moe" || hostname.endsWith(".animethemes.moe"));
}
