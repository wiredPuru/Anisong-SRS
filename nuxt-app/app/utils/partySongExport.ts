export interface SongLogEntry {
  number: number;
  anime: string;
  song: string;
  artist: string;
  scored: boolean;
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The played songs as CSV, oldest first (the log itself is newest first). */
export function songLogToCsv(log: readonly SongLogEntry[]): string {
  const rows = [...log]
    .sort((a, b) => a.number - b.number)
    .map((entry) => [String(entry.number), entry.anime, entry.song, entry.artist, entry.scored ? "yes" : "no"].map(csvCell).join(","));
  return ["#,Anime,Song,Artist,I scored", ...rows].join("\r\n");
}

const pad = (n: number) => String(n).padStart(2, "0");
const dayOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function songLogFileName(date: Date): string {
  return `party-songs-${dayOf(date)}.csv`;
}

export function shotFileName(date: Date): string {
  return `party-results-${dayOf(date)}-${pad(date.getHours())}${pad(date.getMinutes())}.png`;
}

export function downloadFile(href: string, name: string): void {
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  downloadFile(url, name);
  // Safari reads the file after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A player's own list of the songs played. */
export function downloadSongLog(log: readonly SongLogEntry[]): void {
  downloadBlob(new Blob([`\uFEFF${songLogToCsv(log)}`], { type: "text/csv;charset=utf-8" }), songLogFileName(new Date()));
}

/** The host's log of everything played since the party server started. */
export function downloadSession(): void {
  downloadFile("/api/party/host/session-export", songLogFileName(new Date()).replace("party-songs", "party-session"));
}
