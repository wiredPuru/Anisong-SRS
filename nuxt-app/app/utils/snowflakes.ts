export interface Snowflake {
  x: number;
  z: number;
  delay: number;
  drift: number;
}

// A seeded spread, so the snow is the same on every screen, on the server and
// in the browser, and nothing reshuffles when a page updates.
export const SNOWFLAKES: readonly Snowflake[] = (() => {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 90 }, () => ({ x: next() * 100, z: next(), delay: next(), drift: next() }));
})();

export function snowflakeStyle({ x, z, delay, drift }: Snowflake): Record<string, string> {
  return { left: `${x}%`, "--z": z.toFixed(2), "--delay": delay.toFixed(2), "--drift": drift.toFixed(2) };
}
