import { requireUser, authFail } from "../auth";
import { readVerificationCached as readVerification } from "../identity";
import { refreshVouchers, earnedTodayUtc, rewardConfig, publicVoucher, issueFreeLessonVouchers } from "../vouchers";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const v = await readVerification(user.wallet as `0x${string}`);
    const cfg = rewardConfig();
    if (!v.verified || !v.root) return Response.json({ verified: false, vouchers: [], earnedToday: "0", dailyCap: cfg.dailyCap.toString(), capRemaining: "0" });
    // Someone who took free lessons before verifying gets the G$ they earned there now, so it shows up the first time they look.
    await issueFreeLessonVouchers(user).catch((e) => console.error("free lesson vouchers", e));
    const [live, earned] = await Promise.all([refreshVouchers(v.root), earnedTodayUtc(v.root)]);
    const rem = cfg.dailyCap > earned ? cfg.dailyCap - earned : 0n;
    return Response.json({ verified: true, vouchers: live.map(publicVoucher), earnedToday: earned.toString(), dailyCap: cfg.dailyCap.toString(), capRemaining: rem.toString() });
  } catch (e) { return authFail(e); }
}
