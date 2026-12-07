import { Prisma } from "@prisma/client";
import { erc20Abi, getAddress, isAddress, parseEventLogs, parseUnits } from "viem";
import { db } from "./db";
import { ADDR } from "./chain";
import { publicClient } from "./identity";

/** What one chat action costs. Voice comes later at 3. */
export const COST = { text: 1 } as const;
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

/** Where pack payments go: the LearnIt treasury Safe. */
export function treasury(): `0x${string}` | null {
  const t = process.env.CHAT_TREASURY || process.env.ADMIN;
  return t && isAddress(t, { strict: false }) ? getAddress(t) : null;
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

/** Takes `cost` credits for one message, or throws NoCredits. The check and the spend are one statement, so two tabs cannot both spend the last credit. */
export async function spend(root: string, cost: number, messageId: string) {
  await db.$transaction(async (tx) => {
    const r = await tx.chatCredits.updateMany({ where: { root: key(root), balance: { gte: cost } }, data: { balance: { decrement: cost } } });
    if (!r.count) throw new NoCredits();
    await tx.creditEntry.create({ data: { root: key(root), delta: -cost, reason: "message", ref: `msg:${messageId}` } });
  });
}

/** Gives back what a message cost when the AI did not answer. Safe to call twice. */
export const refund = (root: string, cost: number, messageId: string) => add(root, cost, "refund", `refund:${messageId}`);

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
