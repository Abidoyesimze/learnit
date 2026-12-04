import { decodeEventLog, parseAbi, toEventSelector } from "viem";

/**
 * Who has voted in epoch 2 of the GoodBuilders Flow Council. The contract has no epoch of its own, so epoch 2 is "any Voted event from the first block
 * of 2 December 2026 (00:00 UTC)". Read from Blockscout's log API on the server, so the browser needs no big block ranges; cached for a minute.
 */
export const COUNCIL = "0x889e0aADaA3F8B28A794ef70dA147827C620a590";
export const EPOCH2_START_BLOCK = 84_268_842;

const abi = parseAbi(["event Voted(address account, (address recipient, uint96 amount)[] votes)"]);
const TOPIC = toEventSelector(abi[0]);
const PAGE = 1000, MAX_PAGES = 10, TTL = 60_000;
let cache: { at: number; voters: Set<string> } | null = null;

type Log = { data: string; topics: string[] };

/** The wallet that cast each vote in these logs, lowercased. Logs that do not decode are skipped. */
export function votersFromLogs(logs: Log[]): Set<string> {
  const out = new Set<string>();
  for (const l of logs) {
    try {
      const e = decodeEventLog({ abi, data: l.data as `0x${string}`, topics: l.topics.filter(Boolean) as [`0x${string}`] });
      out.add((e.args as { account: string }).account.toLowerCase());
    } catch { /* not a Voted log */ }
  }
  return out;
}

export async function epoch2Voters(now = Date.now(), f: typeof fetch = fetch): Promise<Set<string>> {
  if (cache && now - cache.at < TTL) return cache.voters;
  const logs: Log[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `https://celo.blockscout.com/api?module=logs&action=getLogs&fromBlock=${EPOCH2_START_BLOCK}&toBlock=latest&address=${COUNCIL}&topic0=${TOPIC}&page=${page}&offset=${PAGE}`;
    const r = await f(url, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(`blockscout ${r.status}`);
    const j = (await r.json()) as { status?: string; result?: unknown };
    const rows = Array.isArray(j.result) ? (j.result as Log[]) : [];
    logs.push(...rows);
    if (rows.length < PAGE) break;
  }
  const voters = votersFromLogs(logs);
  cache = { at: now, voters };
  return voters;
}
