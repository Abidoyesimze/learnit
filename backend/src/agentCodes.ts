import { validateUsername } from "./profile";

/**
 * An agent's invite code is what goes after ?ref= in their link. It follows the same rules as a username (3 to 20 characters, lowercase letters,
 * digits and underscores, starting with a letter), so the link handling treats both the same way. A lead can type one or have it made from the name.
 */
export const validateCode = (raw: unknown): { ok: true; value: string } | { ok: false; reason: string } =>
  typeof raw === "string" ? validateUsername(raw) : { ok: false, reason: "Enter a code" };

const base = (name: string) => {
  const first = name.trim().toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/\s+/)[0] ?? "";
  let b = first.replace(/[^a-z0-9]/g, "").replace(/^[0-9]+/, "");
  if (b.length < 3) b = (b + "agent").slice(0, 8);
  return b.slice(0, 14);
};

/**
 * Codes to try for a name, best first: the first name on its own (ada), then with a number (ada2 ... ada99), then with random digits. The caller
 * takes the first one that is free, so two Adas get ada and ada2 and the lead never has to think about it.
 */
export function* candidateCodes(name: string, random: () => number = Math.random): Generator<string> {
  const b = base(name);
  yield b;
  for (let i = 2; i <= 99; i++) yield `${b}${i}`.slice(0, 20);
  for (let i = 0; i < 50; i++) yield `${b.slice(0, 14)}${String(Math.floor(random() * 1e5)).padStart(5, "0")}`.slice(0, 20);
}

/** Picks the first candidate that is valid and that `taken` says is free. Null only if every candidate is taken, which is not going to happen. */
export async function pickCode(name: string, taken: (code: string) => Promise<boolean>, random?: () => number): Promise<string | null> {
  for (const c of candidateCodes(name, random)) {
    if (!validateCode(c).ok) continue;
    if (!(await taken(c))) return c;
  }
  return null;
}
