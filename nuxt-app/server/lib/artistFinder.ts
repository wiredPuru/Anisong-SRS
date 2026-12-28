import { tmpdir } from "node:os";
import { artistFromThemes, artistPrompt, parseArtistReply, type ArtistFillSong, type ArtistFind } from "../utils/artistFill.ts";
import { isInsertSlot } from "../utils/themeSlot.ts";
import { fetchAnimeFromAniList } from "./anilist.ts";
import { fetchThemesByMalId } from "./anisongdb.ts";
import { askClaudeCode, LocalToolError } from "./localTools.ts";

const TIMEOUT_MS = 45_000;

/** AnisongDB's artist for a song, or else what the host's signed-in Claude Code makes of its list. */
export async function findArtist(song: ArtistFillSong & { aniListId: number }): Promise<ArtistFind | null> {
  const malId = (await fetchAnimeFromAniList(song.aniListId))?.malId;
  const themes = malId ? await fetchThemesByMalId(malId, song.aniListId, { includeInserts: isInsertSlot(song.themeSlot) }) : [];
  const listed = artistFromThemes(song, themes);
  if (listed) return { artist: listed, from: "anisongdb" };

  const reply = await askClaudeCode([{ type: "text", text: artistPrompt(song, themes) }], {
    model: "sonnet",
    effort: "low",
    system: "You identify anime song artists and answer with JSON only.",
    cwd: tmpdir(),
    timeoutMs: TIMEOUT_MS,
  });
  const found = parseArtistReply(reply.text, themes);
  if (found === "unreadable") throw new LocalToolError("Claude's answer could not be read");
  return found;
}
