/** A row of the openings and endings list, measured from the top of what scrolls. */
export interface ListRow {
  top: number;
  height: number;
  /** Rows inside a folded group, which take up no room. */
  hidden: boolean;
}
export interface ListBox {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

/**
 * The host's list and the display's differ in size, so what is shared is the
 * row being read. The reading point slides from the top edge to the bottom edge
 * as the box scrolls, so both ends of the list can be reached on either screen.
 */
export function readingRow(rows: readonly ListRow[], box: ListBox): number {
  const room = box.scrollHeight - box.clientHeight;
  if (room <= 0) return 0;
  const point = (Math.min(Math.max(box.scrollTop, 0), room) / room) * box.scrollHeight;
  let line = 0;
  rows.forEach((row, index) => {
    if (row.hidden || row.height <= 0 || row.top > point) return;
    line = index + Math.min((point - row.top) / row.height, 1);
  });
  return Math.round(line * 100) / 100;
}

/** Where to scroll a box so that row is at its reading point. */
export function scrollToRow(rows: readonly ListRow[], line: number, box: Omit<ListBox, "scrollTop">): number {
  const room = box.scrollHeight - box.clientHeight;
  if (room <= 0 || line <= 0 || !rows.length) return 0;
  const index = Math.min(Math.floor(line), rows.length - 1);
  const row = rows[index]!;
  const point = row.top + Math.min(line - index, 1) * row.height;
  return Math.min(room, (point / box.scrollHeight) * room);
}

/** Every line of a rendered PartyThemeHistory, in order. The box must be positioned. */
export function measureRows(box: HTMLElement): ListRow[] {
  return [...box.querySelectorAll<HTMLElement>("summary, .history-show, .history-row")].map((row) => ({
    top: row.offsetTop,
    height: row.offsetHeight,
    hidden: row.tagName !== "SUMMARY" && row.closest("details:not([open])") !== null,
  }));
}
