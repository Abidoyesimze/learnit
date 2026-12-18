import type { User } from "@prisma/client";
import { db } from "./db";
import { nameFor, avatarUrlFor } from "./profile";
import { pointsFor } from "./points";
import { partsOf, totalOf, type Parts } from "./boardPoints";
import { countedReferrals, referralsEnabled } from "./referrals";
import { addDays, adviceFor, CONTEST_PRIZE_G, contestWindow, needs, prizeAmounts, qualified, rankContest, utcDay, PRIZE_RANKS, type ContestWindow, type Progress } from "./contestRules";

export const CONTEST_SHOWN = 25; // rows sent to the app: the top of the board, plus the person asking

/** `rank` is the place on the board, for everyone. `prizeRank` is the place among the people who qualify for a prize, and the prize goes by that. */
/** `prize` is in G$ (see CONTEST_PRIZE_G): the share this person is on course for, for the top 10 who qualify. */
export type ContestRow = { userId: string; name: string; avatarUrl: string | null; course: string; points: number; days: number; qualified: boolean; rank: number; prizeRank: number | null; prize: number | null };

/**
 * Who has passed what in a contest, per person: points (the best score of each lesson or checkpoint, as on the other boards) and the days they showed up.
 * Everything uses the day on the learner's own clock, the same day their streak uses.
 */
async function standings(w: ContestWindow) {
  const attempts = await db.lessonAttempt.findMany({
    where: { passed: true, localDate: { gte: w.start, lte: w.end } },
    select: { userId: true, lessonId: true, kind: true, score: true, localDate: true },
  });
  const best = new Map<string, { userId: string; kind: string; score: number }>();
  const days = new Map<string, Set<string>>();
  for (const a of attempts) {
    const k = `${a.userId}:${a.kind}:${a.lessonId}`;
    const cur = best.get(k);
    if (a.kind !== "checkpoint" && (!cur || a.score > cur.score)) best.set(k, { userId: a.userId, kind: a.kind, score: a.score }); // checkpoints are not scored
    (days.get(a.userId) ?? days.set(a.userId, new Set()).get(a.userId)!).add(a.localDate);
  }
  const lessonPoints = new Map<string, number>();
  for (const b of best.values()) lessonPoints.set(b.userId, (lessonPoints.get(b.userId) ?? 0) + pointsFor(b.kind, b.score));

  // The other two parts of the points, as on the Overall board: a point for each day with a daily G$ claim, and the invites that count (see boardPoints.ts).
  // They only add to people who passed a lesson in the window, so a claim or an invite alone does not put anyone on the board.
  const from = new Date(`${w.start}T00:00:00Z`), to = new Date(`${addDays(w.end, 1)}T00:00:00Z`);
  const [claims, referred] = await Promise.all([
    db.ubiClaim.findMany({ where: { claimedAt: { gte: from, lt: to } }, select: { userId: true, claimedAt: true } }),
    countedReferrals({ from, to }),
  ]);
  const claimDays = new Map<string, Set<string>>();
  for (const c of claims) (claimDays.get(c.userId) ?? claimDays.set(c.userId, new Set()).get(c.userId)!).add(c.claimedAt.toISOString().slice(0, 10));

  const parts = new Map<string, Parts>();
  const points = new Map<string, number>();
  // What each person has done towards a prize (see contestRules.ts): lesson days, claim days and counted invites.
  const progress = new Map<string, Progress>();
  for (const [id, lp] of lessonPoints) {
    const p = partsOf(lp, claimDays.get(id)?.size ?? 0, referred.get(id) ?? 0);
    parts.set(id, p);
    points.set(id, totalOf(p));
    progress.set(id, { days: days.get(id)?.size ?? 0, claimDays: claimDays.get(id)?.size ?? 0, referrals: referred.get(id) ?? 0 });
  }
  return { points, parts, progress, days, claimDays };
}

/** Verified for display: verification not run out, or a daily G$ claim already made (a claim needs verification). The prize is paid only after an on-chain check. */
async function verifiedSet(userIds: string[], now: Date) {
  const [users, claims] = await Promise.all([
    db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, verifiedUntil: true } }),
    db.ubiClaim.groupBy({ by: ["userId"], where: { userId: { in: userIds } } }),
  ]);
  const ok = new Set(claims.map((c) => c.userId));
  for (const u of users) if (u.verifiedUntil && u.verifiedUntil > now) ok.add(u.id);
  return ok;
}

