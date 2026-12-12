import { GoodCash } from "@goodcash/sdk";

let _gc: GoodCash | null = null;
/** Returns false when GOODCASH_SECRET_KEY is not set, so callers can answer "not available" instead of crashing. */
export function configureGoodCash(): boolean {
  if (_gc) return true;
  const secretKey = process.env.GOODCASH_SECRET_KEY;
  if (!secretKey) return false;
  _gc = new GoodCash({ secretKey });
  return true;
}

export function goodcash(): GoodCash {
  if (!_gc) throw new Error("GoodCash is not configured");
  return _gc;
}

/** The lowest G$ balance (as a plain decimal string) LearnIt lets someone start a cash out with, on top of
 *  whatever GoodCash's own per-transaction minimum is - the two are independent floors, the higher wins.
 *  Public on purpose: this is a plain business rule the frontend gates the "Cash out" button on, not a secret.
 *  LearnIt's own cut of a cash out (0-3%) is not a parameter here at all: it is set on GoodCash's side, once,
 *  as part of the partner agreement signed during go-live - there is nothing for this codebase to configure. */
export const MIN_CASHOUT_G = process.env.NEXT_PUBLIC_GOODCASH_MIN_CASHOUT_G || "5000";
