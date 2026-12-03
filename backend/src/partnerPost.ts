import type { PartnerStats } from "./partner";

const n = (v: number) => v.toLocaleString("en");
const s = (v: number, one: string, many: string) => `${n(v)} ${v === 1 ? one : many}`;

/**
 * A short post for X from the day's numbers. It uses only figures the dashboard shows, with the same definitions, and says nothing about rewards.
 * It is a draft: a person edits it and posts it. Stays under 280 characters, dropping the lines that matter least first.
 */
export function draftPost(st: Pick<PartnerStats, "day" | "brought" | "fullyDone" | "funnel">, o: { talks: number; agents: number }): string {
  if (st.brought === 0) return `Day ${st.day} of LearnIt × Blocstreet. ${s(o.agents, "agent is", "agents are")} out talking to people. First signups soon.`;
  const lines = [
    `Day ${st.day} of LearnIt × Blocstreet.`,
    `${s(st.brought, "person", "people")} signed up with ${o.agents === 1 ? "an agent" : `our ${n(o.agents)} agents`}.`,
    `${n(st.funnel.lesson)} passed a first lesson. ${n(st.fullyDone)} fully onboarded.`,
    o.talks > 0 ? `${s(o.talks, "conversation", "conversations")} so far.` : "",
  ].filter(Boolean);
  for (let k = lines.length; k >= 2; k--) {
    const text = lines.slice(0, k).join(" ");
    if (text.length <= 280) return text;
    if (k === 3) lines.splice(3, 1);
  }
  return lines.slice(0, 2).join(" ").slice(0, 280);
}
