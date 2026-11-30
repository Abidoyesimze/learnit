/**
 * Leaderboard points. Every finished lesson earns some; the higher the accuracy, the more. No pass mark: nobody is left off the board.
 * A lesson is worth little on purpose, so that a daily UBI claim and a friend who counts matter too (see boardPoints.ts).
 * Checkpoints are not scored. In the contest a checkpoint still counts as a day with a lesson.
 */
export const POINTS_PER_LESSON = 3;
export const POINTS_PER_CHECKPOINT = 0;

/** Points for one lesson at its best score (0 to 1). Scaled by accuracy and never below 1, so finishing always counts. A checkpoint earns 0. */
export function pointsFor(kind: "lesson" | "checkpoint" | string, score: number): number {
  if (kind === "checkpoint") return 0;
  const s = Math.min(1, Math.max(0, Number.isFinite(score) ? score : 0));
  return Math.max(1, Math.round(POINTS_PER_LESSON * s));
}
