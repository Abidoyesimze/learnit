import { describe, it, expect } from "vitest";
import { COURSES, reviewFor, lessonExercises, REVIEW_COUNT } from "../src/lessons";

const lessons = COURSES.fr.flatMap((u) => u.lessons);

describe("lesson review", () => {
  it("has none for the very first lesson", () => {
    expect(reviewFor(lessons[0].id, 7)).toEqual([]);
  });
  it("brings back a few multiple-choice questions from earlier lessons", () => {
    const l = lessons[5];
    const r = reviewFor(l.id, 123);
    expect(r).toHaveLength(REVIEW_COUNT);
    const earlier = new Set(lessons.slice(0, 5).flatMap((x) => x.exercises.map((e) => e.id)));
    for (const e of r) { expect(e.type).toBe("mc"); expect(earlier.has(e.id.replace("~listen", ""))).toBe(true); }
  });
  it("never repeats a word and never uses a question from the lesson itself", () => {
    for (const l of lessons.slice(1, 25)) {
      const r = reviewFor(l.id, 99);
      const words = r.map((e) => (e.type === "mc" ? e.wordId : ""));
      expect(new Set(words).size).toBe(words.length);
      const own = new Set(l.exercises.map((e) => e.id));
      expect(r.some((e) => own.has(e.id))).toBe(false);
    }
  });
  it("is the same every time for one seed, so grading can rebuild it", () => {
    const id = lessons[12].id;
    expect(reviewFor(id, 4242)).toEqual(reviewFor(id, 4242));
  });
  it("asks one question by sound alone", () => {
    const hit = Array.from({ length: 30 }, (_, i) => reviewFor(lessons[10].id, i)).flat().find((e) => e.id.endsWith("~listen"));
    expect(hit && hit.type === "mc" && hit.speak).toBeTruthy();
    expect(hit && hit.type === "mc" && hit.prompt).not.toMatch(/"/);
  });
  it("puts the review before the lesson's own questions", () => {
    const l = lessons[8];
    const { exercises, review } = lessonExercises(l, 5);
    expect(exercises.slice(review)).toEqual(l.exercises);
  });
});
