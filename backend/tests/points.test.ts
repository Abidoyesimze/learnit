import { describe, it, expect } from "vitest";
import { pointsFor } from "../src/points";

describe("pointsFor", () => {
  it("gives a lesson up to 5 points, rising with accuracy", () => {
    expect(pointsFor("lesson", 1)).toBe(5);
    expect(pointsFor("lesson", 5 / 6)).toBe(4);
    expect(pointsFor("lesson", 4 / 6)).toBe(3);
    expect(pointsFor("lesson", 0.5)).toBe(3);
    expect(pointsFor("lesson", 2 / 6)).toBe(2);
    expect(pointsFor("lesson", 1 / 6)).toBe(1);
  });
  it("does not score a checkpoint", () => {
    expect(pointsFor("checkpoint", 1)).toBe(0);
    expect(pointsFor("checkpoint", 0.8)).toBe(0);
  });
  it("never leaves a finished lesson on zero", () => {
    expect(pointsFor("lesson", 0)).toBe(1);
    expect(pointsFor("lesson", 0.04)).toBe(1);
  });
  it("is steady for odd input", () => {
    expect(pointsFor("lesson", 3)).toBe(5);
    expect(pointsFor("lesson", -1)).toBe(1);
    expect(pointsFor("lesson", Number.NaN)).toBe(1);
  });
  it("a better score is never worth fewer points", () => {
    let last = 0;
    for (let i = 0; i <= 100; i++) { const p = pointsFor("lesson", i / 100); expect(p).toBeGreaterThanOrEqual(last); last = p; }
  });
});
