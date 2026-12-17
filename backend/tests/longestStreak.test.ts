import { describe, expect, it } from "vitest";
import { longestStreak } from "../src/streak";

describe("longestStreak", () => {
  it("is 0 with no days and 1 with one", () => {
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(["2026-12-01"])).toBe(1);
  });
  it("finds the longest run, not the latest", () => {
    expect(longestStreak(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"])).toBe(3);
  });
  it("ignores order and duplicates, and runs across a month end", () => {
    expect(longestStreak(["2026-12-01", "2026-11-30", "2026-11-29", "2026-11-30"])).toBe(3);
  });
});
