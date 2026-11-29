/**
 * The points on the Overall and Contest boards, which use one formula:
 *
 *   points = lessons + claims + referrals
 *
 * - lessons: each lesson or checkpoint counts once, at its best score (see points.ts).
 * - claims: 1 point for each day the learner made their daily G$ claim in the app.
 * - referrals: 5 points for each invited person who counts, up to 3 people. A person counts once they are verified,
 *   have made a G$ claim and have passed a lesson (see referralCounts in referrals.ts).
 *
 * The Overall board adds these up in SQL (leagues.ts), so keep the numbers here and in that query the same.
 */
export const CLAIM_POINTS = 1;
export const REFERRAL_POINTS = 5;
export const REFERRAL_CAP = 3;

export type Parts = { lessons: number; claims: number; referrals: number };

const whole = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/** Points for a number of days with a daily G$ claim. */
export const claimPoints = (days: number) => whole(days) * CLAIM_POINTS;

/** Points for a number of counted referrals. Past the cap, more invites add nothing. */
export const referralPoints = (counted: number) => Math.min(REFERRAL_CAP, whole(counted)) * REFERRAL_POINTS;

/** The three parts of one person's points, from their lesson points, their claim days and their counted referrals. */
export const partsOf = (lessonPoints: number, claimDays: number, countedReferrals: number): Parts => ({
  lessons: whole(lessonPoints),
  claims: claimPoints(claimDays),
  referrals: referralPoints(countedReferrals),
});

export const totalOf = (p: Parts) => p.lessons + p.claims + p.referrals;
