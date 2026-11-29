/**
 * The biweekly contest rules, kept free of the database so they are easy to test.
 * A contest is 14 days. It runs only on the start dates in CONTEST_STARTS, so there can be a gap before the next one. Only GoodDollar-verified people can win, and anyone can join on any day. To win you need lessons on
 * 7 days, G$ claims on 3 days and 1 counted invite (see Needs below). The top 10 people who qualify share the prize pool.
 */
export const CONTEST_DAYS = 14;
export const PRIZE_RANKS = 10;
/** Each rank's share of the pool, in percent. Rank 1 first. Adds up to 100. CONTEST_SHARES overrides it, as comma-separated numbers. */
export const DEFAULT_SHARES = [25, 18, 14, 11, 9, 7, 6, 5, 3, 2];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * The days contests start, as YYYY-MM-DD (UTC), earliest first. A contest does not have to start when the last one ends: add a date to CONTEST_STARTS
 * (comma-separated) whenever you want the next one, and nothing runs in between. A date that is not real, or falls inside the 14 days of the contest
 * before it, is left out. CONTEST_START (one date) still works.
 */
export function contestStarts(raw = process.env.CONTEST_STARTS || process.env.CONTEST_START || "2026-11-30"): string[] {
  const out: string[] = [];
  const dates = raw.split(",").map((s) => s.trim()).filter((s) => DATE_RE.test(s) && !Number.isNaN(ms(s))).sort();
  for (const d of dates) if (!out.length || ms(d) - ms(out[out.length - 1]) >= CONTEST_DAYS * DAY_MS) out.push(d);
  return out.length ? out : ["2026-11-30"];
}
/** The total G$ to share, per contest. 0 until it is set. */
export const contestPoolG = () => { const n = Number(process.env.CONTEST_POOL_G); return Number.isFinite(n) && n > 0 ? n : 0; };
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
  dates: string[];        // all 14 days
  status: "upcoming" | "live" | "ended";
  endsAt: string;         // the instant the last day is over, UTC
};

function buildWindow(start: string, index: number, status: ContestWindow["status"]): ContestWindow {
  const dates = Array.from({ length: CONTEST_DAYS }, (_, i) => addDays(start, i));
  return { index, start, end: dates[CONTEST_DAYS - 1], dates, status, endsAt: new Date(ms(addDays(start, CONTEST_DAYS))).toISOString() };
}

/**
 * Where `today` (YYYY-MM-DD, UTC) stands in the schedule: the contest that is on ("live"), else the next one to come ("upcoming"), else the last one
 * that was scheduled ("ended"). In a gap between two contests it is the next one, so the app can say when it starts.
 */
export function contestWindow(today: string, starts = contestStarts()): ContestWindow {
  const live = starts.findIndex((s) => s <= today && today <= addDays(s, CONTEST_DAYS - 1));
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
  const i = starts.map((s) => addDays(s, CONTEST_DAYS - 1)).reduce((best, end, k) => (end < today ? k : best), -1);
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
