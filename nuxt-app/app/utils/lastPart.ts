/** The part being typed in a comma-separated answer: "LiSA, Aim" gives "Aim". */
export function lastPart(text: string): string {
  return text.slice(text.lastIndexOf(",") + 1).trim();
}

/** Puts a picked name in place of the part being typed, keeping the ones before it. */
export function replaceLastPart(text: string, name: string): string {
  const comma = text.lastIndexOf(",");
  return comma === -1 ? name : `${text.slice(0, comma).trimEnd()}, ${name}`;
}
