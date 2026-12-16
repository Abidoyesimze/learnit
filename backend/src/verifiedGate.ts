import type { User } from "@prisma/client";
import { readVerificationCached } from "./identity";
import { freeLessonsLeft } from "./freeLessons";

/** Verified with GoodDollar and the verification has not run out. */
export const isVerifiedNow = (v: { verified: boolean; verifiedUntil: Date | null }, now = new Date()) =>
  v.verified && (!v.verifiedUntil || v.verifiedUntil > now);

/** Lessons need a GoodDollar face check. Returns the 403 to send back when the learner has not got one, or null when they are fine. */
export async function notVerifiedResponse(user: User): Promise<Response | null> {
  const v = await readVerificationCached(user.wallet as `0x${string}`);
  if (isVerifiedNow(v)) return null;
  return Response.json({ error: "Verify with GoodDollar to take lessons. It is a quick face check.", code: "not-verified" }, { status: 403 });
}

/** How many different lessons this person has passed. Replaying a lesson does not use up a free one. */
export async function distinctLessonsPassed(userId: string) {
  const { db } = await import("./db"); // loaded here, not at the top, so the pure helpers in this file can be tested without a database
  const rows = await db.lessonAttempt.groupBy({ by: ["lessonId"], where: { userId, kind: "lesson", passed: true } });
  return rows.length;
}

/**
 * Lessons are open to anyone for the first few lessons; after that they need a GoodDollar face check. Returns the 403 to send back when
 * the learner has run out of free lessons and is not verified, or null when they may go on. Checkpoints still use notVerifiedResponse.
 */
export async function lessonAccessResponse(user: User): Promise<Response | null> {
  const v = await readVerificationCached(user.wallet as `0x${string}`);
  if (isVerifiedNow(v)) return null;
  if (freeLessonsLeft(await distinctLessonsPassed(user.id)) > 0) return null;
  return Response.json({ error: "You have used your free lessons. Verify with GoodDollar to keep learning and start earning G$.", code: "not-verified", freeUsed: true }, { status: 403 });
}
