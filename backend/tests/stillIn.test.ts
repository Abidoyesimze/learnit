import { describe, expect, it } from "vitest";
import { summarizeStillIn } from "../src/stillIn";

const start = Date.parse("2026-12-01T00:00:00Z") / 1000;
const cohort = { start, end: start + 7 * 86400 };
const learner = (timezone: string, ...dates: string[]) => ({ timezone, dates: new Set(dates) });

describe("still-in board", () => {
  it("allows a learner's open local day and counts a recorded Mercy day like a lesson", () => {
    const result = summarizeStillIn(cohort, [
      learner("UTC", "2026-12-01", "2026-12-02"),
      learner("America/New_York", "2026-11-30"),
      learner("Asia/Tokyo"),
    ], new Date("2026-12-02T01:00:00Z"));
    expect(result.joined).toBe(3);
    expect(result.stillIn).toBe(2);
    expect(result.days.slice(0, 3)).toEqual([
      { day: 1, open: true, completed: 2, onTrack: 2 },
      { day: 2, open: true, completed: 1, onTrack: 1 },
      { day: 3, open: false, completed: 0, onTrack: 0 },
    ]);
  });

  it("counts later activity without reinstating someone who missed a closed day", () => {
    const result = summarizeStillIn(cohort, [
      learner("UTC", "2026-12-02"),
    ], new Date("2026-12-02T12:00:00Z"));
    expect(result.stillIn).toBe(0);
    expect(result.days[1]).toMatchObject({ completed: 1, onTrack: 0 });
  });

  it("keeps participants in and days upcoming before the challenge begins", () => {
    const result = summarizeStillIn(cohort, [
      learner("America/New_York", "2026-11-30"),
    ], new Date("2026-11-30T23:00:00Z"));
    expect(result.stillIn).toBe(1);
    expect(result.days.every((day) => !day.open && day.completed === 0)).toBe(true);
  });
});
