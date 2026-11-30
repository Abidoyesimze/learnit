import type { Metadata } from "next";
import { ButtonLink, PageHeader } from "@/components/ui";
import { CLAIM_POINTS, REFERRAL_POINTS } from "@learnit/backend/boardPoints";
import { CONTEST_PRIZE_G, MIN_CLAIM_DAYS, MIN_DAYS, MIN_REFERRALS, PRIZE_RANKS, contestWindow, prizeAmounts, utcDay } from "@learnit/backend/contestRules";
import { POINTS_PER_LESSON, pointsFor } from "@learnit/backend/points";

const gd = (n: number) => `${n.toLocaleString("en")} G$`;

// The app draws its pages in the browser, so the text of this page is not in the HTML a link preview reads. The title and description are, so the preview
// card for a shared link says what the contest asks for and what it pays.
const SHARE_TITLE = "How the LearnIt contest works";
const SHARE_TEXT = `To win, do a lesson on at least ${MIN_DAYS} days, claim your daily UBI on at least ${MIN_CLAIM_DAYS} days and invite at least ${MIN_REFERRALS} friend. The top ${PRIZE_RANKS} who qualify share ${gd(CONTEST_PRIZE_G)}.`;
export const metadata: Metadata = { title: SHARE_TITLE, description: SHARE_TEXT, openGraph: { title: SHARE_TITLE, description: SHARE_TEXT } };
// The dates come from the schedule and the invite step depends on a setting, so this is worked out on each visit and not at build time.
export const dynamic = "force-dynamic";
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4] ?? "th"}`;

/** Questions in one lesson. The examples below use it; update them if lessons get longer. */
const LESSON_QUESTIONS = 6;
const example = (right: number) => `${right} of ${LESSON_QUESTIONS} right: ${pointsFor("lesson", right / LESSON_QUESTIONS)} point${pointsFor("lesson", right / LESSON_QUESTIONS) === 1 ? "" : "s"}`;

/** The public rules of the contest. No sign-in, so it can be linked from emails and posts. Every number comes from the same constants the scoring uses. */
export default function ContestRulesPage() {
  const w = contestWindow(utcDay(new Date()));
  const referralsOn = process.env.NEXT_PUBLIC_REFERRALS_ENABLED === "true";
  const prizes = prizeAmounts(CONTEST_PRIZE_G);
  const headline = w.status === "ended"
    ? `The last contest ran from ${day(w.start)} to ${day(w.end)}.`
    : `${day(w.start)} to ${day(w.end)}. The top ${PRIZE_RANKS} who qualify share ${gd(CONTEST_PRIZE_G)}.`;
  const box = "mt-6 rounded-card border border-line bg-surface p-5";
  const h2 = "text-lg font-semibold tracking-[-0.01em] text-ink";
  const row = "flex items-baseline justify-between gap-4 py-2.5 text-[15px]";

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <PageHeader eyebrow="Contest" title="How the contest works" description={headline} />

      <section className={box} aria-labelledby="win">
        <h2 id="win" className={h2}>To win, do all three</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed text-ink-2">
          <li>Do a lesson on at least {MIN_DAYS} days.</li>
          <li>Claim your daily UBI on at least {MIN_CLAIM_DAYS} days.</li>
          {referralsOn && <li>Invite at least {MIN_REFERRALS} friend who verifies, claims and takes a lesson.</li>}
        </ol>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">You also need to be verified on GoodDollar. Everyone who takes a lesson gets points and a place on the leaderboard.</p>
      </section>

      <section className={box} aria-labelledby="points">
        <h2 id="points" className={h2}>How points work</h2>
        <dl className="mt-2 divide-y divide-line">
          <div className={row}><dt className="text-ink">Lesson</dt><dd className="tabular text-right font-semibold text-ink">Up to {POINTS_PER_LESSON} points</dd></div>
          <div className={row}><dt className="text-ink">Daily UBI claim</dt><dd className="tabular text-right font-semibold text-ink">{CLAIM_POINTS} point a day</dd></div>
          {referralsOn && <div className={row}><dt className="text-ink">Friend who counts</dt><dd className="tabular text-right font-semibold text-ink">{REFERRAL_POINTS} points each</dd></div>}
        </dl>
        <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-muted">
          <li>A lesson is {POINTS_PER_LESSON} times your accuracy, rounded, and at least 1. Each lesson counts once, at your best score.</li>
          <li>A lesson has {LESSON_QUESTIONS} questions. {example(LESSON_QUESTIONS)}. {example(4)}. {example(1)}.</li>
          {referralsOn && <li>A friend counts once they have verified on GoodDollar, claimed their G$ and taken a lesson. There is no limit on how many friends earn you points.</li>}
        </ul>
      </section>

      <section className={box} aria-labelledby="winners">
        <h2 id="winners" className={h2}>How winners are chosen</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-ink-2">
          <li>Only GoodDollar-verified learners can win.</li>
          <li>Everyone who qualifies is ranked by points. If points are equal, more lesson days wins.</li>
          <li>The top {PRIZE_RANKS} share {gd(CONTEST_PRIZE_G)}, as below. Prizes are paid after the contest ends.</li>
        </ul>
        <dl className="mt-3 divide-y divide-line text-[15px]">
          {prizes.map((amount, i) => (
            <div key={i} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-ink-2">{ordinal(i + 1)}</dt><dd className="tabular font-semibold text-ink">{gd(amount)}</dd></div>
          ))}
        </dl>
      </section>

      <div className="mt-8">
        <ButtonLink href="/leaderboard" size="lg" block>See the leaderboard</ButtonLink>
      </div>
    </main>
  );
}
