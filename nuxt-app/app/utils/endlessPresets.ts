import { ENDLESS_TIERS, tickedTiers, TIER_LABELS, tierShare, type PartyDifficulties } from "./endlessDifficulties";
import { countActiveFilters, type StudyFilters } from "./studyFilters";

export type SongPopularity = "any" | "liked" | "favorites";
export const SONG_POPULARITIES: readonly { id: SongPopularity; label: string; hint: string }[] = [
  { id: "any", label: "Any", hint: "Any song, however well liked." },
  { id: "liked", label: "Liked", hint: "Songs in at least 20 AnimeThemes playlists." },
  { id: "favorites", label: "Favorites", hint: "Songs in at least 100 AnimeThemes playlists, mostly from famous shows." },
];

// Hand-kept copies of the server's shapes (server/utils/partyEndlessPresets.ts).
export interface EndlessPresetSettings {
  difficulties: PartyDifficulties;
  downloadedOnly: boolean;
  outsideLibrary: boolean;
  popularity: SongPopularity;
  deckId: number | null;
  filters: StudyFilters | null;
}

export interface EndlessPreset {
  id: number;
  name: string;
  settings: EndlessPresetSettings;
  deck: { id: number; label: string; cardCount: number } | null;
}

export const PRESET_NAME_MAX = 40;

/** Settings as they are saved: what does nothing outside the library is unset. */
export function toPresetSettings(current: Omit<EndlessPresetSettings, "filters"> & { filters: StudyFilters }): EndlessPresetSettings {
  return {
    difficulties: current.difficulties,
    downloadedOnly: !current.outsideLibrary && current.downloadedOnly,
    outsideLibrary: current.outsideLibrary,
    popularity: current.popularity,
    deckId: current.outsideLibrary ? null : current.deckId,
    filters: countActiveFilters(current.filters) ? current.filters : null,
  };
}

function settingsKey(settings: EndlessPresetSettings): string {
  const { difficulties, downloadedOnly, outsideLibrary, popularity, deckId, filters } = settings;
  const filterKey = filters
    && Object.entries(filters)
      .sort(([a], [b]) => a.localeCompare(b))
      // Theme amounts are read by name, since a stored copy may order them differently.
      .map(([key, value]) => [key, key === "themeMix" && filters.themeMix ? [filters.themeMix.OP, filters.themeMix.ED, filters.themeMix.IN] : key === "listSource" ? null : Array.isArray(value) ? [...value].sort() : value]);
  return JSON.stringify([difficulties && ENDLESS_TIERS.map((tier) => difficulties[tier] ?? 0), downloadedOnly, outsideLibrary, popularity, deckId, filterKey]);
}

export function samePresetSettings(a: EndlessPresetSettings, b: EndlessPresetSettings): boolean {
  return settingsKey(a) === settingsKey(b);
}

/** One line on what a setup plays, such as "Outside library · Easy 60%, Hard 40% · 3 filters". */
export function describePreset(settings: EndlessPresetSettings, deckLabel: string | null): string {
  const { difficulties, filters } = settings;
  const ticked = tickedTiers(difficulties);
  const parts = [
    settings.outsideLibrary ? "Outside library" : settings.deckId === null ? "All cards" : deckLabel ? `Deck: ${deckLabel}` : "Deleted deck",
    ticked.length ? ticked.map((tier) => (ticked.length > 1 ? `${TIER_LABELS[tier]} ${tierShare(difficulties, tier)}%` : TIER_LABELS[tier])).join(", ") : "Random",
  ];
  if (settings.popularity !== "any") parts.push(settings.popularity === "liked" ? "Liked songs" : "Favorite songs");
  const count = filters ? countActiveFilters(filters) : 0;
  parts.push(count ? `${count} filter${count === 1 ? "" : "s"}` : "No filters");
  if (settings.downloadedOnly) parts.push("Downloaded only");
  return parts.join(" · ");
}
