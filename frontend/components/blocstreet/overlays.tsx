"use client";
import { useState, type ReactNode } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import { useMutation } from "@tanstack/react-query";
import { Button, Notice, fieldClass } from "@/components/ui";
import { useApi } from "@/lib/useApi";

const overlay = "fixed inset-0 z-40 bg-ink/40";
const panel = "fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-card border border-line bg-surface p-5 shadow-float focus:outline-none";
const menuItem = "flex cursor-pointer select-none items-center rounded-lg px-3 py-2 text-[13px] text-ink outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-sunken";

/** A small "what does this mean" tooltip. Wrap the text that needs explaining; it also opens on keyboard focus. */
export function Hint({ text, children }: { text: string; children: ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={150}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild><span tabIndex={0} className="cursor-help underline decoration-dotted decoration-muted/60 underline-offset-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 rounded">{children}</span></Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content sideOffset={6} className="z-50 max-w-[260px] rounded-input bg-ink px-3 py-2 text-[13px] leading-snug text-canvas shadow-float">{text}<Tooltip.Arrow className="fill-ink" /></Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

/** Asks before removing someone. A removed agent loses access; their log and the people they brought stay. */
export function ConfirmDialog({ open, onOpenChange, title, body, action, onConfirm, busy }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; body: string; action: string; onConfirm: () => void; busy?: boolean;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlay} />
        <AlertDialog.Content className={panel}>
          <AlertDialog.Title className="text-[17px] font-semibold text-ink">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-muted">{body}</AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild><Button variant="outline" size="sm">Cancel</Button></AlertDialog.Cancel>
            <Button variant="secondary" size="sm" loading={busy} onClick={onConfirm}>{action}</Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/** The lead adds an agent by the email they will sign in with. */
export function AddAgentDialog({ trigger, onAdded }: { trigger: ReactNode; onAdded: () => void }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const add = useMutation({
    mutationFn: () => api<{ id: string; restored: boolean }>("/api/partners/blocstreet/agents", { method: "POST", body: JSON.stringify({ name, email }) }),
    onSuccess: () => { setName(""); setEmail(""); setOpen(false); onAdded(); },
  });
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) add.reset(); }}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content className={panel}>
          <Dialog.Title className="text-[17px] font-semibold text-ink">Add an agent</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">Use the email they will sign in with. After their first sign-in they get a personal link to share.</Dialog.Description>
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (name.trim() && email.trim()) add.mutate(); }}>
            <div><label htmlFor="agent-name" className="text-sm font-medium text-ink">Name</label><input id="agent-name" className={`${fieldClass} mt-1`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus /></div>
            <div><label htmlFor="agent-email" className="text-sm font-medium text-ink">Email</label><input id="agent-email" type="email" className={`${fieldClass} mt-1`} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></div>
            {add.isError && <Notice tone="danger">{add.error instanceof Error ? add.error.message : "Could not add that agent."}</Notice>}
            <div className="flex justify-end gap-2 pt-1">
              <Dialog.Close asChild><Button type="button" variant="outline" size="sm">Cancel</Button></Dialog.Close>
              <Button type="submit" variant="secondary" size="sm" loading={add.isPending} disabled={!name.trim() || !email.trim()}>Add agent</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export type MenuAction = { label: string; onSelect: () => void; disabled?: boolean };

/** The "…" menu on a table row. Radix handles focus, arrow keys and Escape. */
export function RowMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button type="button" aria-label={label} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 data-[state=open]:bg-sunken">
          <span aria-hidden className="text-lg leading-none">⋯</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[170px] rounded-input border border-line bg-surface p-1 shadow-raised">
          {actions.map((a) => <DropdownMenu.Item key={a.label} disabled={a.disabled} onSelect={a.onSelect} className={menuItem}>{a.label}</DropdownMenu.Item>)}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
