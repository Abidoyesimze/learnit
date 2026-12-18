"use client";
import Link from "next/link";
import { Bell } from "@/components/icons";
import { cn } from "@/lib/cn";
import { useNotifications } from "@/lib/useNotifications";

/** The bell: a link to Notifications, with a small coral dot while something is unread. */
export function NotificationBell({ className, label = false }: { className?: string; label?: boolean }) {
  const { unread } = useNotifications();
  return (
    <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      className={cn("relative inline-flex items-center gap-3 text-ink-2 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15", label ? "h-11 rounded-xl px-3 text-[15px] font-medium hover:bg-sunken" : "h-10 w-10 justify-center rounded-full hover:bg-sunken", className)}>
      <span className="relative inline-flex">
        <Bell size={label ? 20 : 22} aria-hidden />
        {unread > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-coral-600 ring-2 ring-canvas" />}
      </span>
      {label && <span>Notifications</span>}
    </Link>
  );
}
