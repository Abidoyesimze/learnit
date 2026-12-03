/**
 * Who may see what on the Blocstreet dashboards, and the small rules around agents and their log. Pure functions only (the database reads are in
 * partnerAuth.ts and handlers/partner*.ts), so they can be tested without a database.
 *
 * Two roles, both signed in through Privy like everyone else:
 *  - lead: the Blocstreet head. Emails come from PARTNER_LEAD_EMAILS. Sees every agent, adds and removes agents, reads every log.
 *  - agent: added by the lead. Sees only the people they brought in and the log they wrote themselves.
 */
export type PartnerRole = "lead" | "agent";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const cleanEmail = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
};

/** Lead emails from a comma or space separated setting. Anything that is not an email is ignored. */
export function leadEmails(raw: string | undefined = process.env.PARTNER_LEAD_EMAILS): string[] {
  return [...new Set((raw ?? "").split(/[\s,]+/).map(cleanEmail).filter((e): e is string => !!e))];
}

export const isLead = (email: string | null | undefined, leads: string[] = leadEmails()) => {
  const e = cleanEmail(email);
  return !!e && leads.includes(e);
};

export const cleanName = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const n = v.trim().replace(/\s+/g, " ");
  return n.length >= 1 && n.length <= 60 ? n : null;
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_TALKS = 500;
export const MAX_NOTE = 1000;

export type LogInput = { kind: "talk"; count: number; day: string } | { kind: "note"; text: string; day: string };

/** A log entry from a request body, or the reason it was refused. A day in the future is refused, so the board cannot be padded ahead of time. */
export function validateLog(body: unknown, now = new Date()): { ok: true; value: LogInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10); // a day ahead covers every timezone
  const day = typeof b.day === "string" && DAY_RE.test(b.day) && !Number.isNaN(Date.parse(b.day)) ? b.day : today;
  if (day > tomorrow) return { ok: false, error: "That day has not happened yet." };
  if (b.kind === "talk") {
    const count = Number(b.count);
    if (!Number.isInteger(count) || count < 1 || count > MAX_TALKS) return { ok: false, error: `Enter how many talks, from 1 to ${MAX_TALKS}.` };
    return { ok: true, value: { kind: "talk", count, day } };
  }
  if (b.kind === "note") {
    const text = typeof b.text === "string" ? b.text.trim() : "";
    if (!text) return { ok: false, error: "Write a note first." };
    if (text.length > MAX_NOTE) return { ok: false, error: `Keep a note under ${MAX_NOTE} characters.` };
    return { ok: true, value: { kind: "note", text, day } };
  }
  return { ok: false, error: "Choose talk or note." };
}

export type BoardAgent = {
  id: string; name: string; email: string; active: boolean;
  /** The invite code, which is their username. Null until they have signed in and picked one. */
  code: string | null;
  status: "invited" | "no-code" | "active" | "removed";
  talks: number; brought: number; fullyDone: number; lastLogAt: string | null;
};

/** One row per agent for the lead's board: who they are, their code, and their numbers, with the log totals alongside the signup numbers. */
export function buildBoard(
  agents: { id: string; name: string; email: string; active: boolean; userId: string | null }[],
  userNames: Map<string, string | null>,
  signups: Map<string, { brought: number; fullyDone: number }>,
  logs: { agentId: string; kind: string; count: number; createdAt: Date }[],
): BoardAgent[] {
  return agents.map((a) => {
    const mine = logs.filter((l) => l.agentId === a.id);
    const code = a.userId ? userNames.get(a.userId) ?? null : null;
    const s = (a.userId && signups.get(a.userId)) || { brought: 0, fullyDone: 0 };
    const last = mine.reduce<number | null>((m, l) => (m === null || l.createdAt.getTime() > m ? l.createdAt.getTime() : m), null);
    return {
      id: a.id, name: a.name, email: a.email, active: a.active, code,
      status: !a.active ? "removed" : !a.userId ? "invited" : !code ? "no-code" : "active",
      talks: mine.filter((l) => l.kind === "talk").reduce((t, l) => t + l.count, 0),
      brought: s.brought, fullyDone: s.fullyDone, lastLogAt: last === null ? null : new Date(last).toISOString(),
    };
  });
}

export type SortKey = "name" | "talks" | "brought" | "fullyDone" | "lastLogAt";

/** Sorts the board. Numbers and times go high to low; names go A to Z; ties fall back to the name so the order is stable. */
export function sortBoard(rows: BoardAgent[], key: SortKey, dir: "asc" | "desc" = key === "name" ? "asc" : "desc"): BoardAgent[] {
  const val = (r: BoardAgent) => (key === "lastLogAt" ? (r.lastLogAt ? Date.parse(r.lastLogAt) : -1) : key === "name" ? r.name.toLowerCase() : r[key]);
  return [...rows].sort((x, y) => {
    const a = val(x), b = val(y);
    const c = a < b ? -1 : a > b ? 1 : 0;
    return (dir === "asc" ? c : -c) || x.name.localeCompare(y.name);
  });
}
