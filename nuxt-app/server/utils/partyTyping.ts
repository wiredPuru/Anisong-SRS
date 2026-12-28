import type { PartyAnswer } from "./partyGame.ts";
import { extendsName, parentNames } from "./seriesName.ts";
import { isInsertSlot } from "./themeSlot.ts";

/** AMQ mode: what players type on their own devices. */
export const TYPED_FIELDS = ["anime", "slot", "song", "artist"] as const;
export type TypedField = (typeof TYPED_FIELDS)[number];
/** The slot is picked rather than typed, so it has no suggestions. */
export type SuggestField = Exclude<TypedField, "slot">;
export type TypedAnswer = Record<TypedField, string>;

const TYPED_MAX = 200;
const TYPED_SLOT = /^(?:(?:OP|ED)[1-9]\d?|IN)?$/;

export function isSuggestField(value: unknown): value is SuggestField {
  return value !== "slot" && TYPED_FIELDS.includes(value as TypedField);
}

export function parseTypedAnswer(raw: unknown): TypedAnswer | null {
  if (typeof raw !== "object" || raw === null) return null;
  const values: Record<string, unknown> = { slot: "", ...raw };
  if (!TYPED_FIELDS.every((field) => typeof values[field] === "string" && (values[field] as string).length <= TYPED_MAX)) return null;
  if (!TYPED_SLOT.test(values.slot as string)) return null;
  return { anime: (values.anime as string).trim(), slot: values.slot as string, song: (values.song as string).trim(), artist: (values.artist as string).trim() };
}

/** Case, spacing, punctuation and Latin accents never decide an answer. */
export function answerKey(text: string): string {
  const plain = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFKC").toLowerCase().replace(/×/g, "x");
  return plain.replace(/[^\p{L}\p{N}]/gu, "") || plain.trim();
}

const CREDIT_SEPARATOR = /,|、|・|\s&\s|\s(?:feat\.?|ft\.?|featuring)\s/i;

function creditedNames(text: string): string[] {
  return text.split(CREDIT_SEPARATOR).map(answerKey).filter(Boolean);
}

/** Naming one of several credited artists is enough, as long as nobody else is named. */
function artistIsRight(artistName: string, typed: string): boolean {
  if (artistName.toLowerCase() === "unknown artist") return false;
  if (answerKey(typed) === answerKey(artistName)) return true;
  const credited = new Set(creditedNames(artistName));
  const named = creditedNames(typed);
  return named.length > 0 && named.every((name) => credited.has(name));
}

/** Stored slots can carry a suffix ("ED1-EN"), and an insert has no number to get right. */
function slotIsRight(themeSlot: string, picked: string): boolean {
  const stored = themeSlot.trim().toUpperCase();
  if (picked === "IN") return stored === "IN" || isInsertSlot(stored);
  return picked !== "" && /^(?:OP|ED)\d+/.exec(stored)?.[0] === picked;
}

type ShowTitles = Pick<PartyAnswer, "animeTitleEnglish" | "animeTitleRomaji" | "animeTitleNative">;
const titlesOf = (answer: ShowTitles) => [answer.animeTitleEnglish, answer.animeTitleRomaji, answer.animeTitleNative];

/** The titles of the related shows this one is named after, as "Haikyuu!! To the Top" is after "Haikyuu!!". */
export function parentShowNames(answer: ShowTitles, family: readonly string[][]): string[] {
  return family.filter((names) => names.some((name) => titlesOf(answer).some((title) => extendsName(title, name)))).flat();
}

/** The show itself or its series is enough; another season by name is not. */
function animeIsRight(answer: ShowTitles, key: string, parents: readonly string[]): boolean {
  const names = titlesOf(answer).filter(Boolean).flatMap((title) => [title, ...parentNames(title)]);
  return [...names, ...parents].some((name) => answerKey(name) === key);
}

/** What a song's series adds to its answer, once looked up. */
export interface TypedContext {
  parents?: readonly string[];
  /** The opening or ending's number counting earlier seasons. */
  overall?: number | null;
}

export function typedIsRight(field: TypedField, answer: PartyAnswer, typed: string, { parents = [], overall = null }: TypedContext = {}): boolean {
  if (field === "slot") return slotIsRight(answer.themeSlot, typed) || (overall !== null && slotIsRight(answer.themeSlot.replace(/\d+/, String(overall)), typed));
  const key = answerKey(typed);
  if (!key) return false;
  if (field === "artist") return artistIsRight(answer.artistName, typed);
  if (field === "anime") return animeIsRight(answer, key, parents);
  return answer.songTitle !== "" && answerKey(answer.songTitle) === key;
}

/** A suggestion: any of `names` finds it, and the first one that matched is shown. */
export interface SuggestionSource {
  names: string[];
}

export const SUGGESTION_LIMIT = 8;
const SUGGESTION_MIN = 2;

/** Names containing what was typed: ones starting with it first, then the shortest. */
export function suggestNames(sources: readonly SuggestionSource[], query: string, limit = SUGGESTION_LIMIT): string[] {
  const wanted = answerKey(query);
  if (wanted.length < SUGGESTION_MIN) return [];
  const found = new Map<string, { name: string; starts: boolean; length: number }>();
  for (const { names } of sources) {
    for (const name of names) {
      const key = answerKey(name);
      if (!key.includes(wanted)) continue;
      if (!found.has(key)) found.set(key, { name, starts: key.startsWith(wanted), length: key.length });
      break;
    }
  }
  return [...found.values()]
    .sort((a, b) => Number(b.starts) - Number(a.starts) || a.length - b.length || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ name }) => name);
}
