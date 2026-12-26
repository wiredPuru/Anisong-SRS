/** Picks a key by weight among those available; null when none has a weight above 0. */
export function pickWeighted<K extends string>(
  weights: Partial<Record<K, number>>,
  keys: readonly K[],
  available: ReadonlySet<K>,
  random: () => number = Math.random,
): K | null {
  const options = keys.filter((key) => available.has(key) && (weights[key] ?? 0) > 0);
  const total = options.reduce((sum, key) => sum + weights[key]!, 0);
  if (!total) return null;
  let roll = random() * total;
  for (const key of options) {
    roll -= weights[key]!;
    if (roll < 0) return key;
  }
  return options[options.length - 1] ?? null;
}
