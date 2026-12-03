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
/** Near the top on a phone, so the on-screen keyboard does not cover the field; centred on a larger screen. Scrolls if it is taller than the screen. */
const panel = "fixed left-1/2 top-4 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 overflow-y-auto rounded-card border border-line bg-surface p-4 shadow-float focus:outline-none sm:top-1/2 sm:-translate-y-1/2 sm:p-5";
const input = `${fieldClass} max-sm:!text-base`;
const menuItem = "flex min-h-10 cursor-pointer select-none items-center rounded-lg px-3 py-2 text-[13px] text-ink outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-sunken";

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
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild><Button variant="outline" size="sm" className="max-sm:h-11">Cancel</Button></AlertDialog.Cancel>
            <Button variant="secondary" size="sm" className="max-sm:h-11" loading={busy} onClick={onConfirm}>{action}</Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export type AddedAgent = { id: string; code: string; restored: boolean };

/** The lead adds an agent by name and the email they will sign in with. The code is optional: left empty, one is made from the name. */
export function AddAgentDialog({ trigger, onAdded }: { trigger: ReactNode; onAdded: (a: AddedAgent, name: string) => void }) {
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const add = useMutation({
    mutationFn: () => api<AddedAgent>("/api/partners/blocstreet/agents", { method: "POST", body: JSON.stringify({ name, email, code }) }),
    onSuccess: (r) => { onAdded(r, name.trim()); setName(""); setEmail(""); setCode(""); setOpen(false); },
  });
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) add.reset(); }}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content className={panel}>
          <Dialog.Title className="text-[17px] font-semibold text-ink">Add an agent</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">They get their link as soon as you add them, and they do not need a LearnIt account first. The email is for signing in to this dashboard.</Dialog.Description>
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (name.trim() && email.trim()) add.mutate(); }}>
            <div><label htmlFor="agent-name" className="text-sm font-medium text-ink">Name</label><input id="agent-name" className={`${input} mt-1`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus /></div>
            <div><label htmlFor="agent-email" className="text-sm font-medium text-ink">Email</label><input id="agent-email" type="email" className={`${input} mt-1`} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></div>
            <div>
              <label htmlFor="agent-code" className="text-sm font-medium text-ink">Code <span className="font-normal text-muted">(optional)</span></label>
              <input id="agent-code" className={`${input} mt-1`} value={code} maxLength={20} placeholder="Made from the name if empty, like ada" onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} autoComplete="off" spellCheck={false} aria-describedby="agent-code-hint" />
              <p id="agent-code-hint" className="mt-1 text-xs text-muted">3 to 20 letters, numbers or underscores. This is what comes after ?ref= in their link.</p>
            </div>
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

/** Changes an agent's code. Links already shared with the old code stop counting, so this says so before it does anything. */
export function ChangeCodeDialog({ agent, onOpenChange, onChanged }: { agent: { id: string; name: string; code: string } | null; onOpenChange: (o: boolean) => void; onChanged: (code: string) => void }) {
  const api = useApi();
  const [value, setValue] = useState("");
  const [seen, setSeen] = useState<string | null>(null);
  if ((agent?.id ?? null) !== seen) { setSeen(agent?.id ?? null); setValue(agent?.code ?? ""); }
  const change = useMutation({
    mutationFn: () => api<{ code: string }>(`/api/partners/blocstreet/agents/${agent!.id}`, { method: "PATCH", body: JSON.stringify({ code: value }) }),
    onSuccess: (r) => { onChanged(r.code); onOpenChange(false); },
  });
  return (
    <Dialog.Root open={!!agent} onOpenChange={(o) => { onOpenChange(o); if (!o) change.reset(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} />
        <Dialog.Content className={panel}>
          <Dialog.Title className="text-[17px] font-semibold text-ink">Change {agent?.name}&apos;s code</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-muted">The link changes too. Anyone who already has the old link will no longer count for this agent, so only change it before the link is shared.</Dialog.Description>
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (value && value !== agent?.code) change.mutate(); }}>
            <div><label htmlFor="new-code" className="text-sm font-medium text-ink">New code</label><input id="new-code" className={`${input} mt-1`} value={value} maxLength={20} onChange={(e) => setValue(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} autoComplete="off" spellCheck={false} autoFocus /></div>
            {change.isError && <Notice tone="danger">{change.error instanceof Error ? change.error.message : "Could not change that code."}</Notice>}
            <div className="flex justify-end gap-2 pt-1">
              <Dialog.Close asChild><Button type="button" variant="outline" size="sm">Cancel</Button></Dialog.Close>
              <Button type="submit" variant="secondary" size="sm" loading={change.isPending} disabled={!value || value === agent?.code}>Change code</Button>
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
        <button type="button" aria-label={label} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-sunken sm:h-8 sm:w-8 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 data-[state=open]:bg-sunken">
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
