"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/useAuth";
import { useApi } from "@/lib/useApi";
import { ChevronRight } from "@/components/icons";
import { useMe } from "@/lib/useMe";
import { short } from "@learnit/backend/format";
import { soundEnabled, setSoundEnabled } from "@/lib/sounds";
import { langOf } from "@/lib/languages";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { EditProfileSheet } from "@/components/EditProfileSheet";
import { ReminderRow } from "@/components/ReminderCard";
import { Sk } from "@/components/Skeletons";
import { useAuthGate } from "@/components/useAuthGate";
import { cn } from "@/lib/cn";

const rowClass = "flex min-h-[52px] w-full items-center gap-3 rounded-input py-2 text-left transition-colors duration-100 hover:bg-sunken/60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15";

/** One row, one tap: a label (with an optional line under it) and its value, switch or arrow on the right. No box, no icon square. */
function Row({ label, sub, value, onClick, href, end }: { label: ReactNode; sub?: string; value?: ReactNode; onClick?: () => void; href?: string; end?: ReactNode }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-base text-ink">{label}</span>
        {sub && <span className="block text-[13px] text-muted">{sub}</span>}
      </span>
      {value && <span className="shrink-0 text-[15px] text-muted">{value}</span>}
      {end ?? ((onClick || href) && <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />)}
    </>
  );
  if (href) return <Link href={href} className={rowClass}>{inner}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={rowClass}>{inner}</button>;
  return <div className={cn(rowClass, "hover:bg-transparent")}>{inner}</div>;
}

/** A section groups by space, with a small grey heading. */
function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-1 text-[13px] font-semibold text-muted">{title}</h2>
      {children}
    </section>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={cn("relative h-[26px] w-11 shrink-0 rounded-full transition-colors duration-150", on ? "bg-sage-500" : "bg-line-strong")}>
      <span className={cn("absolute top-[3px] h-5 w-5 rounded-full bg-white shadow-sm transition-[left] duration-150", on ? "left-[21px]" : "left-[3px]")} />
    </button>
  );
}

/** Settings as a plain list grouped by space: profile, learning, account. One tap changes each thing. The wallet appears here and nowhere else. */
export default function Settings() {
  const ok = useAuthGate();
  const { logout } = useAuth();
  const api = useApi();
  const { data: me } = useMe();
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sounds, setSounds] = useState(() => (typeof window === "undefined" ? true : soundEnabled()));
  const [chatCleared, setChatCleared] = useState(false);

  if (!ok || !me) {
    return (
      <AppShell width="narrow">
        <div className="grid gap-6" aria-hidden><Sk className="h-8 w-40 rounded-lg" /><Sk className="h-48 w-full rounded-card" /><Sk className="h-20 w-full rounded-card" /></div>
      </AppShell>
    );
  }
  const name = me.displayName || (me.username ? `@${me.username}` : "Your profile");

  async function copy() {
    try { await navigator.clipboard.writeText(me!.wallet); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the address is on screen, so it can be copied by hand */ }
  }
  async function clearChat() {
    // The saved conversation with Joe, in both languages. Kept for 30 days otherwise.
    await Promise.all(["fr", "es"].map((l) => api(`/api/chat/history?lang=${l}`, { method: "DELETE" }).catch(() => {})));
    try { sessionStorage.removeItem("learnit:chat:fr"); sessionStorage.removeItem("learnit:chat:es"); } catch { /* private mode */ }
    setChatCleared(true);
  }
  const until = me.verifiedUntil ? new Date(me.verifiedUntil).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <AppShell width="narrow">
      <div className="grid gap-8">
        <h1 className="font-display text-display-md tracking-[-0.02em] text-ink">Settings</h1>

        <button type="button" onClick={() => setEditing(true)} className={cn(rowClass, "gap-3.5")}>
          <Avatar src={me.avatarUrl} name={name} size={48} />
          <span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold text-ink">{name}</span><span className="block text-sm text-muted">Edit profile</span></span>
          <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
        </button>

        <Section id="learning" title="Learning">
          <Row label="Course" value={langOf(me.course).english} href="/language" />
          <ReminderRow plain />
          <Row label="Lesson sounds" end={<Switch on={sounds} label="Lesson sounds" onChange={(v) => { setSounds(v); setSoundEnabled(v); }} />} />
        </Section>

        <Section id="account" title="Account">
          <Row label="Username" value={me.username ? `@${me.username}` : "Add"} onClick={() => setEditing(true)} />
          <Row label={copied ? "Address copied" : "Wallet address"} value={<span className="font-mono text-[13px]">{short(me.wallet)}</span>} onClick={copy} end={<span />} />
          {me.verified
            ? <Row label="GoodDollar" sub={until ? `Verified until ${until}` : undefined} value="Verified" />
            : <Row label="Verify with GoodDollar" sub="Needed to earn G$ and stake" href="/home" />}
          <Row label="Saved chat with Joe" sub="Kept for 30 days" value={chatCleared ? "Cleared" : undefined} onClick={chatCleared ? undefined : () => void clearChat()} end={chatCleared ? <span /> : <span className="text-[15px] font-semibold text-coral-700">Clear</span>} />
        </Section>

        <div>
          <button type="button" onClick={() => void logout()} className="inline-flex h-11 items-center text-base font-semibold text-coral-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15">Sign out</button>
        </div>
      </div>
      <EditProfileSheet open={editing} onClose={() => setEditing(false)} />
    </AppShell>
  );
}
