import { db } from "../db";
import { adminFail, requireAdmin } from "../adminAuth";
import { LEARNING_CAP_SECONDS } from "../learningTime";
import type { PublicMember } from "../publicMembers";
import { loadPublicMembers } from "./publicMembers";

/** One person, as the admin table shows them to a signed-in admin wallet. No email, no bio, no internal ids. */
export type AdminUserRow = {
  username: string | null;
  displayName: string | null;
  wallet: string;
  course: string;
  verified: boolean;
  flagged: boolean;
  joined: string;
  lastActive: string | null;
  lessonsPassed: number;
  ubiClaims: number;
  /** Time in finished lessons, in seconds. One attempt counts for at most 30 minutes. */
  learningSeconds: number;
};
/** Everyone gets the public list. Only a signed-in admin wallet gets the full rows (wallet, flagged, claims, time, last active). */
export type AdminUsers =
  | { mode: "public"; total: number; truncated: boolean; generatedAt: string; rows: PublicMember[] }
  | { mode: "admin"; total: number; truncated: boolean; generatedAt: string; rows: AdminUserRow[] };

const LIMIT = 5000;

const noStore = { "cache-control": "no-store" };

/**
 * The people list. With no admin sign-in it is the public list: only people with a username and only the public fields.
 * With an admin sign-in (x-admin-* headers) it is every person with the personal details. A bad or non-admin sign-in is refused,
 * never quietly downgraded here, so the page can tell the wallet it is not on the list.
 */
export async function GET(req: Request) {
  try {
    if (!req.headers.has("x-admin-signature")) return Response.json({ mode: "public", ...(await loadPublicMembers()) } satisfies AdminUsers, { headers: noStore });
    await requireAdmin(req);
    const [total, users, passed, last, claims, time] = await Promise.all([
      db.user.count(),
      db.user.findMany({
        orderBy: { createdAt: "desc" }, take: LIMIT,
        select: { id: true, username: true, displayName: true, wallet: true, course: true, verifiedUntil: true, flagged: true, createdAt: true },
      }),
      db.lessonAttempt.groupBy({ by: ["userId"], where: { passed: true }, _count: { _all: true } }),
      db.lessonAttempt.groupBy({ by: ["userId"], _max: { createdAt: true } }),
      db.ubiClaim.groupBy({ by: ["userId"], _count: { _all: true } }),
      db.$queryRaw<{ userId: string; seconds: bigint }[]>`SELECT "userId", SUM(LEAST("durationS", ${LEARNING_CAP_SECONDS}::int))::bigint AS seconds FROM lesson_attempts GROUP BY "userId"`,
    ]);
    const passedBy = new Map(passed.map((r) => [r.userId, r._count._all]));
    const lastBy = new Map(last.map((r) => [r.userId, r._max.createdAt]));
    const claimsBy = new Map(claims.map((r) => [r.userId, r._count._all]));
    const timeBy = new Map(time.map((r) => [r.userId, Number(r.seconds)]));
    const now = Date.now();
    const rows: AdminUserRow[] = users.map((u) => ({
      username: u.username, displayName: u.displayName, wallet: u.wallet, course: u.course,
      verified: !!u.verifiedUntil && u.verifiedUntil.getTime() > now,
      flagged: u.flagged,
      joined: u.createdAt.toISOString(),
      lastActive: lastBy.get(u.id)?.toISOString() ?? null,
      lessonsPassed: passedBy.get(u.id) ?? 0,
      ubiClaims: claimsBy.get(u.id) ?? 0,
      learningSeconds: timeBy.get(u.id) ?? 0,
    }));
    const body: AdminUsers = { mode: "admin", total, truncated: total > rows.length, generatedAt: new Date().toISOString(), rows };
    return Response.json(body, { headers: noStore });
  } catch (e) {
    return adminFail(e);
  }
}
