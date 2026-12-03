"use client";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";

export type PillUser = { name: string; email: string | null; role: "lead" | "agent" };

const initials = (u: PillUser) => {
  const src = u.role === "lead" && u.email ? u.email : u.name;
  const words = src.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words.length > 1 ? words[1][0] : "")).toUpperCase();
};

/**
 * Who is signed in, as a pill: a round initial, the name and role (hidden on a phone, where the initial alone is enough), and a menu with the email and
 * Sign out. Radix handles focus, the arrow keys and Escape. The button is at least 40px tall so it is easy to hit with a thumb.
 */
export function UserPill({ user, onSignOut }: { user: PillUser; onSignOut: () => void }) {
  const role = user.role === "lead" ? "Team lead" : "Agent";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" aria-label={`Account menu for ${user.name}`} className="group flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-2.5 text-left shadow-card transition-colors hover:bg-sunken focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 data-[state=open]:bg-sunken sm:pr-3">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-sage-100 text-xs font-semibold text-sage-700">{initials(user)}</span>
          <span className="hidden min-w-0 sm:block">
            <span className="block max-w-[150px] truncate text-[13px] font-medium leading-tight text-ink">{user.name}</span>
            <span className="block text-[11px] leading-tight text-muted">{role}</span>
          </span>
          <span aria-hidden className="text-[11px] text-muted transition-transform group-data-[state=open]:rotate-180">▾</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} collisionPadding={12} className="z-50 w-[min(18rem,calc(100vw-1.5rem))] rounded-input border border-line bg-surface p-1.5 shadow-raised">
          <div className="px-3 pb-2.5 pt-2">
            <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
            {user.email && <p className="mt-0.5 break-all text-xs text-muted">{user.email}</p>}
            <p className="mt-1.5 inline-block rounded-full bg-sage-50 px-2 py-0.5 text-[11px] font-medium text-sage-700">{role}</p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item onSelect={onSignOut} className="flex min-h-10 cursor-pointer select-none items-center rounded-lg px-3 text-sm text-ink outline-none data-[highlighted]:bg-sunken">Sign out</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
