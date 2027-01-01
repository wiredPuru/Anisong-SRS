import type { PartyAnswer, PartyAnswerFacts } from "~/composables/usePartyDisplay";
import { seasonYearLabel } from "./partyRevealFacts";
import { ANIME_FORMAT_LABELS } from "./studyFilters";

export interface SongInfoRow {
  label: string;
  value: string;
}

/** The host's fact rows for a song, in display order, leaving out anything the show lacks. */
export function songInfoRows(facts: PartyAnswerFacts | undefined): SongInfoRow[] {
  if (!facts) return [];
  const rows: { label: string; value: string | null }[] = [
    { label: "Aired", value: seasonYearLabel(facts) },
    { label: "Format", value: facts.format ? ANIME_FORMAT_LABELS[facts.format] ?? facts.format : null },
    { label: "AniList score", value: facts.averageScore !== null ? `${facts.averageScore}%` : null },
    { label: facts.studios.length > 1 ? "Studios" : "Studio", value: facts.studios.length ? facts.studios.join(", ") : null },
    { label: "Tags", value: facts.tags.length ? facts.tags.join(", ") : null },
  ];
  return rows.filter((row): row is SongInfoRow => row.value !== null);
}


export const TITLE_LANGUAGES = ["English", "Romaji", "Japanese"] as const;
export type TitleLanguage = typeof TITLE_LANGUAGES[number];

export function titleLanguages(saved: string | null): TitleLanguage[] {
  const selected = TITLE_LANGUAGES.filter((language) => saved?.split(",").includes(language));
  return selected.length ? selected : ["English", "Romaji"];
}

export function hostAnimeTitles(answer: Pick<PartyAnswer, "animeTitleEnglish" | "animeTitleRomaji" | "animeTitleNative">, languages: TitleLanguage[]) {
  const names = { English: answer.animeTitleEnglish, Romaji: answer.animeTitleRomaji, Japanese: answer.animeTitleNative };
  const seen = new Set<string>();
  return TITLE_LANGUAGES.flatMap((language) => {
    const text = names[language]?.trim();
    if (!languages.includes(language) || !text || seen.has(text.toLowerCase())) return [];
    seen.add(text.toLowerCase());
    return [{ language, text }];
  });
}
