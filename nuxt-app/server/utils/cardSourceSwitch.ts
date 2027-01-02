import { applyCardSource } from "./cardSource.ts";
import { type CardWithDetails, getCardWithDetails } from "./cards.ts";
import { allowsBothSites, clipProvider } from "./clipSource.ts";
import { getClipSource } from "./mediaLibrary.ts";
import { assertOnline } from "./networkMode.ts";
import { fromAnimeThemes, fromAnisongDb } from "./partyHistoryAdd.ts";

// AMQ keeps every clip on three servers.
const AMQ_SERVERS = ["naedist", "nawdist", "eudist"];

export function nextAmqServer(url: string | null): string | null {
  if (!url || clipProvider(url) !== "anisongdb") return null;
  const parsed = new URL(url);
  const [server = "", ...domain] = parsed.hostname.split(".");
  parsed.hostname = [AMQ_SERVERS[(AMQ_SERVERS.indexOf(server) + 1) % AMQ_SERVERS.length], ...domain].join(".");
  return parsed.href;
}

export type SwitchResult = { card: CardWithDetails; note: string | null } | { problem: string };

/**
 * Points a card at the same song elsewhere, for when where it loads from is
 * slow or down: the other site, or another of AMQ's own servers when that site
 * has nothing, does not answer, or is left out by the Clip source setting.
 */
export async function switchCardSource(cardId: number): Promise<SwitchResult> {
  const card = getCardWithDetails(cardId);
  if (!card) return { problem: "Card not found" };
  assertOnline();
  const apply = (videoUrl: string | null, audioUrl: string | null, note: string | null): SwitchResult => {
    const result = applyCardSource({ cardId, videoUrl, audioUrl });
    return "card" in result ? { card: result.card, note } : { problem: "error" in result ? result.error : "Card not found" };
  };

  const onAnimeThemes = clipProvider(card.animethemesVideoUrl ?? card.animethemesAudioUrl ?? "") === "animethemes";
  let problem = "Your Clip source setting only allows one site.";
  if (allowsBothSites(getClipSource())) {
    const [site, name] = onAnimeThemes ? [fromAnisongDb, "AnisongDB"] as const : [fromAnimeThemes, "AnimeThemes.moe"] as const;
    try {
      const found = await site({ aniListId: card.animeAniListId, slot: card.themeSlot, song: card.songTitle, version: null, exactSlot: false });
      if (found && "catalog" in found) return apply(found.catalog.videoUrl, found.catalog.audioUrl, null);
      problem = `${name} doesn't have this song.`;
    } catch {
      problem = `${name} didn't answer.`;
    }
  }

  const [video, audio] = [nextAmqServer(card.animethemesVideoUrl), nextAmqServer(card.animethemesAudioUrl)];
  if (onAnimeThemes || !(video || audio)) return { problem };
  return apply(video, audio, `${problem} Trying another AnisongDB server.`);
}
