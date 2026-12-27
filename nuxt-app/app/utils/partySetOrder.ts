/** The list with one item moved to another place; the same list when nothing would change. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || !(from in items) || !(to in items)) return items;
  const moved = [...items];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}
