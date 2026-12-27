import type { PartyAnswer } from "./partyGame.ts";

/** AMQ mode: what players type on their own devices. */
export const TYPED_FIELDS = ["anime", "song", "artist"] as const;
export type TypedField = (typeof TYPED_FIELDS)[number];
export type TypedAnswer = Record<TypedField, string>;

const TYPED_MAX = 200;

export function isTypedField(value: unknown): value is TypedField {
  return TYPED_FIELDS.includes(value as TypedField);
}

export function parseTypedAnswer(raw: unknown): TypedAnswer | null {
  if (typeof raw !== "object" || raw === null) return null;
  const values = raw as Record<string, unknown>;
  if (!TYPED_FIELDS.every((field) => typeof values[field] === "string" && (values[field] as string).length <= TYPED_MAX)) return null;
  return { anime: (values.anime as string).trim(), song: (values.song as string).trim(), artist: (values.artist as string).trim() };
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

export function typedIsRight(field: TypedField, answer: PartyAnswer, typed: string): boolean {
  const key = answerKey(typed);
  if (!key) return false;
  if (field === "artist") return artistIsRight(answer.artistName, typed);
  const right = field === "song" ? [answer.songTitle] : [answer.animeTitleEnglish, answer.animeTitleRomaji, answer.animeTitleNative];
  return right.some((name) => name !== "" && answerKey(name) === key);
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