/**
 * The ranked entrants of one contest, as of `now`: verified people only, everyone ranked by points, with the prize on course for the top 10 who qualify.
 * Rows keep the user id, for paying winners.
 */
export async function rankedContest(w: ContestWindow, now: Date) {
  const { points, parts, progress, days, claimDays } = await standings(w);
  const need = needs(referralsEnabled());
  const ids = [...points.keys()];
  const verified = await verifiedSet(ids, now);
  const entered = ids.filter((id) => verified.has(id));
  const users = await db.user.findMany({ where: { id: { in: entered } }, select: { id: true, wallet: true, username: true, displayName: true, hasAvatar: true, avatarVersion: true, course: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  const prizes = prizeAmounts(CONTEST_PRIZE_G);
  const ranked = rankContest(entered.map((id) => {
    const p = progress.get(id) ?? { days: 0, claimDays: 0, referrals: 0 };
    return { userId: id, points: points.get(id) ?? 0, days: p.days, qualified: qualified(p, need) };
  }));
  const rows: ContestRow[] = ranked.map((r) => {
    const u = byId.get(r.userId)!;
    return { ...r, name: nameFor(u), avatarUrl: avatarUrlFor(u), course: u.course, prize: r.prizeRank !== null && r.prizeRank <= PRIZE_RANKS && prizes[r.prizeRank - 1] > 0 ? prizes[r.prizeRank - 1] : null };
  });
  return { rows, points, parts, progress, days, claimDays, verified, need };
}

/** The board for the contest that is on now: verified people only, everyone ranked by points, with what each person still needs to win and the prize on course. */
export async function contestBoard(user: User, now = new Date()) {
  const todayUtc = utcDay(now);
  const w = contestWindow(todayUtc);
  const { rows, points, progress, days, claimDays, verified, need } = await rankedContest(w, now);

  // The person asking: where they stand and what to tell them. They may not be in the board (not verified, or no lesson yet).
  const mine = rows.find((r) => r.userId === user.id) ?? null;
  const mineProgress = progress.get(user.id) ?? { days: 0, claimDays: 0, referrals: 0 };
  const meVerified = verified.has(user.id) || (await verifiedSet([user.id], now)).has(user.id);
  const qualifiers = rows.filter((r) => r.qualified);
  const at = qualifiers.findIndex((r) => r.userId === user.id);
  const advice = adviceFor({
    verified: meVerified, progress: mineProgress, need, qualified: mine?.qualified ?? false, prizeRank: mine?.prizeRank ?? null, points: mine?.points ?? 0,
    daysLeft: w.dates.filter((d) => d >= todayUtc).length,
    todayLesson: days.get(user.id)?.has(todayUtc) ?? false,
    todayClaim: claimDays.get(user.id)?.has(todayUtc) ?? false,
    ahead: at > 0 ? { name: qualifiers[at - 1].name, points: qualifiers[at - 1].points } : null,
    behind: at > -1 && at < qualifiers.length - 1 ? { points: qualifiers[at + 1].points } : null,
  });
  // The top of the board, plus the people just above and below the person asking, so the app can show their neighbours.
  const near = (r: ContestRow) => r.rank <= CONTEST_SHOWN || (mine !== null && Math.abs(r.rank - mine.rank) <= 2);
  return {
    contest: { index: w.index, start: w.start, end: w.end, endsAt: w.endsAt, status: w.status, today: todayUtc, dates: w.dates },
    prizeG: CONTEST_PRIZE_G,
    prizeRanks: PRIZE_RANKS,
    entered: rows.length,
    qualified: qualifiers.length,
    // What a prize takes (see contestRules.ts). The invite part is 0 while referrals are off.
    need,
    rows: rows.filter(near).map((r) => ({ you: r.userId === user.id, name: r.name, avatarUrl: r.avatarUrl, course: r.course, points: r.points, qualified: r.qualified, rank: r.rank, prize: r.prize })),
    me: {
      verified: meVerified, points: points.get(user.id) ?? 0, progress: mineProgress, qualified: mine?.qualified ?? false, rank: mine?.rank ?? null, prize: mine?.prize ?? null,
      advice,
    },
  };
}
