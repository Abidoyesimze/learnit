import { db } from "../db";
import { publicClient } from "../identity";
import { FLOW_COUNCIL, FLOW_RECIPIENT } from "../flowClaim";
import { DEFAULT_GOAL, SERIES_DAYS, buildPartnerStats, dayKeys, type PartnerStats } from "../partner";
import { partnerFail, requirePartner } from "../partnerAuth";
import { buildBoard, mergeSeries, sortBoard, type LogTotals } from "../partnerRoles";

const TTL_MS = 5 * 60_000;
const CHUNK = 150;
const DAY_MS = 86_400_000;
const cache = new Map<string, { at: number; body: PartnerStats }>();

const getVotesAbi = [{ type: "function", name: "getVotes", stateMutability: "view", inputs: [{ name: "_account", type: "address" }], outputs: [{ name: "", type: "tuple[]", components: [{ name: "recipient", type: "address" }, { name: "amount", type: "uint96" }] }] }] as const;

/** Wallets that have put votes behind LearnIt in the Flow Council. A few multicalls for everyone, never one call per person. */
async function votersFor(wallets: Map<string, string>): Promise<Set<string>> {
  const voted = new Set<string>();
  const entries = [...wallets];
  for (let n = 0; n < entries.length; n += CHUNK) {
    const part = entries.slice(n, n + CHUNK);
    const res = await publicClient.multicall({
      allowFailure: true,
      contracts: part.map(([, w]) => ({ address: FLOW_COUNCIL as `0x${string}`, abi: getVotesAbi, functionName: "getVotes" as const, args: [w as `0x${string}`] as const })),
    });
    res.forEach((r, k) => {
      if (r.status === "success" && r.result.some((v) => v.recipient.toLowerCase() === FLOW_RECIPIENT && v.amount > 0n)) voted.add(part[k][0]);
    });
  }
  return voted;
}

/**
 * Everyone who signed up with the given agents' codes, with how far each has got. The agents are given as user ids: all of the lead's agents, or just one
 * for an agent's own view. Cached a few minutes per set of agents, so the page stays cheap.
 */
export async function loadBlocstreet(agentUserIds: string[]): Promise<PartnerStats> {
  const key = [...agentUserIds].sort().join(",");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.body;
  const goal = Number(process.env.BLOCSTREET_GOAL) > 0 ? Number(process.env.BLOCSTREET_GOAL) : DEFAULT_GOAL;

  const agents = agentUserIds.length ? await db.user.findMany({ where: { id: { in: agentUserIds }, username: { not: null } }, select: { id: true, username: true } }) : [];
  const referrals = agents.length ? await db.referral.findMany({ where: { referrerId: { in: agents.map((a) => a.id) } }, select: { userId: true, referrerId: true, createdAt: true } }) : [];
  const ids = [...new Set(referrals.map((r) => r.userId))];
  const since = new Date(Date.now() - 14 * DAY_MS);

  const [users, claims, passes, lasts, recent] = await Promise.all([
    ids.length ? db.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true, wallet: true, verifiedUntil: true, createdAt: true } }) : [],
    ids.length ? db.ubiClaim.groupBy({ by: ["userId"], where: { userId: { in: ids } } }) : [],
    ids.length ? db.lessonAttempt.groupBy({ by: ["userId"], where: { userId: { in: ids }, passed: true }, _count: { _all: true } }) : [],
    ids.length ? db.lessonAttempt.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { createdAt: true } }) : [],
    ids.length ? db.lessonAttempt.findMany({ where: { userId: { in: ids }, createdAt: { gte: since } }, select: { userId: true, createdAt: true, durationS: true } }) : [],
  ]);

  // A read that fails leaves everyone as "not voted" for now, and is not cached, so the next visit tries again.
  let voted = new Set<string>(), votesRead = true;
  try { voted = await votersFor(new Map(users.map((u) => [u.id, u.wallet]))); } catch (e) { console.error("partner vote read failed", e); votesRead = false; }

  const body = buildPartnerStats({
    agents: agents.filter((a): a is { id: string; username: string } => !!a.username),
    referrals: referrals.flatMap((r) => (r.referrerId ? [{ userId: r.userId, referrerId: r.referrerId, createdAt: r.createdAt }] : [])), users,
    claimed: new Set(claims.map((c) => c.userId)),
    passed: new Map(passes.map((p) => [p.userId, p._count._all])),
    lastAttempt: new Map(lasts.flatMap((l) => (l._max.createdAt ? [[l.userId, l._max.createdAt] as const] : []))),
    recent, voted, goal,
  });
  if (votesRead) cache.set(key, { at: Date.now(), body });
  return body;
}

