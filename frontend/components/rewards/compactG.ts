import { fmtGD } from "@learnit/backend/format";

/**
 * A G$ amount for the big hero number: under 1,000 it is shown in full (the usual fmtGD), from 1,000 it is "12.4K", from a million "12.3m".
 * It always rounds down, so a balance is never shown as more than it is. The exact amount stays in the page for screen readers and on hover.
 */
export function compactG(wei: string | bigint): string {
  const whole = BigInt(wei) / 10n ** 18n;
  if (whole < 1000n) return fmtGD(wei);
  const n = Number(whole);
  const [div, unit] = n >= 1_000_000 ? [1_000_000, "m"] : [1_000, "K"];
  const tenths = Math.floor((n / div) * 10) / 10;
  return `${tenths.toLocaleString("en", { maximumFractionDigits: 1 })}${unit}`;
}
