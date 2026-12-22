"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/lib/useApi";
import { useMe } from "@/lib/useMe";
import { useToday } from "@/lib/useToday";
import { useVote } from "@/components/VoteCard";
import { useReferral } from "@/components/InviteCard";
import { CTA } from "@/components/HomeSlot";
import { fmtGD } from "@learnit/backend/format";
import { activeAnnouncements, PAID_CONTESTS, PRIZE_NOTICE_DAYS } from "@/lib/announcements";

export type Notice = {
  id: string;
  /** Which small 3D picture goes with it. */
  art: "votes" | "coin" | "flame" | "trophy" | "friend";
  title: string;
  body: string;
  /** The one thing to do about it: a link, or the vote itself. */
  cta?: { label: string; href: string } | { label: string; action: "vote" };
};

type Vouchers = { verified: boolean; vouchers: { amount: string; expiry: number }[] };
type ContestBoard = { contest: { status: "upcoming" | "live" | "ended"; endsAt: string }; me: { verified: boolean; qualified: boolean; prize?: number | null; advice: { text: string; cta: "verify" | "lesson" | "claim" | "invite" | null } } };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "2 days" until the last day, then "5 hours". */
function span(seconds: number) {
  const h = Math.max(1, Math.ceil(seconds / 3600));
  return h >= 48 ? plural(Math.ceil(h / 24), "day", "days") : plural(h, "hour", "hours");
}

const READ_EVENT = "learnit:notifications-read";
const readKey = (userId: string) => `learnit:notifications:read:${userId}`;

/**
 * What needs the person's attention, worked out from records the app already reads (rewards, streak, contest, votes, invites).
 * Nothing is stored on the server: only which ones were read, on this device. A notice comes back as unread when what it says changes
 * (a new day, a new amount, another friend counted), because its id includes that detail.
 */
export function useNotifications() {
  const api = useApi();
  const { data: me } = useMe();
  const { data: today } = useToday();
  const vote = useVote();
  const { enabled: referralsOn, data: referral } = useReferral();
  const verified = !!me?.verified;
  const vouchers = useQuery({ queryKey: ["vouchers"], queryFn: () => api<Vouchers>("/api/vouchers"), enabled: verified, staleTime: 60_000 });
  const contest = useQuery({ queryKey: ["contest"], queryFn: () => api<ContestBoard>("/api/contest"), enabled: verified, staleTime: 60_000 });

  const items = useMemo<Notice[]>(() => {
    // Messages for everyone come first.
    const out: Notice[] = [...activeAnnouncements()];
    const now = Date.now() / 1000;

    const k = vote.ballot?.kind;
    if (verified && !vote.voted && (k === "none-to-add" || k === "top-up" || k === "needs-claim")) {
      out.push({ id: "votes", art: "votes", title: "You have new votes", body: "Put your spare votes behind LearnIt on Flow State.", cta: { label: "Vote", action: "vote" } });
    }

    const ready = (vouchers.data?.vouchers ?? []).filter((v) => v.expiry > now);
    if (ready.length) {
      const total = ready.reduce((n, v) => n + BigInt(v.amount), 0n);
      const soonest = Math.min(...ready.map((v) => v.expiry));
      const urgent = soonest - now < 2 * 86_400;
      out.push({ id: `claim:${total}:${soonest}`, art: "coin", title: `${fmtGD(total)} G$ ready to claim`, body: urgent ? `The oldest reward ends in ${span(soonest - now)}.` : "Claim it in Rewards.", cta: { label: "Claim", href: "/earn" } });
    }

    if (today && today.streak > 0 && !today.todayDone) {
      out.push({ id: `streak:${new Date().toLocaleDateString("en-CA")}`, art: "flame", title: "Your streak ends tonight", body: `One lesson keeps your ${today.streak} day streak going.`, cta: { label: "Take a lesson", href: "/learn" } });
    }

    const c = contest.data;
    if (c && c.contest.status === "live" && c.me.verified && !c.me.qualified) {
      const left = Math.max(0, Math.ceil((Date.parse(c.contest.endsAt) - Date.now()) / 86_400_000));
      const cta = c.me.advice.cta ? CTA[c.me.advice.cta] : null;
      out.push({ id: `contest:${c.contest.endsAt}`, art: "trophy", title: `${plural(left, "day", "days")} left in the contest`, body: c.me.advice.text, ...(cta ? { cta } : {}) });
    }

    // A winner of a contest whose prizes have been sent: tell them, and point to the cash out.
    if (c && c.contest.status === "ended" && c.me.qualified && c.me.prize && PAID_CONTESTS.includes(c.contest.endsAt.slice(0, 10))
      && Date.now() - Date.parse(c.contest.endsAt) < PRIZE_NOTICE_DAYS * 86_400_000) {
      const prize = c.me.prize.toLocaleString("en");
      out.push({ id: `prize:${c.contest.endsAt}:${c.me.prize}`, art: "trophy", title: `You won ${prize} G$`, body: "Your contest prize is in your wallet. Cash it out whenever you are ready.", cta: { label: "Cash out", href: "/cashout" } });
    }

    if (referralsOn && referral && referral.counted > 0) {
      out.push({ id: `invite:${referral.counted}`, art: "friend", title: referral.counted === 1 ? "Your invite counted" : `${referral.counted} of your invites counted`, body: "They verified, claimed G$ and passed a lesson." });
    }
    return out;
  }, [verified, vote.ballot?.kind, vote.voted, vouchers.data, today, contest.data, referralsOn, referral]);

  // Which notices were read, kept on this device only.
  const [read, setRead] = useState<Set<string>>(new Set());
  const key = me ? readKey(me.id) : null;
  useEffect(() => {
    if (!key) return;
    // The bell and the page each hold this list, so one tells the others when it changes (and another tab does it through the storage event).
    const load = () => { try { setRead(new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as string[])); } catch { setRead(new Set()); } };
    load();
    window.addEventListener(READ_EVENT, load); window.addEventListener("storage", load);
    return () => { window.removeEventListener(READ_EVENT, load); window.removeEventListener("storage", load); };
  }, [key]);
  const save = useCallback((next: Set<string>) => {
    setRead(next);
    // Keep the list short: ids of notices that no longer apply are dropped.
    if (key) { try { localStorage.setItem(key, JSON.stringify([...next].slice(-100))); window.dispatchEvent(new Event(READ_EVENT)); } catch { /* storage full or blocked: unread comes back, nothing else breaks */ } }
  }, [key]);
  const markAllRead = useCallback(() => save(new Set([...read, ...items.map((i) => i.id)])), [read, items, save]);
  const unread = items.filter((i) => !read.has(i.id)).length;
  return { items, read, unread, markAllRead, vote };
}
