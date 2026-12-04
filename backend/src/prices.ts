/** Dollar prices for the two tokens on the profile, from CoinGecko's free endpoint. Cached for five minutes; a failure keeps the last good answer. */
export type Prices = { celo: number | null; gd: number | null };

const URL_ = "https://api.coingecko.com/api/v3/simple/price?ids=celo,gooddollar&vs_currencies=usd";
const TTL = 5 * 60_000;
let cache: { at: number; value: Prices } | null = null;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

export function parsePrices(j: unknown): Prices {
  const o = (j && typeof j === "object" ? j : {}) as Record<string, { usd?: unknown } | undefined>;
  return { celo: num(o.celo?.usd), gd: num(o.gooddollar?.usd) };
}

export async function getPrices(now = Date.now(), f: typeof fetch = fetch): Promise<Prices> {
  if (cache && now - cache.at < TTL) return cache.value;
  try {
    const r = await f(URL_, { signal: AbortSignal.timeout(5000), headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(`prices ${r.status}`);
    const value = parsePrices(await r.json());
    if (value.celo !== null || value.gd !== null) { cache = { at: now, value }; return value; }
  } catch (e) { console.error("prices", e); }
  return cache?.value ?? { celo: null, gd: null };
}

/** "$0.14", "< $0.01" for dust, "$1,234" once it is large. Null when there is no price. */
export function fmtUsd(amount: number, price: number | null): string | null {
  if (price === null || !Number.isFinite(amount)) return null;
  const v = amount * price;
  if (v === 0) return "$0";
  if (v < 0.01) return "< $0.01";
  return v.toLocaleString("en", { style: "currency", currency: "USD", maximumFractionDigits: v >= 1000 ? 0 : 2, minimumFractionDigits: v >= 1000 ? 0 : 2 });
}
