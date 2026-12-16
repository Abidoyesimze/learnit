/** The free-lessons rules, kept free of the database so they are easy to test. */

/** How many different lessons someone can pass before verifying. Set FREE_LESSONS to change it; 0 turns the free lessons off. */
export const freeLessonLimit = () => { const n = Number(process.env.FREE_LESSONS); return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 5; };

/** Free lessons left, given how many different lessons were passed. Never below zero. */
export const freeLessonsLeft = (distinctPassed: number, limit = freeLessonLimit()) => Math.max(0, limit - distinctPassed);

/**
 * The attempts that earned a reward during the free lessons: the first pass of each of the first `limit` different lessons, with a score high
 * enough to earn. `attempts` must be oldest first.
 */
export function freeRewardAttempts<T extends { lessonId: string; score: number }>(attempts: T[], limit: number, passScore: number): T[] {
  const firstPerLesson: T[] = [];
  const seen = new Set<string>();
  for (const a of attempts) { if (seen.has(a.lessonId)) continue; seen.add(a.lessonId); firstPerLesson.push(a); if (firstPerLesson.length >= limit) break; }
  return firstPerLesson.filter((a) => a.score >= passScore);
}
