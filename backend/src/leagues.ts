import type { User } from "@prisma/client";
import { db } from "./db";
import { weekKey } from "./streak";
import { nameFor, avatarUrlFor } from "./profile";
import { POINTS_PER_CHECKPOINT, POINTS_PER_LESSON, pointsFor } from "./points";
import { CLAIM_POINTS, REFERRAL_POINTS, partsOf, type Parts } from "./boardPoints";
import { referralsEnabled } from "./referrals";

export { POINTS_PER_CHECKPOINT, POINTS_PER_LESSON };

export const GROUP_SIZE = 30;
export const BONUS_RANKS = 3; // top 3 in a group split a bonus

export const currentWeekKey = () => weekKey(new Date());

function weekRange(key: string): { start: Date; end: Date } {
  const start = new Date(`${key}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 7 * 86400000);
  return { start, end };
}

/** Puts a user into this week's league group, first-fit into the lowest group under GROUP_SIZE.
 *  Called only when a learner actually does something this week, so groups reflect active learners. */
export async function ensureMembership(userId: string, key = currentWeekKey()) {
  const existing = await db.leagueMembership.findUnique({ where: { userId_weekKey: { userId, weekKey: key } } });
  if (existing) return existing;
  const counts = await db.leagueMembership.groupBy({ by: ["groupIndex"], where: { weekKey: key }, _count: { _all: true } });
  const open = counts.filter((c) => c._count._all < GROUP_SIZE).sort((a, b) => a.groupIndex - b.groupIndex)[0];
  const groupIndex = open ? open.groupIndex : counts.length ? Math.max(...counts.map((c) => c.groupIndex)) + 1 : 0;
  try {
    return await db.leagueMembership.create({ data: { userId, weekKey: key, groupIndex } });
  } catch {
    // Someone else filled the slot first (or already has a membership) — read back whatever is there now.
    const row = await db.leagueMembership.findUnique({ where: { userId_weekKey: { userId, weekKey: key } } });
    if (row) return row;
    throw new Error("Could not join a league group");
  }
}

/**
 * Points earned this week by each of the given users. Every finished lesson counts once, at its best score this week:
 * up to 10 points for a lesson and 30 for a checkpoint, scaled by accuracy (see points.ts).
 */
export async function pointsForWeek(userIds: string[], key: string): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const { start, end } = weekRange(key);
  const rows = await db.lessonAttempt.findMany({
    where: { userId: { in: userIds }, passed: true, createdAt: { gte: start, lt: end } },
    select: { userId: true, lessonId: true, kind: true, score: true },
  });
  const best = new Map<string, { userId: string; kind: string; score: number }>();
  for (const r of rows) {
    const k = `${r.userId}:${r.kind}:${r.lessonId}`;
    const cur = best.get(k);
    if (!cur || r.score > cur.score) best.set(k, { userId: r.userId, kind: r.kind, score: r.score });
  }
  const points = new Map<string, number>();
  for (const b of best.values()) points.set(b.userId, (points.get(b.userId) ?? 0) + pointsFor(b.kind, b.score));
  for (const id of userIds) if (!points.has(id)) points.set(id, 0);
  return points;
}

export type LeagueRow = { userId: string; wallet: string; name: string; avatarUrl: string | null; course: string; points: number; rank: number };

/** The learner's current-week group leaderboard, or null if they haven't joined one yet (no activity this week). */
export async function leaderboardFor(user: User): Promise<{ weekKey: string; groupIndex: number; rows: LeagueRow[]; endsAt: string } | null> {
  const key = currentWeekKey();
  const mine = await db.leagueMembership.findUnique({ where: { userId_weekKey: { userId: user.id, weekKey: key } } });
  if (!mine) return null;
  const members = await db.leagueMembership.findMany({ where: { weekKey: key, groupIndex: mine.groupIndex }, include: { user: { select: { id: true, wallet: true, username: true, displayName: true, hasAvatar: true, avatarVersion: true, course: true } } } });
  const points = await pointsForWeek(members.map((m) => m.userId), key);
  const rows = members
    .map((m) => ({ userId: m.userId, wallet: m.user.wallet, name: nameFor(m.user), avatarUrl: avatarUrlFor(m.user), course: m.user.course, points: points.get(m.userId) ?? 0 }))
    .sort((a, b) => b.points - a.points)
    .map((r, i) => ({ ...r, rank: i + 1 }));
  return { weekKey: key, groupIndex: mine.groupIndex, rows, endsAt: weekRange(key).end.toISOString() };
}

export const ALL_TIME_LIMIT = 200;
export const ALL_TIME_PAGE = 20;
/** The weekly board shows the top of the group only; the learner's own row is added when they are lower. */
export const WEEK_SHOWN = 15;
const ALL_TIME_TTL_MS = 60_000;
let allTimeCache: { at: number; rows: { userId: string; wallet: string; name: string; avatarUrl: string | null; course: string; points: number; parts: Parts }[] } | null = null;

type PointsRow = { userId: string; lessons: bigint; claimdays: bigint; refs: bigint; points: bigint };
const partsFromRow = (r: PointsRow) => partsOf(Number(r.lessons), Number(r.claimdays), Number(r.refs));

/**
 * The points on the Overall board, one row per learner: lessons + claims + referrals, the same formula as the contest (see boardPoints.ts, keep the numbers the same).
 * - lessons: every lesson ever finished, each counted once at its best score. Checkpoints are not scored. Mirrors pointsFor.
 * - claims: one point for each day with a daily G$ claim (a UTC day).
 * - referrals: invited people who count (they have claimed and passed a lesson, so they are verified), with no cap. None while referrals are off.
 * Only people with a passed lesson are rows: claims and referrals add to a learner, they do not put anyone on the board alone.
 */
const pointsSql = () => {
  const invites = referralsEnabled()
    ? `(SELECT rf."referrerId" AS "userId", COUNT(*)::bigint AS n FROM referrals rf
        WHERE rf."referrerId" IS NOT NULL
          AND EXISTS (SELECT 1 FROM ubi_claims u WHERE u."userId" = rf."userId")
          AND EXISTS (SELECT 1 FROM lesson_attempts a WHERE a."userId" = rf."userId" AND a.passed)
          AND (SELECT "createdAt" FROM users WHERE id = rf."referrerId") < (SELECT "createdAt" FROM users WHERE id = rf."userId")
        GROUP BY rf."referrerId")`
    : `(SELECT NULL::text AS "userId", 0::bigint AS n WHERE false)`;
  return `WITH l AS (
      SELECT "userId", SUM(pts)::bigint AS lessons
      FROM (SELECT "userId", GREATEST(1, ROUND(${POINTS_PER_LESSON} * LEAST(1, GREATEST(0, MAX(score)))::numeric)) AS pts
            FROM lesson_attempts WHERE passed AND kind <> 'checkpoint' GROUP BY "userId", "lessonId", kind) t GROUP BY "userId"),
    c AS (SELECT "userId", COUNT(DISTINCT ("claimedAt" AT TIME ZONE 'UTC')::date)::bigint AS claimdays FROM ubi_claims GROUP BY "userId"),
    r AS ${invites}
    SELECT l."userId", l.lessons, COALESCE(c.claimdays, 0)::bigint AS claimdays, COALESCE(r.n, 0)::bigint AS refs,
      (l.lessons + COALESCE(c.claimdays, 0) * ${CLAIM_POINTS} + COALESCE(r.n, 0) * ${REFERRAL_POINTS})::bigint AS points
    FROM l LEFT JOIN c USING ("userId") LEFT JOIN r USING ("userId")`;
};

/** The all-time board, 20 to a page over the top 200, plus the learner's own rank and who is just ahead of them. No prizes: only the weekly top 3 earn a bonus. */
export async function allTimeLeaderboard(user: User, page = 1) {
  if (!allTimeCache || Date.now() - allTimeCache.at > ALL_TIME_TTL_MS) {
    const top = await db.$queryRawUnsafe<PointsRow[]>(`${pointsSql()} ORDER BY points DESC, "userId" LIMIT ${ALL_TIME_LIMIT}`);
    const users = await db.user.findMany({ where: { id: { in: top.map((t) => t.userId) } }, select: { id: true, wallet: true, username: true, displayName: true, hasAvatar: true, avatarVersion: true, course: true } });
    const byId = new Map(users.map((u) => [u.id, u]));
    allTimeCache = {
      at: Date.now(),
      rows: top.flatMap((t) => {
        const u = byId.get(t.userId);
        return u ? [{ userId: t.userId, wallet: u.wallet, name: nameFor(u), avatarUrl: avatarUrlFor(u), course: u.course, points: Number(t.points), parts: partsFromRow(t) }] : [];
      }),
    };
  }
  const all = allTimeCache.rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const pages = Math.max(1, Math.ceil(all.length / ALL_TIME_PAGE));
  const at = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  // The breakdown is only for the person asking (below), so the rows of the list stay as they were.
  const rows = all.slice((at - 1) * ALL_TIME_PAGE, at * ALL_TIME_PAGE).map(({ parts: _parts, ...r }) => r);
  const inList = all.find((r) => r.userId === user.id);
  let you: { rank: number; points: number; parts: Parts } | null = inList ? { rank: inList.rank, points: inList.points, parts: inList.parts } : null;
  if (!you) {
    const mine = await db.$queryRawUnsafe<(PointsRow & { rank: bigint })[]>(
      `WITH p AS (${pointsSql()}) SELECT *, (SELECT COUNT(*) FROM p p2 WHERE p2.points > p.points) + 1 AS rank FROM p WHERE "userId" = $1`, user.id);
    if (mine[0]) you = { rank: Number(mine[0].rank), points: Number(mine[0].points), parts: partsFromRow(mine[0]) };
  }
  const ahead = inList && inList.rank > 1 ? all[inList.rank - 2] : null;
  return { rows, you, inList: Boolean(inList), page: at, pages, total: all.length, ahead: ahead ? { name: ahead.name, points: ahead.points } : null };
}

export { weekRange };
