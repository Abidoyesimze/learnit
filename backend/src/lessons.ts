import { RAW_UNITS } from "./content";
import { UnitSchema, type Exercise, type Lang, type Unit, type Lesson } from "./content/schema";

/** Each language's units in order (A0 to A2; units 1 to 3 are A0, 4 to 8 A1, 9 onwards A2). A course is just this list walked front to back. */
export const COURSES: Record<Lang, Unit[]> = {
  fr: RAW_UNITS.fr.map((u) => UnitSchema.parse(u)),
  es: RAW_UNITS.es.map((u) => UnitSchema.parse(u)),
};

/** The unit a learner is currently working through: the first with an unfinished lesson or
 *  checkpoint, or the last unit once everything is done. */
export function currentUnitFor(course: Lang, passedIds: Set<string>): Unit {
  const units = COURSES[course];
  for (const u of units) {
    if (!u.lessons.every((l) => passedIds.has(l.id)) || !passedIds.has(u.checkpoint.id)) return u;
  }
  return units[units.length - 1];
}

export function findLesson(id: string) {
  for (const lang of ["fr", "es"] as const) {
    for (const u of COURSES[lang]) {
      const l = u.lessons.find((x) => x.id === id);
      if (l) return { lang, unit: u, lesson: l };
    }
  }
  return null;
}
export function findCheckpoint(id: string) {
  for (const lang of ["fr", "es"] as const) {
    for (const u of COURSES[lang]) if (u.checkpoint.id === id) return { lang, unit: u, checkpoint: u.checkpoint };
  }
  return null;
}

/** Fisher-Yates with a seeded LCG so a checkpoint draw can be re-derived at grading time. */
export function seededDraw<T>(pool: T[], seed: number, n: number): T[] {
  let s = seed >>> 0;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

export type PublicExercise =
  | { id: string; type: "mc"; prompt: string; speak?: string; options: string[] }
  | { id: string; type: "translate"; prompt: string; bank: string[] }
  | { id: string; type: "match"; prompt: string; left: string[]; right: string[]; pairs: { target: string; english: string }[] };

/** Removes answers before sending to the client. Match right column is reshuffled by a seed. */
export function toPublic(ex: Exercise, seed = 1): PublicExercise {
  if (ex.type === "mc") return { id: ex.id, type: "mc", prompt: ex.prompt, speak: ex.speak, options: ex.options };
  if (ex.type === "translate") return { id: ex.id, type: "translate", prompt: ex.prompt, bank: ex.bank };
  const left = ex.pairs.map((p) => p.target);
  const right = seededDraw(ex.pairs.map((p) => p.english), seed + ex.id.length, ex.pairs.length);
  // Match is checked on the device for instant feedback; the final grade is still computed on the server from what is submitted.
  return { id: ex.id, type: "match", prompt: ex.prompt, left, right, pairs: ex.pairs.map((p) => ({ target: p.target, english: p.english })) };
}

/** How many earlier words come back at the start of a lesson. */
export const REVIEW_COUNT = 3;
/** The review is drawn from this many of the learner's most recent earlier lessons. */
const REVIEW_LOOKBACK = 4;

/**
 * A short warm-up of words from earlier lessons, so a lesson does not open on something new.
 * Drawn from the lessons just before this one in the course (the previous unit counts too), and derived from the start token's
 * seed so grading can rebuild exactly the same questions. One of them is a listening question: the word is only heard, never shown.
 * The first lesson of a course has nothing earlier, so it has no review.
 */
export function reviewFor(lessonId: string, seed: number): Exercise[] {
  const hit = findLesson(lessonId);
  if (!hit) return [];
  const flat = COURSES[hit.lang].flatMap((u) => u.lessons);
  const at = flat.findIndex((l) => l.id === lessonId);
  const pool = flat.slice(Math.max(0, at - REVIEW_LOOKBACK), Math.max(0, at)).flatMap((l) => l.exercises.filter((e): e is Extract<Exercise, { type: "mc" }> => e.type === "mc"));
  const seen = new Set<string>();
  const unique = pool.filter((e) => !seen.has(e.wordId) && !!seen.add(e.wordId));
  const drawn = seededDraw(unique, seed, REVIEW_COUNT);
  const listen = drawn.findIndex((e) => !!e.speak);
  return drawn.map((e, i) => (i === listen ? { ...e, id: `${e.id}~listen`, prompt: "Listen. What does it mean?" } : e));
}

/** What a learner is asked in a lesson, in order: the review first, then the lesson's own questions. */
export function lessonExercises(lesson: Lesson, seed: number): { exercises: Exercise[]; review: number } {
  const review = reviewFor(lesson.id, seed);
  return { exercises: [...review, ...lesson.exercises], review: review.length };
}
