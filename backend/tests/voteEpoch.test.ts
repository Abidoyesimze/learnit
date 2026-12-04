import { describe, it, expect } from "vitest";
import { encodeAbiParameters, parseAbiParameters, toEventSelector } from "viem";
import { votersFromLogs, epoch2Voters } from "../src/voteEpoch";

const TOPIC = toEventSelector("Voted(address,(address,uint96)[])");
const log = (account: string) => ({ topics: [TOPIC], data: encodeAbiParameters(parseAbiParameters("address account, (address recipient, uint96 amount)[] votes"), [account as `0x${string}`, [{ recipient: "0x6dd5bf59F6bc4b2776c6891bF5C54198BFFA14C3", amount: 10n }]]) });
const A = "0x1111111111111111111111111111111111111111", B = "0x2222222222222222222222222222222222222222";

describe("votersFromLogs", () => {
  it("reads the voter out of each log, lowercased", () => {
    expect(votersFromLogs([log(A), log(B.toUpperCase().replace("0X", "0x"))])).toEqual(new Set([A, B]));
  });
  it("skips logs it cannot read", () => expect(votersFromLogs([{ topics: [], data: "0x" }, log(A)])).toEqual(new Set([A])));
});

describe("epoch2Voters", () => {
  const ok = (rows: unknown[]) => (async () => new Response(JSON.stringify({ status: "1", result: rows }))) as unknown as typeof fetch;
  it("collects voters and caches for a minute", async () => {
    const t = 20_000_000_000_000;
    expect(await epoch2Voters(t, ok([log(A)]))).toEqual(new Set([A]));
    const boom = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
    expect(await epoch2Voters(t + 30_000, boom)).toEqual(new Set([A]));
    await expect(epoch2Voters(t + 61_000, boom)).rejects.toThrow();
  });
});
