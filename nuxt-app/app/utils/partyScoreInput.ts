/** Largest score the server takes, up or down. */
const SCORE_LIMIT = 99_999;

/** The score a host typed, where "8+4" adds up so two players can be combined; null when it is not a number. */
export function parseScoreInput(text: string): number | null {
  const compact = text.replace(/\s+/g, "").replace(/\u2212/g, "-");
  if (!/^[+-]?\d+([+-]\d+)*$/.test(compact)) return null;
  const total = compact.match(/[+-]?\d+/g)!.reduce((sum, part) => sum + Number(part), 0);
  return Math.abs(total) <= SCORE_LIMIT ? total : null;
}
