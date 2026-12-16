import { z } from "zod";
import { requireUser, authFail } from "../auth";
import { notVerifiedResponse } from "../verifiedGate";
import { readVerificationCached } from "../identity";
import { ADDR } from "../chain";
import { aiConfigured, MAX_CHARS } from "../chatAi";
import { balanceOf, COST, creditPurchase, grantTrial, parsePacks, PurchaseError, refundStale, TALK, talkMinute, TRIAL_CREDITS, treasury } from "../chatCredits";
import { db } from "../db";

const noStore = { "cache-control": "no-store" };

/** The learner's GoodDollar identity, which chat credits belong to. Null when they are not verified. */
async function rootOf(wallet: string) {
  return (await readVerificationCached(wallet as `0x${string}`)).root;
}

/** Balance, packs and where to pay. The first visit of a verified person also gives them the free trial credits. */
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const blocked = await notVerifiedResponse(user);
    if (blocked) return blocked;
    const root = await rootOf(user.wallet);
    if (!root) return Response.json({ error: "Verify with GoodDollar to use chat." }, { status: 403 });
    let trialGiven = false;
    if (!(await db.chatCredits.findUnique({ where: { root: root.toLowerCase() } }))) trialGiven = await grantTrial(root);
    else await refundStale(root);
    const packs = parsePacks();
    return Response.json({
      enabled: aiConfigured(),
      talk: { repliesPerMinute: TALK.replies, minute: await talkMinute(root) },
      balance: await balanceOf(root),
      cost: COST,
      maxChars: MAX_CHARS,
      trial: trialGiven ? TRIAL_CREDITS : 0,
      packs: packs?.map(({ id, credits, priceG }) => ({ id, credits, priceG })) ?? null,
      treasury: treasury(),
      token: ADDR.gd,
    }, { headers: noStore });
  } catch (e) {
    return authFail(e);
  }
}

const Body = z.object({ txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/) });

/** Credits a pack once its G$ payment is on-chain. */
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const blocked = await notVerifiedResponse(user);
    if (blocked) return blocked;
    const root = await rootOf(user.wallet);
    if (!root) return Response.json({ error: "Verify with GoodDollar to use chat." }, { status: 403 });
    const { txHash } = Body.parse(await req.json());
    return Response.json(await creditPurchase(root, user.wallet as `0x${string}`, txHash as `0x${string}`), { headers: noStore });
  } catch (e) {
    if (e instanceof PurchaseError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof z.ZodError) return Response.json({ error: "That is not a transaction we can read." }, { status: 400 });
    return authFail(e);
  }
}
