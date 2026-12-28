import { Database } from "bun:sqlite";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A throwaway copy of the library's database, so nothing done in the lab reaches the real one. */
export function copyLabData(sourceDir: string): string {
  const dir = mkdtempSync(join(tmpdir(), "gaq-party-lab-"));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));

  const source = new Database(join(sourceDir, "gaq-srs.db"), { readonly: true });
  source.query("VACUUM INTO ?").run(join(dir, "gaq-srs.db"));
  source.close();

  const downloads = join(dir, "downloads");
  mkdirSync(downloads);
  const copy = new Database(join(dir, "gaq-srs.db"));
  // Clips are still read from the real folders, but a download lands in the
  // lab's own, and nothing downloads or spends Claude usage unasked.
  copy.query("update media_library_settings set library_paths = json_insert(library_paths, '$[#]', ?1), default_download_folder = ?1, auto_download = 0, party_auto_download = 0").run(downloads);
  copy.query("update party_settings set censor_auto = 0").run();
  copy.close();
  return dir;
}

export function randomCardIds(dir: string, count: number): number[] {
  const db = new Database(join(dir, "gaq-srs.db"), { readonly: true });
  const rows = db.query("select id from card order by random() limit ?").all(count) as { id: number }[];
  db.close();
  return rows.map((row) => row.id);
}
