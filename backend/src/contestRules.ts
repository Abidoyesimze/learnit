/**
 * The biweekly contest rules, kept free of the database so they are easy to test.
 * A contest is 14 days. It runs only on the start dates in CONTEST_STARTS, so there can be a gap before the next one. Only GoodDollar-verified people can win, and anyone can join on any day. To win you need lessons on
 * 7 days, G$ claims on 3 days and 1 counted invite (see Needs below). The top 10 people who qualify share the prize pool.
 */
export const CONTEST_DAYS = 14;
export const PRIZE_RANKS = 10;
/** Each rank's share of the pool, in percent. Rank 1 first. Adds up to 100. CONTEST_SHARES overrides it, as comma-separated numbers. */
export const DEFAULT_SHARES = [15, 13, 12, 11, 10, 9, 8, 8, 7, 7];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Extra days added to one contest, by its start date, on top of CONTEST_DAYS. The first contest (30 Nov) was extended by a week on 14 Dec 2026, so it
 * ends on 20 Dec. Override with CONTEST_EXTRA_DAYS="2026-11-30:7,2027-01-11:3" (an empty value means no extensions).
 */
const DEFAULT_EXTRA_DAYS = "2026-11-30:7";
export function contestExtras(raw = process.env.CONTEST_EXTRA_DAYS ?? DEFAULT_EXTRA_DAYS): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of raw.split(",")) {
    const [d, n] = part.split(":").map((x) => x.trim());
    const days = Number(n);
    if (DATE_RE.test(d ?? "") && Number.isInteger(days) && days > 0 && days <= 60) out[d] = days;
  }
  return out;
}
/** How many days the contest that begins on `start` runs. */
export const contestLength = (start: string) => CONTEST_DAYS + (contestExtras()[start] ?? 0);
/**
 * The days contests start, as YYYY-MM-DD (UTC), earliest first. A contest does not have to start when the last one ends: add a date to CONTEST_STARTS
 * (comma-separated) whenever you want the next one, and nothing runs in between. A date that is not real, or falls inside the 14 days of the contest
 * before it, is left out. CONTEST_START (one date) still works.
 */
export function contestStarts(raw = process.env.CONTEST_STARTS || process.env.CONTEST_START || "2026-11-30"): string[] {
  const out: string[] = [];
  const dates = raw.split(",").map((s) => s.trim()).filter((s) => DATE_RE.test(s) && !Number.isNaN(ms(s))).sort();
  for (const d of dates) if (!out.length || ms(d) - ms(out[out.length - 1]) >= contestLength(out[out.length - 1]) * DAY_MS) out.push(d);
  return out.length ? out : ["2026-11-30"];
}
export const contestShares = () => {
  const raw = (process.env.CONTEST_SHARES ?? "").split(",").map((x) => Number(x.trim())).filter((x) => Number.isFinite(x) && x > 0);
  return raw.length === PRIZE_RANKS ? raw : DEFAULT_SHARES;
};

const DAY_MS = 86400_000;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number) => new Date(ms(d) + n * DAY_MS).toISOString().slice(0, 10);
export const utcDay = (now: Date) => now.toISOString().slice(0, 10);

export type ContestWindow = {
  index: number;
  start: string;          // first day
  end: string;            // last day, inclusive
  dates: string[];        // every day of the contest (14, plus any extension)
  status: "upcoming" | "live" | "ended";
  endsAt: string;         // the instant the last day is over, UTC
};

function buildWindow(start: string, index: number, status: ContestWindow["status"]): ContestWindow {
  const len = contestLength(start);
  const dates = Array.from({ length: len }, (_, i) => addDays(start, i));
  return { index, start, end: dates[len - 1], dates, status, endsAt: new Date(ms(addDays(start, len))).toISOString() };
}

/**
 * Where `today` (YYYY-MM-DD, UTC) stands in the schedule: the contest that is on ("live"), else the next one to come ("upcoming"), else the last one
 * that was scheduled ("ended"). In a gap between two contests it is the next one, so the app can say when it starts.
 */
export function contestWindow(today: string, starts = contestStarts()): ContestWindow {
  const live = starts.findIndex((s) => s <= today && today <= addDays(s, contestLength(s) - 1));
  if (live > -1) return buildWindow(starts[live], live, "live");
  const next = starts.findIndex((s) => s > today);
  if (next > -1) return buildWindow(starts[next], next, "upcoming");
  return buildWindow(starts[starts.length - 1], starts.length - 1, "ended");
}

/** The scheduled contest that begins on `start`, or null if no contest starts that day. */
export function windowStarting(start: string, today: string, starts = contestStarts()): ContestWindow | null {
  const i = starts.indexOf(start);
  if (i < 0) return null;
  const w = buildWindow(start, i, "live");
  return { ...w, status: today > w.end ? "ended" : today >= w.start ? "live" : "upcoming" };
}

/** The most recent scheduled contest whose last day has passed, or null if none has finished yet. */
export function lastEndedWindow(today: string, starts = contestStarts()): ContestWindow | null {
  const i = starts.map((s) => addDays(s, contestLength(s) - 1)).reduce((best, end, k) => (end < today ? k : best), -1);
  return i < 0 ? null : buildWindow(starts[i], i, "ended");
}

/**
 * What a person needs to be eligible for a prize. Everyone with points is on the board, but the prize takes both learning and inviting, so nobody wins
 * by lessons alone or by invites alone:
 * - lesson days: a lesson or checkpoint passed on at least MIN_DAYS of the 14 days (not necessarily in a row).
 * - claim days: a daily G$ claim on at least MIN_CLAIM_DAYS days.
 * - referrals: at least MIN_REFERRALS counted invites made during the contest. Waived while referrals are switched off, so a prize can still be won.
 */
