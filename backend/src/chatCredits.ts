import { Prisma } from "@prisma/client";
import { erc20Abi, getAddress, isAddress, parseEventLogs, parseUnits } from "viem";
import { db } from "./db";
import { ADDR } from "./chain";
import { publicClient } from "./identity";

/** What chat costs: a credit per typed message, or credits per minute of talking. */
export const COST = { text: 1, minute: 2 } as const;
/**
 * Talking is paid by the minute. A minute starts when the learner sends in Talk and covers their next turns for 60 seconds, so
 * time only runs while they are talking. It covers at most `replies` answers, which keeps one minute from costing more than it earns.
 */
export const TALK = { minuteMs: 60_000, replies: 4 } as const;
/** Credits a newly verified person gets once, to try chat before paying. */
export const TRIAL_CREDITS = 5;
/** The packs on sale. Their G$ prices come from CHAT_PACK_PRICES_G so they can follow the G$ price without a deploy. */
export const PACK_CREDITS = [100, 500, 1500] as const;

export type Pack = { id: number; credits: number; priceG: string; priceWei: bigint };

/** CHAT_PACK_PRICES_G is the G$ price of each pack in order, e.g. "100,450,1200". Unset or malformed: no packs on sale. */
export function parsePacks(raw: string | undefined = process.env.CHAT_PACK_PRICES_G): Pack[] | null {
  const prices = (raw ?? "").split(/[\s,]+/).filter(Boolean);
  if (prices.length !== PACK_CREDITS.length || !prices.every((p) => /^\d+(\.\d+)?$/.test(p) && Number(p) > 0)) return null;
  return PACK_CREDITS.map((credits, id) => ({ id, credits, priceG: prices[id], priceWei: parseUnits(prices[id], 18) }));
}

/** The pack a payment buys: the biggest one it fully pays for. Paying more than a pack's price never buys less than that pack. */
export function packFor(paidWei: bigint, packs: Pack[]): Pack | null {
  let best: Pack | null = null;
  for (const p of packs) if (paidWei >= p.priceWei && (!best || p.priceWei > best.priceWei)) best = p;
  return best;
}

/** The LearnIt Admin Safe. Pack payments go here and nowhere else. */
export const ADMIN_SAFE = "0x32eE3537304f246B54Fe9921d4A24B509ee19831";

/** Where pack payments go: the Admin Safe. ADMIN (set in wrangler.jsonc) is the same address; if it ever differs, the Safe wins. */
export function treasury(): `0x${string}` {
  const admin = process.env.ADMIN;
  if (admin && isAddress(admin, { strict: false }) && getAddress(admin) !== ADMIN_SAFE) console.warn("chat: ADMIN is not the Admin Safe; pack payments still go to the Safe");
  return ADMIN_SAFE;
}

const key = (root: string) => root.toLowerCase();

export async function balanceOf(root: string) {
  return (await db.chatCredits.findUnique({ where: { root: key(root) } }))?.balance ?? 0;
}

/** Adds credits once per ref. Returns false when that ref was already counted. */
async function add(root: string, delta: number, reason: string, ref: string, extra: { amount?: string; wallet?: string } = {}) {
  try {
    await db.$transaction(async (tx) => {
      await tx.creditEntry.create({ data: { root: key(root), delta, reason, ref, ...extra } });
      await tx.chatCredits.upsert({ where: { root: key(root) }, create: { root: key(root), balance: delta }, update: { balance: { increment: delta } } });
    });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
    throw e;
  }
}

/** The free trial, given at most once per identity. */
export const grantTrial = (root: string) => add(root, TRIAL_CREDITS, "trial", `trial:${key(root)}`);

export class NoCredits extends Error {}

/**
 * Takes `cost` credits for one message, or throws NoCredits. The check and the spend are one statement, so two tabs cannot both
 * spend the last credit. The spend stays unsettled until settle() or refund(): if neither happens, refundStale() gives it back.
 */
export async function spend(root: string, cost: number, messageId: string, reason: "message" | "minute" = "message") {
  await db.$transaction(async (tx) => {
    const r = await tx.chatCredits.updateMany({ where: { root: key(root), balance: { gte: cost } }, data: { balance: { decrement: cost } } });
    if (!r.count) throw new NoCredits();
    await tx.creditEntry.create({ data: { root: key(root), delta: -cost, reason, ref: `msg:${messageId}`, settled: false } });
  });
}

const markSettled = (messageId: string) => db.creditEntry.updateMany({ where: { ref: `msg:${messageId}` }, data: { settled: true } });

