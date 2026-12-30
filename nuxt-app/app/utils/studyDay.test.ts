import { describe, expect, it } from "vitest";
import { describeStudyDay } from "./studyDay";

const now = new Date(2026, 11, 29, 11, 30);
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString();

describe("describeStudyDay", () => {
  it("says a studied deck is done, and when more comes", () => {
    expect(describeStudyDay({ studied: 21, nextAt: at(30) }, now)).toEqual({ done: true, title: "Done for today", detail: "21 cards studied · more tomorrow" });
    expect(describeStudyDay({ studied: 1, nextAt: at(32) }, now).detail).toBe("1 card studied · more on Friday");
    expect(describeStudyDay({ studied: 2, nextAt: at(40) }, now).detail).toBe("2 cards studied · more on Jan 9");
    expect(describeStudyDay({ studied: 2, nextAt: null }, now).detail).toBe("2 cards studied");
  });

  it("gives the time after midnight, while the study day still runs", () => {
    const lateNight = new Date(2026, 11, 29, 2);
    expect(describeStudyDay({ studied: 3, nextAt: at(29, 4) }, lateNight)).toEqual({ done: true, title: "Done for today", detail: "3 cards studied · more at 4:00 AM" });
    expect(describeStudyDay({ studied: 0, nextAt: at(30, 4) }, lateNight).detail).toBe("more tomorrow");
  });

  it("does not claim study that never happened", () => {
    expect(describeStudyDay({ studied: 0, nextAt: at(30) }, now)).toEqual({ done: false, title: "Nothing due today", detail: "more tomorrow" });
    expect(describeStudyDay({ studied: 0, nextAt: null }, now).detail).toBe("");
  });
});