/**
 * The dashboard's data, shaped by who is asking. The lead gets every agent, the board and everyone's recent notes. An agent gets only the people they
 * brought in, their own numbers and their own log. Nothing here is public: it needs a Privy sign-in and a place on the team.
 */
export async function GET(req: Request) {
  try {
    const s = await requirePartner(req);
    const noStore = { "cache-control": "private, no-store" };
    const since = dayKeys(Date.now(), SERIES_DAYS)[0];
    const talksByDay = async (agentIds: string[]) => {
      const rows = await db.agentLog.groupBy({ by: ["day"], where: { agentId: { in: agentIds }, kind: "talk", day: { gte: since } }, _sum: { count: true } });
      return new Map(rows.map((r) => [r.day, r._sum.count ?? 0]));
    };
    if (s.role === "agent") {
      const [stats, logs, talks, byDay] = await Promise.all([
        loadBlocstreet(s.agent.userId ? [s.agent.userId] : []),
        db.agentLog.findMany({ where: { agentId: s.agent.id }, orderBy: { createdAt: "desc" }, take: 200 }),
        db.agentLog.aggregate({ where: { agentId: s.agent.id, kind: "talk" }, _sum: { count: true } }),
        talksByDay([s.agent.id]),
      ]);
      return Response.json({
        role: "agent", me: { id: s.agent.id, name: s.agent.name, code: s.user.username, talks: talks._sum.count ?? 0 },
        stats, series: mergeSeries(stats.daily, byDay),
        logs: logs.map((l) => ({ id: l.id, kind: l.kind, count: l.count, text: l.text, day: l.day, createdAt: l.createdAt.toISOString() })),
      }, { headers: noStore });
    }

    const agents = await db.partnerAgent.findMany({ where: { partner: "blocstreet" }, orderBy: { createdAt: "asc" } });
    const linked = agents.filter((a) => a.active && a.userId).map((a) => a.userId as string);
    const everLinked = agents.flatMap((a) => (a.userId ? [a.userId] : []));
    const ids = agents.map((a) => a.id);
    const [stats, users, talkRows, lastRows, noteRows, byDay] = await Promise.all([
      loadBlocstreet(linked),
      everLinked.length ? db.user.findMany({ where: { id: { in: everLinked } }, select: { id: true, username: true } }) : [],
      ids.length ? db.agentLog.groupBy({ by: ["agentId"], where: { agentId: { in: ids }, kind: "talk" }, _sum: { count: true } }) : [],
      ids.length ? db.agentLog.groupBy({ by: ["agentId"], where: { agentId: { in: ids } }, _max: { createdAt: true } }) : [],
      ids.length ? db.agentLog.findMany({ where: { agentId: { in: ids }, kind: "note" }, orderBy: { createdAt: "desc" }, take: 50 }) : [],
      ids.length ? talksByDay(ids) : new Map<string, number>(),
    ]);
    const totals = new Map<string, LogTotals>(ids.map((id) => [id, { talks: talkRows.find((r) => r.agentId === id)?._sum.count ?? 0, lastLogAt: lastRows.find((r) => r.agentId === id)?._max.createdAt ?? null }]));
    const names = new Map(users.map((u) => [u.id, u.username]));
    const byName = new Map(stats.agents.map((a) => [a.username, a]));
    const signups = new Map(agents.flatMap((a) => { const un = a.userId ? names.get(a.userId) : null; const r = un ? byName.get(un) : null; return a.userId && r ? [[a.userId, { brought: r.brought, fullyDone: r.fullyDone }] as const] : []; }));
    const board = sortBoard(buildBoard(agents, names, signups, totals), "name");
    const agentName = new Map(agents.map((a) => [a.id, a.name]));
    return Response.json({
      role: "lead", stats, board, series: mergeSeries(stats.daily, byDay),
      talks: board.reduce((t, a) => t + a.talks, 0),
      notes: noteRows.map((l) => ({ id: l.id, agent: agentName.get(l.agentId) ?? "", text: l.text, day: l.day, createdAt: l.createdAt.toISOString() })),
    }, { headers: noStore });
  } catch (e) {
    return partnerFail(e);
  }
}
