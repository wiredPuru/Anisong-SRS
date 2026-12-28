import { describe, expect, it } from "vitest";
import { type ListRow, readingRow, scrollToRow } from "./partyShowList";

const rowsOf = (count: number, height: number): ListRow[] => Array.from({ length: count }, (_, i) => ({ top: i * height, height, hidden: false }));
const host = { rows: rowsOf(20, 30), box: { clientHeight: 240, scrollHeight: 600 } };
const display = { rows: rowsOf(20, 50), box: { clientHeight: 500, scrollHeight: 1000 } };

describe("reading row", () => {
  it("runs from the first row to the end of the last", () => {
    expect(readingRow(host.rows, { ...host.box, scrollTop: 0 })).toBe(0);
    expect(readingRow(host.rows, { ...host.box, scrollTop: 180 })).toBe(10);
    expect(readingRow(host.rows, { ...host.box, scrollTop: 360 })).toBe(20);
  });

  it("stays at the ends when the browser bounces past them", () => {
    expect(readingRow(host.rows, { ...host.box, scrollTop: -40 })).toBe(0);
    expect(readingRow(host.rows, { ...host.box, scrollTop: 999 })).toBe(20);
  });

  it("is the top when everything fits", () => {
    expect(readingRow(rowsOf(3, 30), { scrollTop: 0, clientHeight: 240, scrollHeight: 240 })).toBe(0);
  });

  it("never lands on a folded row", () => {
    const rows = host.rows.map((row, i) => (i > 15 ? { top: 0, height: 0, hidden: true } : row));
    expect(readingRow(rows, { scrollTop: 240, clientHeight: 240, scrollHeight: 480 })).toBe(16);
  });
});

describe("scrolling to a row", () => {
  it("lines up a list of another size, both ends included", () => {
    for (const [from, to] of [[0, 0], [180, 250], [360, 500]] as const) {
      expect(scrollToRow(display.rows, readingRow(host.rows, { ...host.box, scrollTop: from }), display.box)).toBe(to);
    }
  });

  it("undoes the reading row on the same list", () => {
    expect(scrollToRow(host.rows, readingRow(host.rows, { ...host.box, scrollTop: 90 }), host.box)).toBeCloseTo(90, 0);
  });

  it("stays put with nothing to scroll or a row past the end", () => {
    expect(scrollToRow([], 4, display.box)).toBe(0);
    expect(scrollToRow(display.rows, 4, { clientHeight: 500, scrollHeight: 500 })).toBe(0);
    expect(scrollToRow(display.rows, 400, display.box)).toBe(500);
  });
});
