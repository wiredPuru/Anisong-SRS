// Offsets use the same UTF-16 units as textarea.selectionStart and selectionEnd.
export interface RuleColor {
  start: number;
  end: number;
  color: string;
}

export const RULES_MAX = 2000;

export function validColors(value: unknown, length: number): value is RuleColor[] {
  if (!Array.isArray(value) || value.length > length) return false;
  let last = 0;
  for (const range of value) {
    if (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end) ||
      range.start < last || range.end <= range.start || range.end > length ||
      typeof range.color !== "string" || !/^#[0-9a-f]{6}$/i.test(range.color)) return false;
    last = range.end;
  }
  return true;
}

export function sliceColors(colors: RuleColor[], start: number, end: number): RuleColor[] {
  return colors.filter((c) => c.end > start && c.start < end).map((c) => ({
    start: Math.max(c.start, start) - start, end: Math.min(c.end, end) - start, color: c.color,
  }));
}

export function ruleRuns(text: string, colors: RuleColor[]) {
  const runs: { text: string; color?: string }[] = [];
  let from = 0;
  for (const { start, end, color } of colors) {
    if (start > from) runs.push({ text: text.slice(from, start) });
    runs.push({ text: text.slice(start, end), color });
    from = end;
  }
  if (from < text.length) runs.push({ text: text.slice(from) });
  return runs;
}

// Rebuild only the colored runs, joining adjacent selections of the same color.
function compress(units: string[]): RuleColor[] {
  const ranges: RuleColor[] = [];
  for (let start = 0; start < units.length;) {
    const color = units[start]!;
    let end = start + 1;
    while (units[end] === color) end++;
    if (color) ranges.push({ start, end, color });
    start = end;
  }
  return ranges;
}

function expand(length: number, colors: RuleColor[]) {
  const units = Array<string>(length).fill("");
  for (const { start, end, color } of colors) units.fill(color, start, end);
  return units;
}

export function paintRules(text: string, colors: RuleColor[], start: number, end: number, color: string) {
  return compress(expand(text.length, colors).fill(color, start, end));
}

export function editRuleColors(before: string, after: string, caret: number, colors: RuleColor[]) {
  if (!colors.length || before === after) return colors;
  // Match the suffix up to the caret first so repeated digits stay on the correct side.
  let suffix = 0;
  while (suffix < after.length - caret && suffix < before.length && before.at(-1 - suffix) === after.at(-1 - suffix)) suffix++;
  let start = 0;
  const end = before.length - suffix;
  while (start < end && start < caret && before[start] === after[start]) start++;
  const units = expand(before.length, colors);
  const inherit = start < end || units[start - 1] === units[start] ? units[start] : "";
  return compress([...units.slice(0, start), ...Array(after.length - suffix - start).fill(inherit ?? ""), ...units.slice(end)]);
}
