import { db } from "../db";
import { publicClient } from "../identity";
import { FLOW_COUNCIL, FLOW_RECIPIENT } from "../flowClaim";
import { DEFAULT_GOAL, buildPartnerStats, parseAgents, type PartnerStats } from "../partner";

const TTL_MS = 5 * 60_000;
const CHUNK = 150;
const DAY_MS = 86_400_000;
let cache: { at: number; key: string; body: PartnerStats } | null = null;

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

/** Everyone who signed up with one of the partner's agents' codes, with how far each has got. Cached for a few minutes so the public page stays cheap. */
export async function loadBlocstreet(): Promise<PartnerStats> {
  const names = parseAgents(process.env.BLOCSTREET_AGENTS);
  const key = names.join(",");
  if (cache && cache.key === key && Date.now() - cache.at < TTL_MS) return cache.body;
  const goal = Number(process.env.BLOCSTREET_GOAL) > 0 ? Number(process.env.BLOCSTREET_GOAL) : DEFAULT_GOAL;

  const agents = names.length ? await db.user.findMany({ where: { username: { in: names } }, select: { id: true, username: true } }) : [];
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
  if (votesRead) cache = { at: Date.now(), key, body };
  return body;
}

/** Public, no sign-in. Usernames and step ticks only. */
export async function GET() {
  try {
    return Response.json(await loadBlocstreet(), { headers: { "cache-control": "public, max-age=60" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Something went wrong on our side. Try again in a moment." }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}
