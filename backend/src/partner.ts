import { countedSeconds } from "./learningTime";

/**
 * The numbers behind the partner dashboards (Blocstreet). A person counts when they signed up with one of the partner's agents' codes. They are "fully
 * done" once they have verified with GoodDollar, claimed G$ UBI, passed a lesson and voted for LearnIt. This file only turns rows into numbers; the
 * reading is in handlers/partnerBlocstreet.ts. An agent here is `{ id, username }` where `id` is the agent record and `username` is their code.
 * People are shown by username and step ticks only, never a wallet, an email or a flag.
 */
const DAY_MS = 86_400_000;
/** How many days the charts look back. */
export const SERIES_DAYS = 30;

/** The last `n` UTC days as YYYY-MM-DD, oldest first, ending today. */
export function dayKeys(now: number, n: number = SERIES_DAYS): string[] {
  return Array.from({ length: n }, (_, k) => new Date(now - (n - 1 - k) * DAY_MS).toISOString().slice(0, 10));
}

/** Usernames of the partner's agents, from a comma separated setting. Blank and repeated entries are dropped. */
export function parseAgents(raw: string | undefined): string[] {
  return [...new Set((raw ?? "").split(",").map((s) => s.trim().toLowerCase().replace(/^@/, "")).filter(Boolean))];
}

/** `agent` is the agent who brought them in, `joined` when they signed up. Both public on purpose: the members page already shows join dates. */
export type PartnerPerson = { username: string; agent: string; joined: string; verified: boolean; claimed: boolean; lesson: boolean; voted: boolean; lastActive: string | null };

export type PartnerStats = {
  generatedAt: string;
  /** When the first person signed up through an agent, or null before anyone has. */
  since: string | null;
  day: number;
  brought: number;
  /** Signed up in the last 7 days. */
  broughtWeek: number;
  fullyDone: number;
  /** People by how many of the four steps they have done: index 0 is none (signed up only), index 4 is fully done. Always adds up to `brought`. */
  stages: [number, number, number, number, number];
  funnel: { signedUp: number; verified: number; claimed: number; lesson: number; voted: number };
  engagement: { activeWeek: number; activePrevWeek: number; lessonsPassed: number; cameBackPct: number | null; hoursWeek: number; hoursPrevWeek: number };
  agents: { username: string; brought: number; fullyDone: number }[];
  /** Signups per UTC day for the last SERIES_DAYS days, oldest first, with zeros filled in. */
  daily: { date: string; signups: number }[];
  people: PartnerPerson[];
};

export type PartnerInput = {
  agents: { id: string; username: string }[];
  referrals: { userId: string; referrerId: string; createdAt: Date }[];
  users: { id: string; username: string | null; verifiedUntil: Date | null; createdAt: Date }[];
  claimed: Set<string>;
  passed: Map<string, number>;
  lastAttempt: Map<string, Date>;
  /** Attempts from the last 14 days, for the week against week numbers. */
  recent: { userId: string; createdAt: Date; durationS: number }[];
  voted: Set<string>;
};

/** A claim needs verification, so a claim also shows the person is verified (covers an expired or unsynced verifiedUntil). Same rule as referrals.ts. */
const isVerified = (u: { verifiedUntil: Date | null }, claimed: boolean, now: number) => claimed || (!!u.verifiedUntil && u.verifiedUntil.getTime() > now);

export function buildPartnerStats(i: PartnerInput, now = Date.now()): PartnerStats {
  const agentName = new Map(i.agents.map((a) => [a.id, a.username]));
  const byUser = new Map(i.users.map((u) => [u.id, u]));
  // One row per person, credited to the first agent that referred them.
  const credited = new Map<string, string>();
  for (const r of i.referrals) if (agentName.has(r.referrerId) && byUser.has(r.userId) && !credited.has(r.userId)) credited.set(r.userId, r.referrerId);
  const ids = [...credited.keys()];

  const week = 7 * DAY_MS;
  const inWeek = (t: Date) => now - t.getTime() < week;
  const inPrev = (t: Date) => now - t.getTime() >= week && now - t.getTime() < 2 * week;
  const mine = new Set(ids);
  const recent = i.recent.filter((a) => mine.has(a.userId));
  const active = (pred: (t: Date) => boolean) => new Set(recent.filter((a) => pred(a.createdAt)).map((a) => a.userId)).size;
  const hours = (pred: (t: Date) => boolean) => Math.round(recent.filter((a) => pred(a.createdAt)).reduce((s, a) => s + countedSeconds(a.durationS), 0) / 360) / 10;

  const funnel = { signedUp: ids.length, verified: 0, claimed: 0, lesson: 0, voted: 0 };
  const perAgent = new Map(i.agents.map((a) => [a.id, { username: a.username, brought: 0, fullyDone: 0 }]));
  const people: (PartnerPerson & { at: number })[] = [];
  let fullyDone = 0, lessonsPassed = 0, eligible = 0, cameBack = 0, broughtWeek = 0;
  const stages: PartnerStats["stages"] = [0, 0, 0, 0, 0];

  for (const id of ids) {
    const u = byUser.get(id)!;
    const claimed = i.claimed.has(id);
    const verified = isVerified(u, claimed, now);
    const passed = i.passed.get(id) ?? 0;
    const lesson = passed > 0;
    const voted = i.voted.has(id);
    const done = verified && claimed && lesson && voted;
    const last = i.lastAttempt.get(id) ?? null;
    if (verified) funnel.verified++;
    if (claimed) funnel.claimed++;
    if (lesson) funnel.lesson++;
    if (voted) funnel.voted++;
    if (done) fullyDone++;
    stages[[verified, claimed, lesson, voted].filter(Boolean).length]++;
    if (inWeek(u.createdAt)) broughtWeek++;
    lessonsPassed += passed;
    if (now - u.createdAt.getTime() >= week) { eligible++; if (last && last.getTime() - u.createdAt.getTime() >= week) cameBack++; }
    const a = perAgent.get(credited.get(id)!)!;
    a.brought++;
    if (done) a.fullyDone++;
    if (u.username) people.push({ username: u.username, agent: a.username, joined: u.createdAt.toISOString(), verified, claimed, lesson, voted, lastActive: last ? last.toISOString() : null, at: u.createdAt.getTime() });
  }

  const signupDay = new Map<string, number>();
  for (const r of i.referrals) if (credited.get(r.userId) === r.referrerId) { const d = r.createdAt.toISOString().slice(0, 10); signupDay.set(d, (signupDay.get(d) ?? 0) + 1); }

  const first = i.referrals.filter((r) => credited.get(r.userId) === r.referrerId).reduce<number | null>((m, r) => (m === null || r.createdAt.getTime() < m ? r.createdAt.getTime() : m), null);
  return {
    generatedAt: new Date(now).toISOString(),
    since: first === null ? null : new Date(first).toISOString(),
    day: first === null ? 1 : Math.floor((now - first) / DAY_MS) + 1,
    brought: ids.length,
    broughtWeek,
    fullyDone,
    stages,
    funnel,
    engagement: {
      activeWeek: active(inWeek), activePrevWeek: active(inPrev), lessonsPassed,
      cameBackPct: eligible ? Math.round((cameBack / eligible) * 100) : null,
      hoursWeek: hours(inWeek), hoursPrevWeek: hours(inPrev),
    },
    agents: [...perAgent.values()].sort((a, b) => a.username.localeCompare(b.username)),
    daily: dayKeys(now).map((date) => ({ date, signups: signupDay.get(date) ?? 0 })),
    people: people.sort((a, b) => b.at - a.at).map(({ at: _at, ...p }) => p),
  };
}
