/** Dollar prices for the two tokens on the profile. DefiLlama first (one call, both tokens, reads the on-chain pools), CoinGecko if that fails. Cached for five minutes; a failure keeps the last good answer. */
export type Prices = { celo: number | null; gd: number | null };

const GD = "0x62B8B11039FcfE5aB0C56E502b1C372A3d2a9c7A", CELO = "0x471EcE3750Da237f93B8E339c536989b8978a438";
const LLAMA = `https://coins.llama.fi/prices/current/celo:${GD},celo:${CELO}`;
const GECKO = "https://api.coingecko.com/api/v3/simple/price?ids=celo,gooddollar&vs_currencies=usd";
const TTL = 5 * 60_000;
let cache: { at: number; value: Prices } | null = null;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

export function parseLlama(j: unknown): Prices {
  const c = ((j as { coins?: Record<string, { price?: unknown } | undefined> } | null)?.coins ?? {});
  return { celo: num(c[`celo:${CELO}`]?.price), gd: num(c[`celo:${GD}`]?.price) };
}

export function parsePrices(j: unknown): Prices {
  const o = (j && typeof j === "object" ? j : {}) as Record<string, { usd?: unknown } | undefined>;
  return { celo: num(o.celo?.usd), gd: num(o.gooddollar?.usd) };
}

async function from(url: string, parse: (j: unknown) => Prices, f: typeof fetch): Promise<Prices | null> {
  try {
    const r = await f(url, { signal: AbortSignal.timeout(5000), headers: { accept: "application/json", "user-agent": "learnit" } });
    if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
    const v = parse(await r.json());
    return v.celo !== null || v.gd !== null ? v : null;
  } catch (e) { console.error("prices", e); return null; }
}

export async function getPrices(now = Date.now(), f: typeof fetch = fetch): Promise<Prices> {
  if (cache && now - cache.at < TTL) return cache.value;
  const value = (await from(LLAMA, parseLlama, f)) ?? (await from(GECKO, parsePrices, f));
  if (value) { cache = { at: now, value }; return value; }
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
