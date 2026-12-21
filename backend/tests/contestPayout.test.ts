import { describe, expect, it } from "vitest";
import { decodeFunctionData, erc20Abi, parseUnits } from "viem";
import { safeBatch, toPay, type PayoutWinner } from "../src/contestPayout";

const w = (o: Partial<PayoutWinner>): PayoutWinner => ({ rank: 1, name: "a", wallet: "0x1111111111111111111111111111111111111111", prizeG: 60000, verified: true, flagged: false, paid: false, ...o });
const token = "0x62B8B11039FcfE5aB0C56E502b1C372A3d2a9c7A" as const;

describe("contest payout", () => {
  it("leaves out people who are unverified, flagged or already paid", () => {
    const list = [w({ name: "ok" }), w({ name: "no", verified: false }), w({ name: "fl", flagged: true }), w({ name: "pd", paid: true })];
    expect(toPay(list).map((x) => x.name)).toEqual(["ok"]);
  });
  it("builds one G$ transfer per winner, in wei, to their wallet", () => {
    const b = safeBatch(token, [w({ prizeG: 52000, wallet: "0x2222222222222222222222222222222222222222" })], 42220, "x", 1);
    expect(b.chainId).toBe("42220");
    expect(b.transactions).toHaveLength(1);
    expect(b.transactions[0].to).toBe(token);
    const dec = decodeFunctionData({ abi: erc20Abi, data: b.transactions[0].data });
    expect(dec.functionName).toBe("transfer");
    expect(dec.args).toEqual(["0x2222222222222222222222222222222222222222", parseUnits("52000", 18)]);
  });
});