/** The reply was delivered: the credit stays spent. */
export const settle = (messageId: string) => markSettled(messageId);

/** Gives back what a message cost when the AI did not answer. Safe to call twice: the refund is counted once per message. */
export async function refund(root: string, cost: number, messageId: string) {
  const fresh = await add(root, cost, "refund", `refund:${messageId}`);
  await markSettled(messageId);
  return fresh;
}

/** How long a message may stay unsettled before it counts as lost. Well above the longest AI call (two 30 s attempts). */
export const STALE_MS = 3 * 60_000;

/**
 * Gives back every credit this person spent on a message that never got an answer or a refund, for example because the server was
 * stopped in the middle of the AI call. Run whenever they open or use chat, so a lost credit comes back within minutes.
 */
export async function refundStale(root: string, now = Date.now()) {
  const lost = await db.creditEntry.findMany({ where: { root: key(root), reason: { in: ["message", "minute"] }, settled: false, createdAt: { lt: new Date(now - STALE_MS) } } });
  for (const e of lost) await refund(root, -e.delta, e.ref.slice("msg:".length));
  return lost.length;
}

/** The talking minute running now, if any: how long it has left (ms) and how many replies. A refunded minute does not count. */
export async function talkMinute(root: string, now = Date.now()) {
  const m = await db.creditEntry.findFirst({ where: { root: key(root), reason: "minute", createdAt: { gt: new Date(now - TALK.minuteMs) } }, orderBy: { createdAt: "desc" } });
  if (!m) return null;
  const id = m.ref.slice("msg:".length);
  if (await db.creditEntry.findUnique({ where: { ref: `refund:${id}` } })) return null;
  const used = 1 + (await db.creditEntry.count({ where: { root: key(root), reason: "talk", createdAt: { gte: m.createdAt } } }));
  const left = TALK.replies - used;
  return left > 0 ? { msLeft: Math.max(0, m.createdAt.getTime() + TALK.minuteMs - now), left } : null;
}

/**
 * Pays for one turn in Talk: free inside a running minute, otherwise it starts a new minute (or throws NoCredits).
 * `charged` is what to give back with refund() if no answer comes; a free turn is given back with untalk().
 */
export async function talk(root: string, messageId: string, now = Date.now()) {
  const running = await talkMinute(root, now);
  if (running) {
    await db.creditEntry.create({ data: { root: key(root), delta: 0, reason: "talk", ref: `talk:${messageId}` } });
    return { charged: 0, msLeft: running.msLeft, left: running.left - 1 };
  }
  await spend(root, COST.minute, messageId, "minute");
  return { charged: COST.minute, msLeft: TALK.minuteMs, left: TALK.replies - 1 };
}

/** A free turn got no answer: it no longer counts against the minute. */
export const untalk = (messageId: string) => db.creditEntry.deleteMany({ where: { ref: `talk:${messageId}` } });

export class PurchaseError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 | 503) { super(message); }
}

/**
 * Credits a pack for a G$ payment, once per transaction. The payment must be a G$ transfer from this wallet to the treasury, in a
 * transaction that succeeded; the pack is chosen from what actually arrived, not from what the app asked for.
 */
export async function creditPurchase(root: string, wallet: `0x${string}`, hash: `0x${string}`) {
  const packs = parsePacks(), to = treasury();
  if (!packs || !to) throw new PurchaseError("Buying credits is not open yet.", 503);
  const receipt = await publicClient.getTransactionReceipt({ hash }).catch(() => null);
  if (!receipt) throw new PurchaseError("We cannot see that payment on the network yet. Try again in a few seconds.", 404);
  if (receipt.status !== "success") throw new PurchaseError("That payment did not go through, so nothing was taken.", 400);

  const from = getAddress(wallet);
  const paid = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs })
    .filter((l) => getAddress(l.address) === getAddress(ADDR.gd) && getAddress(l.args.from) === from && getAddress(l.args.to) === to)
    .reduce((sum, l) => sum + l.args.value, 0n);
  if (paid === 0n) throw new PurchaseError("That transaction is not a G$ payment from your wallet to LearnIt.", 400);
  const pack = packFor(paid, packs);
  if (!pack) throw new PurchaseError("That payment is less than the smallest pack. Contact us and we will sort it out.", 400);

  const fresh = await add(root, pack.credits, "purchase", `tx:${hash.toLowerCase()}`, { amount: paid.toString(), wallet: from });
  return { credits: fresh ? pack.credits : 0, already: !fresh, balance: await balanceOf(root) };
}
