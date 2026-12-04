import type { User } from "@prisma/client";
import { db } from "./db";
import { validateUsername } from "./profile";
import { invitedInOrder } from "./boardPoints";

/** Referrals stay off until NEXT_PUBLIC_REFERRALS_ENABLED=true. Nothing is written or shown while it is off. */
export const referralsEnabled = () => process.env.NEXT_PUBLIC_REFERRALS_ENABLED === "true";

const SOURCE_RE = /^[a-z0-9_-]{1,32}$/;
export const cleanSource = (v: unknown) => (typeof v === "string" && SOURCE_RE.test(v.trim().toLowerCase()) ? v.trim().toLowerCase() : null);

/** A link only counts for an account made in the last day, so it cannot be added to an old account later. */
const NEW_ACCOUNT_MS = 24 * 3600_000;

/**
 * Records who invited this user and where they came from. Only once, only for a new account, and never to themselves.
 * The invite code is either a partner agent's code (checked first, and credited to the agent record, no LearnIt account needed) or the referrer's username.
 * Codes and usernames cannot be the same (see partnerCodes.ts), so a code is never ambiguous.
 */
export async function attachReferral(user: User, ref: unknown, source: unknown) {
  const tag = cleanSource(source);
  let referrerId: string | null = null;
  let partnerAgentId: string | null = null;
  const typed = typeof ref === "string" && ref.trim() !== "";
  let known = false;
  if (typed) {
    const v = validateUsername(ref as string);
    if (v.ok) {
      const agent = await db.partnerAgent.findFirst({ where: { code: v.value, active: true }, select: { id: true, userId: true } });
      if (agent) { known = true; if (agent.userId !== user.id) partnerAgentId = agent.id; }
      else {
        const r = await db.user.findUnique({ where: { username: v.value }, select: { id: true } });
        if (r) { known = true; if (r.id !== user.id) referrerId = r.id; }
      }
    }
  }
  // A code that matches nobody is reported, and nothing is recorded, so the person can correct it and send it again.
  if (typed && !known) return { attached: false, reason: "unknown code" };
  if (!referrerId && !partnerAgentId && !tag) return { attached: false, reason: "nothing to record" };
  if (Date.now() - user.createdAt.getTime() > NEW_ACCOUNT_MS) return { attached: false, reason: "account is not new" };
  try {
    await db.referral.create({ data: { userId: user.id, referrerId, partnerAgentId, source: tag } });
    return { attached: true };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { attached: false, reason: "already recorded" };
    throw e;
  }
}

/** A referred person counts once they are GoodDollar verified, have passed at least one lesson and have claimed their daily G$ (UBI) in the app. */
export const referralCounts = (o: { verified: boolean; learned: boolean; claimed: boolean }) => o.verified && o.learned && o.claimed;

/** A G$ claim needs verification, so a claim also shows they are verified (covers an expired or unsynced verifiedUntil). */
async function progressOf(userIds: string[]) {
  if (!userIds.length) return { users: new Map<string, { username: string | null; verifiedUntil: Date | null; createdAt: Date }>(), claimed: new Set<string>(), learned: new Set<string>() };
  const [users, claims, passes] = await Promise.all([
    db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, username: true, verifiedUntil: true, createdAt: true } }),
    db.ubiClaim.groupBy({ by: ["userId"], where: { userId: { in: userIds } } }),
    db.lessonAttempt.groupBy({ by: ["userId"], where: { userId: { in: userIds }, passed: true } }),
  ]);
  return { users: new Map(users.map((u) => [u.id, u])), claimed: new Set(claims.map((c) => c.userId)), learned: new Set(passes.map((p) => p.userId)) };
}

type Progress = Awaited<ReturnType<typeof progressOf>>;
const isVerified = (p: Progress, id: string) => {
  const u = p.users.get(id);
  return p.claimed.has(id) || (!!u?.verifiedUntil && u.verifiedUntil > new Date());
};

/** How many people one user has invited, and how many of them count. Counts only: nobody sees who the others are or how far they have got. */
export async function referralSummary(user: User) {
  const rows = await db.referral.findMany({ where: { referrerId: user.id }, select: { userId: true } });
  const p = await progressOf(rows.map((r) => r.userId));
  const counted = rows.filter((r) => referralCounts({ verified: isVerified(p, r.userId), learned: p.learned.has(r.userId), claimed: p.claimed.has(r.userId) }) && invitedInOrder(user.createdAt, p.users.get(r.userId)?.createdAt)).length;
  return { invited: rows.length, counted };
}

/**
 * How many counted invites each referrer has, for the leaderboard points. With `from` and `to` only people invited in that window are looked at (a contest);
 * with neither, every invite. Empty while referrals are off, so a switched-off feature never scores. The cap on how many score is in boardPoints.ts.
 */
export async function countedReferrals(opts: { from?: Date; to?: Date } = {}): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!referralsEnabled()) return out;
  const createdAt = opts.from || opts.to ? { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lt: opts.to } : {}) } : undefined;
  const rows = await db.referral.findMany({ where: { referrerId: { not: null }, ...(createdAt ? { createdAt } : {}) }, select: { userId: true, referrerId: true } });
  const p = await progressOf(rows.map((r) => r.userId));
  const referrers = await progressOf([...new Set(rows.flatMap((r) => (r.referrerId ? [r.referrerId] : [])))]);
  for (const r of rows) {
    if (!r.referrerId) continue;
    const ok = referralCounts({ verified: isVerified(p, r.userId), learned: p.learned.has(r.userId), claimed: p.claimed.has(r.userId) })
      && invitedInOrder(referrers.users.get(r.referrerId)?.createdAt, p.users.get(r.userId)?.createdAt);
    if (ok) out.set(r.referrerId, (out.get(r.referrerId) ?? 0) + 1);
  }
  return out;
}

/** Aggregate numbers for the public dashboard: no names, only counts, in total and by community tag. */
export async function referralTotals() {
  const rows = await db.referral.findMany({ select: { userId: true, referrerId: true, source: true } });
  const p = await progressOf(rows.map((r) => r.userId));
  const referrers = await progressOf([...new Set(rows.flatMap((r) => (r.referrerId ? [r.referrerId] : [])))]);
  // A person with a referrer must also have joined after that referrer (see invitedInOrder); someone who only came from a community tag has no referrer to check.
  const isCounted = (r: { userId: string; referrerId: string | null }) =>
    referralCounts({ verified: isVerified(p, r.userId), learned: p.learned.has(r.userId), claimed: p.claimed.has(r.userId) })
    && (!r.referrerId || invitedInOrder(referrers.users.get(r.referrerId)?.createdAt, p.users.get(r.userId)?.createdAt));
  const bySource: Record<string, { joined: number; counted: number }> = {};
  for (const r of rows) {
    if (!r.source) continue;
    const s = (bySource[r.source] ??= { joined: 0, counted: 0 });
    s.joined++;
    if (isCounted(r)) s.counted++;
  }
  const invited = rows.filter((r) => r.referrerId);
  return { invited: invited.length, counted: invited.filter((r) => isCounted(r)).length, bySource };
}
