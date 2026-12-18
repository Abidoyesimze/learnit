"use client";
import Link from "next/link";
import { Bubble3D, Coin3D, Flame3D, Heart3D, Star3D, Trophy3D } from "@/components/art/Objects";
import { AppShell } from "@/components/AppShell";
import { useAuthGate } from "@/components/useAuthGate";
import { Button, buttonClass } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useNotifications, type Notice } from "@/lib/useNotifications";

const ART: Record<Notice["art"], (p: { size: number }) => React.ReactNode> = {
  votes: (p) => <Star3D {...p} />, coin: (p) => <Coin3D {...p} />, flame: (p) => <Flame3D {...p} />, trophy: (p) => <Trophy3D {...p} />, friend: (p) => <Heart3D {...p} />,
};

/** What needs you, worked out from your own records. Only which ones you have read is kept, on this device. */
export default function Notifications() {
  const ok = useAuthGate();
  const { items, read, unread, markAllRead, vote } = useNotifications();
  if (!ok) return null;
  return (
    <AppShell width="narrow">
      <header className="flex items-end justify-between gap-4">
        <h1 className="font-display text-display-md text-ink sm:text-[2rem]">Notifications</h1>
        {unread > 0 && <button type="button" onClick={markAllRead} className="h-10 rounded-xl px-3 text-sm font-bold text-ink-2 transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15">Mark all read</button>}
      </header>

      {items.length === 0 ? (
        <p className="mt-10 text-[15px] text-muted">You are all caught up. New things show up here when they need you.</p>
      ) : (
        <ul className="mt-8 grid gap-8">
          {items.map((n) => {
            const isNew = !read.has(n.id);
            const Art = ART[n.art];
            return (
              <li key={n.id} className="flex items-start gap-4">
                <Art size={44} />
                <div className="min-w-0 flex-1">
                  <p className={cn("flex items-center gap-2 text-base text-ink", isNew ? "font-bold" : "font-semibold")}>
                    {isNew && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-coral-600" />}
                    <span>{n.title}{isNew && <span className="sr-only">, new</span>}</span>
                  </p>
                  <p className="mt-0.5 text-[15px] leading-snug text-ink-2">{n.body}</p>
                  {n.cta && (
                    <div className="mt-3">
                      {"href" in n.cta
                        ? <Link href={n.cta.href} className={buttonClass({ variant: "outline", size: "sm" })}>{n.cta.label}</Link>
                        : <Button variant="outline" size="sm" onClick={() => void vote.onVote()} loading={vote.isPending || vote.claiming}>{n.cta.label}</Button>}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
