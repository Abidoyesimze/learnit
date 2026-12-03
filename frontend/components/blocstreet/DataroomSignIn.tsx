"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { Check, Mail } from "@/components/icons";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui";
import { useAuth } from "@/lib/useAuth";

/** The frame both screens share: the LearnIt logo, the product name, and one centred card on the page colour. */
function Frame({ children }: { children: ReactNode }) {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "/";
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3">
          <Link href={site} aria-label="LearnIt home"><Logo /></Link>
          <span aria-hidden className="h-5 w-px bg-line-strong" />
          <span className="text-eyebrow uppercase text-muted">Dataroom</span>
        </div>
        <div className="mt-6 rounded-card border border-line bg-surface p-6 shadow-raised sm:p-7">{children}</div>
        <p className="mt-5 text-center text-xs text-muted">Private to the Blocstreet team and its agents.</p>
      </div>
    </main>
  );
}

const WHO: [string, string][] = [
  ["Team lead", "See every agent, add and remove agents, and read the field notes."],
  ["Agent", "Get your own link, see the people you brought in, and log your talks and notes."],
];

/** Signed out. Email only: an agent is matched by the email their lead added, and a wallet-only sign-in has no email to match. */
export function DataroomSignIn({ busy = false }: { busy?: boolean }) {
  const { login } = useAuth();
  return (
    <Frame>
      <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] text-ink">Sign in to the Dataroom</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">Numbers, people and field notes from the LearnIt and Blocstreet partnership, in one place.</p>

      <ul className="mt-5 space-y-3" aria-label="Who this is for">
        {WHO.map(([who, what]) => (
          <li key={who} className="flex gap-3">
            <span aria-hidden className="mt-0.5 inline-grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sage-100 text-sage-700"><Check size={12} /></span>
            <p className="text-sm leading-relaxed text-ink-2"><span className="font-semibold text-ink">{who}.</span> {what}</p>
          </li>
        ))}
      </ul>

      <Button size="lg" icon={Mail} block loading={busy} className="mt-6" onClick={() => login({ loginMethods: ["email"] })}>Continue with email</Button>
      <p className="mt-3 text-[13px] leading-relaxed text-muted">Use the email your lead added. You do not need a LearnIt account first, and we will send a short code to that email.</p>
    </Frame>
  );
}

/** Signed in, but this email is not the lead's and has not been added as an agent. */
export function NotOnTeam({ message }: { message?: string }) {
  const { logout, login } = useAuth();
  return (
    <Frame>
      <h1 className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] text-ink">This email is not on the team</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{message || "Ask your lead to add the email you signed in with, then try again."}</p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button size="lg" block onClick={async () => { await logout(); login({ loginMethods: ["email"] }); }}>Use a different email</Button>
        <Button size="lg" variant="outline" block onClick={() => window.location.reload()}>Try again</Button>
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-muted">Already told your lead? Tell them the email you used. It has to match exactly, apart from capital letters.</p>
    </Frame>
  );
}
