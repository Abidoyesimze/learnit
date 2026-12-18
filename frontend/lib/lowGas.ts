/** A tiny signal so any screen's failed payment can open the "low on CELO" popup without passing props around. */
export const LOW_GAS_EVENT = "learnit:low-gas";
export function showLowGas() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(LOW_GAS_EVENT));
}