export const MIN_DAYS = 7;
export const MIN_CLAIM_DAYS = 3;
export const MIN_REFERRALS = 1;

export type Needs = { days: number; claimDays: number; referrals: number };
export const needs = (referralsOn: boolean): Needs => ({ days: MIN_DAYS, claimDays: MIN_CLAIM_DAYS, referrals: referralsOn ? MIN_REFERRALS : 0 });

export type Progress = { days: number; claimDays: number; referrals: number };
/** True once a person has done everything a prize needs. */
export const qualified = (p: Progress, need: Needs) => p.days >= need.days && p.claimDays >= need.claimDays && p.referrals >= need.referrals;

/**
 * The prize is a fixed 400,000 G$, shared by the top 10 who qualify. That is about $50: the G$ price was about $0.000125 on 30 Nov 2026, or roughly 8,000 G$
 * to the dollar. It is set here and not in an environment setting, so the page, the email and the payout script cannot disagree. The price moves, so
 * 400,000 G$ will not stay exactly $50. To change it, change it here, and update the email and the flyer.
 */
export const CONTEST_PRIZE_G = 400_000;

export type Cta = "verify" | "lesson" | "claim" | "invite";
export type Advice = { kind: "next" | "qualified" | "out"; text: string; cta: Cta | null };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4] ?? "th"}`;
const joinList = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

export type AdviceInput = {
  verified: boolean;
  progress: Progress;
  need: Needs;
  daysLeft: number;                                   // days left in the contest, counting today
  todayLesson: boolean;                               // already passed a lesson today
  todayClaim: boolean;                                // already made today's G$ claim
  qualified: boolean;
  prizeRank: number | null;                           // place among the people who qualify
  points: number;
  ahead: { name: string; points: number } | null;     // the qualifier just above
  behind: { points: number } | null;                  // the qualifier just below
};

/**
 * The one thing to tell a person about their own contest: what to do next, how they stand once they qualify, or that a prize is out of reach.
 * It picks the requirement with the least room to spare. A friend needs about 2 days (they join, claim, take a lesson), so an invite is judged on that.
 */
export function adviceFor(i: AdviceInput): Advice {
  if (!i.verified) return { kind: "next", text: "Verify to enter. Only verified people can win.", cta: "verify" };
  if (i.qualified) {
    if (i.prizeRank === 1) return { kind: "qualified", text: i.behind ? `You lead the qualifiers by ${plural(i.points - i.behind.points, "point")}.` : "You are the only one who qualifies so far.", cta: null };
    const gap = i.ahead ? i.ahead.points - i.points + 1 : 0;
    const text = !i.ahead ? "You qualify."
      : (i.prizeRank ?? 99) <= PRIZE_RANKS ? `${plural(gap, "point")} to pass ${i.ahead.name}, the next qualifier ahead.`
      : `You qualify, but you are ${ordinal(i.prizeRank ?? 0)} of those who do. Pass ${i.ahead.name} (${plural(gap, "point")}) to reach the prize places.`;
    return { kind: "qualified", text, cta: null };
  }
  const left = i.daysLeft, p = i.progress, n = i.need;
  const needD = Math.max(0, n.days - p.days), needC = Math.max(0, n.claimDays - p.claimDays), needI = Math.max(0, n.referrals - p.referrals);
  const reachable = needD <= left && needC <= left && (needI === 0 || left >= 2);
  if (!reachable) return { kind: "out", text: "Your points still count on Overall, and the next contest starts fresh.", cta: null };
  const options: { id: Cta; slack: number; order: number }[] = [];
  if (needD) options.push({ id: "lesson", slack: left - needD, order: 0 });
  if (needI) options.push({ id: "invite", slack: left - 2, order: 1 });
  if (needC) options.push({ id: "claim", slack: left - needC, order: 2 });
  options.sort((a, b) => a.slack - b.slack || a.order - b.order);
  const top = options[0].id;
  if (top === "lesson") return { kind: "next", cta: i.todayLesson ? null : "lesson", text: i.todayLesson ? `Come back tomorrow for a lesson. You need ${plural(needD, "more lesson day")}.` : `Do a lesson today. You need ${plural(needD, "more lesson day")} and have ${plural(left, "day")} left.` };
  if (top === "claim") return { kind: "next", cta: i.todayClaim ? null : "claim", text: i.todayClaim ? `Claim your daily UBI again tomorrow. You need ${plural(needC, "more claim day")}.` : `Claim your daily UBI today. You need ${plural(needC, "more claim day")}.` };
  return { kind: "next", cta: "invite", text: `Invite a friend: they need to verify, claim and take a lesson. ${plural(left, "day")} left.` };
}

export type Entry = { userId: string; points: number; days: number; qualified: boolean };

/**
 * Ranks everyone by points, then by days with a lesson, then by id so the order never flips between loads. `rank` is the place on the board, for
 * everyone. `prizeRank` is the place among the people who qualify, and the prize goes by that: first qualifier is 1, and so on. Others have none.
 */
export function rankContest<T extends Entry>(entries: T[]): (T & { rank: number; prizeRank: number | null })[] {
  const order = (a: T, b: T) => b.points - a.points || b.days - a.days || (a.userId < b.userId ? -1 : 1);
  let place = 0;
  return [...entries].sort(order).map((e, i) => ({ ...e, rank: i + 1, prizeRank: e.qualified ? ++place : null }));
}

/** G$ for each of the top ranks, rank 1 first, from the pool and the shares. Rounded down to 2 decimals, so the total never goes over the pool. */
export function prizeAmounts(poolG: number, shares = contestShares()): number[] {
  const total = shares.reduce((s, x) => s + x, 0) || 1;
  return shares.map((s) => Math.floor((poolG * s * 100) / total) / 100);
}
