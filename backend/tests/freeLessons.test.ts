import { describe, it, expect } from "vitest";
import { freeLessonsLeft, freeRewardAttempts } from "../src/freeLessons";

describe("free lessons: how many are left", () => {
  it("counts down from the limit and never goes below zero", () => {
    expect(freeLessonsLeft(0, 5)).toBe(5);
    expect(freeLessonsLeft(3, 5)).toBe(2);
    expect(freeLessonsLeft(5, 5)).toBe(0);
    expect(freeLessonsLeft(9, 5)).toBe(0);
  });
  it("a limit of 0 turns the free lessons off", () => {
    expect(freeLessonsLeft(0, 0)).toBe(0);
  });
});

describe("free lessons: which attempts earned a reward before the person verified", () => {
  const at = (lessonId: string, score: number) => ({ lessonId, score });
  it("takes the first pass of each of the first N different lessons, oldest first", () => {
    const list = [at("a", 1), at("a", 1), at("b", 0.9), at("c", 1), at("d", 1), at("e", 1), at("f", 1)];
    expect(freeRewardAttempts(list, 5, 0.8).map((x) => x.lessonId)).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("replaying a lesson does not use up a free one", () => {
    const list = [at("a", 1), at("a", 1), at("a", 1), at("b", 1)];
    expect(freeRewardAttempts(list, 2, 0.8).map((x) => x.lessonId)).toEqual(["a", "b"]);
  });
  it("leaves out a free lesson that scored under the reward line", () => {
    expect(freeRewardAttempts([at("a", 0.5), at("b", 0.9)], 5, 0.8).map((x) => x.lessonId)).toEqual(["b"]);
  });
  it("a lesson passed after the free ones are used earns nothing here", () => {
    const list = [at("a", 1), at("b", 1), at("c", 1)];
    expect(freeRewardAttempts(list, 2, 0.8).map((x) => x.lessonId)).toEqual(["a", "b"]);
  });
});
