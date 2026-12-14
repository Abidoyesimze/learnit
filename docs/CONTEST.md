# Biweekly contest

How the contest works and how it is calculated. The rules live in `backend/src/contestRules.ts` and `backend/src/contest.ts`; change them there and update this page.

## The rules today

- **Two weeks, on the dates you set.** A contest is 14 days, plus any extension set in `CONTEST_EXTRA_DAYS` (the first one was extended by a week on 14 Dec 2026). It runs only on the start dates in `CONTEST_STARTS`. A contest does not start when the last one ends: add the next date when you want it, and nothing runs in between. In a gap the app shows when the next one starts, and after the last scheduled one it says the contest has ended.
- **Everyone with points is on the board.** Only people with a valid GoodDollar verification (or a daily claim, which needs one) are listed, and only they can win. Unverified people see a prompt to verify.
- **A prize takes both learning and inviting.** To be eligible you need all three: a lesson or checkpoint passed on at least **7 of the 14 days** (not in a row), a daily G$ claim on at least **3 days**, and at least **1 counted invite** made during the contest. Nobody wins by lessons alone or invites alone. While referrals are switched off the invite is waived. Everyone still gets points and a place on the board.
- **Top 10 who qualify share the pool.** The ten highest-ranked people who qualify win a share of the pool. Shares, rank 1 first: 15, 13, 12, 11, 10, 9, 8, 8, 7, 7 percent, so first place gets 60,000 G$ and tenth gets 28,000 G$.
- **Leaderboard tabs:** "Two weeks" is this contest. "Overall" is the all-time board. The weekly group league is gone: its payout and its midweek nudge no longer run.

## How it is calculated

- **Points** are `lessons + claims + referrals`, the same formula on this board and on Overall (`backend/src/boardPoints.ts`). Inside the contest only the 14 days count; Overall counts everything.
  - **Lessons:** each lesson counts once, at its best score: up to 5 points, scaled by accuracy (5 times your accuracy, rounded), never below 1. Checkpoints are not scored (a checkpoint still counts as a day with a lesson).
  - **Claims:** 1 point for each day with a daily G$ claim (a UTC day).
  - **Referrals:** 8 points for each invited person who counts, with no limit on how many. A person counts once they are verified, have made a G$ claim and have passed a lesson. In a contest, only people invited during the contest count. The inviter's account must also be older than the invited person's, so friends cannot swap invites or form a ring. Nothing is added while referrals are switched off.
  - Only people who passed a lesson are on a board. A claim or an invite alone does not put anyone on it.
- **A day** is the day on the learner's own clock (the same day their streak uses), taken from each passed attempt's local date. It counts toward the 7 if the learner passed a lesson or checkpoint that day.
- **Ranking:** everyone is ranked by points, then by days with a lesson, then by id so ties never flip. The prize goes by place among the people who qualify: the first qualifier gets the top share, and so on. A day missed costs nothing except that it is one fewer of the 7.
- **Prizes:** the prize is a fixed **400,000 G$** (`CONTEST_PRIZE_G` in `contestRules.ts`, about $50: the G$ price was about $0.000125 on 30 Nov 2026, roughly 8,000 G$ to the dollar, and it moves), shown on the page in G$ and paid after the contest ends. It is set in code, not in an environment setting, so the page, the email and the payout script cannot disagree. `prizeAmounts(total)` splits it by the shares, rounded down to 2 decimals. The ten prizes are 60,000, 52,000, 48,000, 44,000, 40,000, 36,000, 32,000, 32,000, 28,000 and 28,000 G$. If fewer than 10 people qualify, the unused shares are not paid out.

## The leaderboard page

- The contest card shows your rank, the days left, and one **next step** line worked out from what you still need (`adviceFor` in `contestRules.ts`). It picks the requirement with the least room to spare and adds one button: lessons go to Learn, and the claim, invite and verify cards are on Home.
- If a prize is out of reach (not enough days left for what is still missing), it says so and points to Overall.
- Three small bars show lesson days, claim days and friends against what a prize needs. The prize line is one sentence under them.
- The list shows the top 3 and the people just above and below you. "Show the full board" opens the rest.
- **The rules page** (`/contest`, public, no sign-in) lists the dates, the three things a prize takes, how points work and the prize split. Every number comes from the same constants as the scoring, so it cannot drift. The leaderboard header links to it, and it links back. It is the page to link from emails and posts.

## Settings

| Setting | What it does | Default |
|---|---|---|
| `CONTEST_STARTS` | Start dates of the contests, comma-separated `YYYY-MM-DD`. A date that falls inside the 14 days of the one before it is ignored. `CONTEST_START` (one date) still works. | `2026-11-30` |
| `CONTEST_EXTRA_DAYS` | Extra days for one contest, by its start date, as `date:days` pairs (comma-separated). The 30 Nov 2026 contest is extended by 7 days by default, so it runs 21 days and ends on 20 Dec. An empty value turns every extension off. | `2026-11-30:7` |
| `CONTEST_SHARES` | Ten comma-separated percentages, rank 1 first | `15,13,12,11,10,9,8,8,7,7` |

## Paying the winners

After a contest has ended and its last day has closed, run from `backend/`:

```
npx tsx --env-file=../.env scripts/finalize-contest.mts                      # dry run, the contest that just ended
npx tsx --env-file=../.env scripts/finalize-contest.mts --start 2026-11-30   # dry run for one contest
npx tsx --env-file=../.env scripts/finalize-contest.mts --start 2026-11-30 --send
```

Only people who qualify are considered. Winners are checked on-chain at that moment (a winner who is no longer verified, or is flagged, is skipped and the next person moves up). Prizes are paid as reward-pool vouchers, one per person per contest, so running it twice never pays twice.

**Voucher caps.** The rewards pool limits one person to 950 G$ a day and 1,400 G$ a week. A prize above the daily cap is capped on the voucher and the rest is listed for you to pay by hand. The prize is 400,000 G$, so every prize is above the cap (the smallest is 28,000 G$). The pool also has to hold 400,000 G$, and its daily budget has to allow it. Decide how to pay: raise the pool's caps for the contest, or send the G$ directly.

## Open questions

- **Staking.** An idea to require a minimum stake to win is under review. The current minimum stake is 800 G$, which most learners do not hold. Nothing is built for it.
- Are 7 lesson days, 3 claim days and 1 invite the right bar? They are first guesses. In a trial over 2026-11-18 to 2026-12-01 nobody had a lesson on all 14 days and the best was 9, so 7 should leave real winners; check the numbers after the first contest. Anyone who joins after day 8 cannot reach 7 lesson days, so cannot win that contest.
