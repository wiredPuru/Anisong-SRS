import { sql, type SQLWrapper } from "drizzle-orm";
import { getDayStartHour } from "./mediaLibrary.ts";

const DAY_MS = 86_400_000;

/** Local midnight of the study day a moment falls in, which began at `hour`: 2 AM still belongs to the day before a 4 AM start. */
function calendarDate(at: Date, hour: number, offset = 0): [number, number, number] {
  return [at.getFullYear(), at.getMonth(), at.getDate() - (at.getHours() < hour ? 1 : 0) + offset];
}

/** Counts study days, so two moments share a number only when they fall in the same one. */
export function studyDayNumber(at: Date, hour: number): number {
  return Date.UTC(...calendarDate(at, hour)) / DAY_MS;
}

/** When the study day holding `at` began, or one `offset` days from it. */
export function studyDayStart(at: Date = new Date(), offset = 0, hour = getDayStartHour()): Date {
  const [year, month, day] = calendarDate(at, hour, offset);
  return new Date(year, month, day, hour);
}

/**
 * The study day of a unix-seconds column as YYYY-MM-DD. SQLite needs 'unixepoch'
 * to not read it as a Julian day; the hours come off local time, so they mean
 * the clock on the wall across a daylight-saving change, as above.
 */
export function studyDateExpr(seconds: SQLWrapper) {
  return sql<string>`date(${seconds}, 'unixepoch', 'localtime', ${sql.raw(`'-${getDayStartHour()} hours'`)})`;
}
