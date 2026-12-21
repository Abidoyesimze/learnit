import { getAddress } from "viem";
import { authFail, requireUser } from "../auth";
import { readCohort } from "../cohorts";
import { db } from "../db";
import { indexedStakers, syncStakeEvents } from "../stakeIndex";
import { summarizeStillIn } from "../stillIn";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    await requireUser(req);
    const id = Number(params.id);
    if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: "Bad id" }, { status: 400 });
    const cohort = await readCohort(id);
    if (!cohort) return Response.json({ error: "Challenge not found" }, { status: 404 });
    if (cohort.voided) return Response.json({ status: "cancelled" });

    const caughtUp = await syncStakeEvents(Date.now() + 1500, 6);
    if (!caughtUp) return Response.json({ status: "syncing" });

    const stakers = await indexedStakers(id);
    const wallets = [...new Set([...stakers].map((wallet) => getAddress(wallet)))];
    const users = wallets.length ? await db.user.findMany({
      where: { wallet: { in: wallets } },
      select: {
        wallet: true,
        timezone: true,
        streakDays: {
          where: { date: {
            gte: new Date((cohort.start - 86400) * 1000).toISOString().slice(0, 10),
            lte: new Date(cohort.end * 1000).toISOString().slice(0, 10),
          } },
          select: { date: true },
        },
      },
    }) : [];
    const byWallet = new Map(users.map((user) => [user.wallet, user]));
    const participants = wallets.map((wallet) => {
      const user = byWallet.get(wallet);
      return { timezone: user?.timezone ?? "UTC", dates: new Set(user?.streakDays.map(({ date }) => date)) };
    });

    return Response.json({ status: "ready", ...summarizeStillIn(cohort, participants, new Date()) });
  } catch (e) { return authFail(e); }
}
