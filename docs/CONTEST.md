# Biweekly contest

How the contest works and how it is calculated. The rules live in `backend/src/contestRules.ts` and `backend/src/contest.ts`; change them there and update this page.

## The rules today

- **Two weeks, on the dates you set.** A contest is 14 days. It runs only on the start dates in `CONTEST_STARTS`. A contest does not start when the last one ends: add the next date when you want it, and nothing runs in between. In a gap the app shows when the next one starts, and after the last scheduled one it says the contest has ended.
- **Everyone with points is on the board.** Only people with a valid GoodDollar verification (or a daily claim, which needs one) are listed, and only they can win. Unverified people see a prompt to verify.
- **A prize takes both learning and inviting.** To be eligible you need all three: a lesson or checkpoint passed on at least **7 of the 14 days** (not in a row), a daily G$ claim on at least **3 days**, and at least **1 counted invite** made during the contest. Nobody wins by lessons alone or invites alone. While referrals are switched off the invite is waived. Everyone still gets points and a place on the board.
- **Top 10 who qualify share the pool.** The ten highest-ranked people who qualify win a share of the pool. Shares, rank 1 first: 25, 18, 14, 11, 9, 7, 6, 5, 3, 2 percent.
- **Leaderboard tabs:** "Two weeks" is this contest. "Overall" is the all-time board. The old weekly group board is replaced.

## How it is calculated

- **Points** are `lessons + claims + referrals`, the same formula on this board and on Overall (`backend/src/boardPoints.ts`). Inside the contest only the 14 days count; Overall counts everything.
  - **Lessons:** for each lesson or checkpoint, its best score counts once, worth 10 (lesson) or 30 (checkpoint) scaled by accuracy, never below 1.
  - **Claims:** 1 point for each day with a daily G$ claim (a UTC day).
  - **Referrals:** 5 points for each invited person who counts, up to 3 people. A person counts once they are verified, have made a G$ claim and have passed a lesson. In a contest, only people invited during the contest count. The inviter's account must also be older than the invited person's, so friends cannot swap invites or form a ring. Nothing is added while referrals are switched off.
  - Only people who passed a lesson are on a board. A claim or an invite alone does not put anyone on it.
- **A day** is the day on the learner's own clock (the same day their streak uses), taken from each passed attempt's local date. It counts toward the 7 if the learner passed a lesson or checkpoint that day.
- **Ranking:** everyone is ranked by points, then by days with a lesson, then by id so ties never flip. The prize goes by place among the people who qualify: the first qualifier gets the top share, and so on. A day missed costs nothing except that it is one fewer of the 7.
- **Prizes:** the app shows the prize in US dollars (`CONTEST_PRIZE_USD`, $50 by default) and says it is paid after the contest ends, so it never promises a G$ figure that the price can move. `prizeAmounts(total)` splits a total by the shares, rounded down to 2 decimals, so it never goes over. At $50 the ten prizes are $12.50, $9, $7, $5.50, $4.50, $3.50, $3, $2.50, $1.50 and $1. If fewer than 10 people qualify, the unused shares are not paid out.

## The leaderboard page

- The contest card shows your rank, the days left, and one **next step** line worked out from what you still need (`adviceFor` in `contestRules.ts`). It picks the requirement with the least room to spare and adds one button: lessons go to Learn, and the claim, invite and verify cards are on Home.
- If a prize is out of reach (not enough days left for what is still missing), it says so and points to Overall.
- Three small bars show lesson days, claim days and friends against what a prize needs. The prize line is one sentence under them.
- The list shows the top 3 and the people just above and below you. "Show the full board" opens the rest.

## Settings

| Setting | What it does | Default |
|---|---|---|
| `CONTEST_STARTS` | Start dates of the contests, comma-separated `YYYY-MM-DD`. A date that falls inside the 14 days of the one before it is ignored. `CONTEST_START` (one date) still works. | `2026-11-30` |
| `CONTEST_PRIZE_USD` | The prize in US dollars, shown on the page and shared by the top 10 | `50` |
| `CONTEST_POOL_G` | Total G$ to share, used only by the payout script. Work it out from the G$ price on the day you pay (the prize in dollars divided by the price) | not set |
| `CONTEST_SHARES` | Ten comma-separated percentages, rank 1 first | `25,18,14,11,9,7,6,5,3,2` |

## Paying the winners

After a contest has ended and its last day has closed, run from `backend/`:

```
npx tsx --env-file=../.env scripts/finalize-contest.mts                      # dry run, the contest that just ended
npx tsx --env-file=../.env scripts/finalize-contest.mts --start 2026-11-30   # dry run for one contest
npx tsx --env-file=../.env scripts/finalize-contest.mts --start 2026-11-30 --send
```

Only people who qualify are considered. Winners are checked on-chain at that moment (a winner who is no longer verified, or is flagged, is skipped and the next person moves up). Prizes are paid as reward-pool vouchers, one per person per contest, so running it twice never pays twice.

**Voucher caps.** The rewards pool limits one person to 950 G$ a day and 1,400 G$ a week. A prize above the daily cap is capped on the voucher and the rest is listed for you to pay by hand. If the pool is large (for example $50 worth of G$), most prizes will be above the cap. Decide how to pay: raise the pool's caps for the contest, or send the G$ directly.

## Open questions

- **Staking.** An idea to require a minimum stake to win is under review. The current minimum stake is 800 G$, which most learners do not hold. Nothing is built for it.
- Are 7 lesson days, 3 claim days and 1 invite the right bar? They are first guesses. In a trial over 2026-11-18 to 2026-12-01 nobody had a lesson on all 14 days and the best was 9, so 7 should leave real winners; check the numbers after the first contest. Anyone who joins after day 8 cannot reach 7 lesson days, so cannot win that contest.
- What happens to the weekly group league payouts (top 3 per group)? The weekly board is replaced in the app, but the weekly payout cron is untouched.
