/** Where a deck stands once nothing in it is due (server/utils/studyDay.ts). */
export interface StudyDay {
  studied: number;
  nextAt: string | null;
}

export interface StudyDayStatus {
  done: boolean;
  title: string;
  detail: string;
}

function describeNext(nextAt: Date, days: number): string {
  if (days <= 0) {
    // Node and browsers disagree on the space before AM/PM, which would break hydration.
    const time = nextAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
    return `more at ${time}`;
  }
  if (days === 1) return "more tomorrow";
  if (days < 7) return `more on ${nextAt.toLocaleDateString("en-US", { weekday: "long" })}`;
  return `more on ${nextAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

export function describeStudyDay({ studied, nextAt }: StudyDay, now: Date = new Date()): StudyDayStatus {
  const next = nextAt === null ? null : new Date(nextAt);
  const dayOf = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
  const days = next ? dayOf(next) - dayOf(now) : null;
  const laterToday = days !== null && days <= 0;
  const done = studied > 0 && !laterToday;
  const title = done ? "Done for today" : laterToday ? (studied > 0 ? "Done for now" : "Nothing due yet") : "Nothing due today";
  const count = studied > 0 && `${studied} ${studied === 1 ? "card" : "cards"} studied`;
  return { done, title, detail: [count, next && describeNext(next, days!)].filter(Boolean).join(" · ") };
}
