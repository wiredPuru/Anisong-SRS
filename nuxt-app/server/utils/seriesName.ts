import { titleKey } from "./textMatch.ts";

// What a later season adds to the end of its show's name. V and X are left
// alone, since a name can really end in them.
const SEASON_ENDINGS: readonly RegExp[] = [
  /\s*[([【（][^)\]】）]*[)\]】）]$/u,
  /[\s:,-]+(?:the\s+)?final\s+(?:season|chapters?)$/iu,
  /[\s:,-]+(?:the\s+)?(?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth)\s+(?:season|part|cour)$/iu,
  /[\s:,-]+(?:season|part|cour|series)\s*(?:\d+|[ivx]+)$/iu,
  /\s*第?\s*[\d一二三四五六七八九十]+\s*(?:期|クール|シーズン)$/u,
  /\s+S\d+$/iu,
  /\s+(?:II|III|IV|VI|VII|VIII|IX)$/u,
  /\s+\d+$/u,
];
/** A subtitle needs a space beside its mark, so "Re:ZERO" stays whole. */
const SUBTITLE = /^(.{2,}?)(?::\s|：|\s[-\u2013\u2014~～])/u;
const TRAILING_MARKS = /[\s:：,\-\u2013\u2014~～]+$/u;

function withoutSeason(title: string, endings = SEASON_ENDINGS): string[] {
  const forms: string[] = [];
  let at = title.trim();
  for (let changed = true; changed; ) {
    changed = false;
    for (const ending of endings) {
      const cut = at.replace(ending, "");
      const shorter = cut.replace(TRAILING_MARKS, "");
      if (cut === at || !titleKey(shorter)) continue;
      at = shorter;
      forms.push(at);
      changed = true;
      break;
    }
  }
  return forms;
}

/** The names a show goes by without its season or arc: "Mob Psycho 100 III" gives "Mob Psycho 100" and "Mob Psycho". */
export function parentNames(title: string): string[] {
  const main = SUBTITLE.exec(title)?.[1];
  return [...new Set([...withoutSeason(title), ...(main ? [main, ...withoutSeason(main)] : [])])];
}

/** Keeps a number that is part of the name, as in "Mob Psycho 100". */
const SURE_ENDINGS = [...SEASON_ENDINGS.slice(0, -1), /\s+[2-9]$/u];
const SIDE_STORY = /[\s:,\-]+(?:the\s+)?(?:movie|film|ova|ona|specials?)(?=[\s:]|$).*$/iu;
const ARC = /(?:\barc|-hen|\bchapter)$/iu;

/** A title to show for the whole series: "Mushoku Tensei: Jobless Reincarnation Season 3" without its season, an arc without its arc. */
export function seriesTitle(title: string): string {
  const show = title.trim().replace(SIDE_STORY, "") || title;
  const shorten = (name: string) => withoutSeason(name, SURE_ENDINGS).at(-1) ?? name;
  const main = SUBTITLE.exec(show)?.[1];
  if (main && (ARC.test(show) || shorten(main) !== main)) return shorten(main);
  return shorten(show);
}

/** One key for every season of a series, as far as their names tell. */
export function seriesKey(title: string): string {
  const shortest = [title, ...parentNames(title)].reduce((best, name) => (name.length < best.length ? name : best));
  return titleKey(shortest) ?? title;
}

const words = (text: string) =>
  text.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Whether `title` is `parent` with more words after it, as "Haikyuu!! To the Top" is of "Haikyuu!!". */
export function extendsName(title: string, parent: string): boolean {
  const long = words(title);
  const short = words(parent);
  return short.length > 0 && short.length < long.length && short.every((word, i) => word === long[i]);
}
