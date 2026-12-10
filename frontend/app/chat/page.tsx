"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { erc20Abi, formatUnits, parseUnits } from "viem";
import { Coins, SendHorizontal, Sparkles } from "@/components/icons";
import { AppShell } from "@/components/AppShell";
import { Badge, Button, Card, Notice, PageHeader, fieldClass } from "@/components/ui";
import { Sheet } from "@/components/ui/Sheet";
import { PartnerAvatar } from "@/components/PartnerAvatar";
import { VerifyCard } from "@/components/VerifyCard";
import { cn } from "@/lib/cn";
import type { ChatMessage, ChatReply, Credits } from "@/lib/chat";
import { useAuthGate } from "@/components/useAuthGate";
import { useMe } from "@/lib/useMe";
import { useApi, ApiError } from "@/lib/useApi";
import { langOf } from "@/lib/languages";
import { friendlyError } from "@/lib/txErrors";
import { useBalances } from "@/lib/useBalances";

// Shown while chat is not live, so people can see how corrections will look. Not a real conversation.
const EXAMPLE: Record<"fr" | "es", ChatMessage[]> = {
  fr: [
    { id: "a1", role: "assistant", text: "Bonjour ! Comment s'est passée ta journée ?" },
    { id: "u1", role: "user", text: "Je suis allé au marché et j'ai acheté des pommes rouge.", correction: { wrong: "rouge", right: "rouges", why: "An adjective agrees with its noun. Pommes is plural, so the adjective takes an s." } },
    { id: "a2", role: "assistant", text: "Super ! Et qu'est-ce que tu as fait avec les pommes rouges ?" },
  ],
  es: [
    { id: "a1", role: "assistant", text: "¡Hola! ¿Cómo estuvo tu día?" },
    { id: "u1", role: "user", text: "Yo soy cansado hoy.", correction: { wrong: "soy cansado", right: "estoy cansado", why: "Use estar for how you feel right now. Ser is for things that stay the same." } },
    { id: "a2", role: "assistant", text: "Descansa un poco. ¿Qué hiciste hoy?" },
  ],
};

// The partner's first line. Free: it is not sent to the AI.
const OPENER: Record<"fr" | "es", string> = {
  fr: "Bonjour ! Je m'appelle Joe. Comment ça va aujourd'hui ?",
  es: "¡Hola! Me llamo Joe. ¿Cómo estás hoy?",
};

const newId = () => Math.random().toString(36).slice(2);

export default function Chat() {
  const ok = useAuthGate();
  const api = useApi();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const lang = langOf(me?.course ?? "fr");
  const code = lang.code as "fr" | "es";

  const credits = useQuery({ queryKey: ["chat-credits"], enabled: ok, queryFn: () => api<Credits>("/api/chat/credits"), staleTime: 30_000, retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2 });
  const notVerified = credits.error instanceof ApiError && credits.error.body.code === "not-verified";
  const live = credits.data?.enabled === true;

  // The conversation lives in this tab only, kept per language so a refresh does not lose it.
  const storeKey = `learnit:chat:${code}`;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  useEffect(() => {
    let saved: ChatMessage[] | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(storeKey) ?? "null"); } catch { /* start fresh */ }
    setMessages(saved?.length ? saved : [{ id: "opener", role: "assistant", text: OPENER[code] }]);
  }, [storeKey, code]);
  useEffect(() => { if (messages.length) sessionStorage.setItem(storeKey, JSON.stringify(messages)); }, [messages, storeKey]);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [buyOpen, setBuyOpen] = useState(false);
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, sending]);

  const balance = credits.data?.balance ?? 0;
  const cost = credits.data?.cost.text ?? 1;
  const maxChars = credits.data?.maxChars ?? 500;
  const outOfCredits = live && balance < cost;
  const setBalance = (b: number) => qc.setQueryData<Credits>(["chat-credits"], (c) => (c ? { ...c, balance: b } : c));

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || outOfCredits) return;
    const mine: ChatMessage = { id: newId(), role: "user", text };
    const history = [...messages, mine];
    setMessages(history); setDraft(""); setErr(null); setSending(true);
    try {
      const r = await api<ChatReply>("/api/chat", { method: "POST", body: JSON.stringify({ messages: history.map(({ role, text }) => ({ role, text })) }) });
      setMessages((m) => [...m.map((x) => (x.id === mine.id ? { ...x, correction: r.correction } : x)), { id: newId(), role: "assistant", text: r.reply }]);
      setBalance(r.balance);
    } catch (e) {
      // The message did not count: take it back out so the learner can send it again.
      setMessages((m) => m.filter((x) => x.id !== mine.id)); setDraft(text);
      if (e instanceof ApiError && typeof e.body.balance === "number") setBalance(e.body.balance);
      if (e instanceof ApiError && e.body.code === "no-credits") setBuyOpen(true);
      else setErr(e instanceof ApiError && e.status < 500 ? e.message : "Your partner could not answer just now. Your credit was not used, so try again.");
    } finally { setSending(false); }
  }

  function restart() {
    sessionStorage.removeItem(storeKey);
    setMessages([{ id: "opener", role: "assistant", text: OPENER[code] }]); setErr(null);
  }

  if (!ok) return null;
  const shown = live ? messages : EXAMPLE[code];

  return (
    <AppShell width="narrow">
      {/* The page fills the screen like a messaging app: a short header, then the conversation takes the rest, with the input at the bottom.
          The heights take off the shell's own padding (and the top and bottom bars on small screens). */}
      <div className="flex h-[calc(100dvh-13rem)] min-h-[28rem] flex-col lg:h-[calc(100dvh-6.5rem)]">
      <PageHeader
        eyebrow={lang.english}
        title="Chat"
        action={live
          ? <Button variant="outline" size="sm" icon={Coins} onClick={() => setBuyOpen(true)} aria-label={`${balance} credits. Buy credits`}><span className="font-mono tabular-nums">{balance}</span>&nbsp;credits</Button>
          : credits.isSuccess && <Badge tone="coral" icon={Sparkles} className="px-3 py-1 text-sm">Coming soon</Badge>}
      />

      {notVerified && <div className="mt-6 shrink-0"><VerifyCard /></div>}
      {credits.isError && !notVerified && <Notice tone="danger" className="mt-6 shrink-0" action={<Button size="sm" variant="outline" onClick={() => void credits.refetch()}>Try again</Button>}>We could not load your chat credits.</Notice>}
      {live && credits.data!.trial > 0 && <Notice tone="success" className="mt-6 shrink-0" title={`${credits.data!.trial} free credits to start`}>Each message costs {cost} credit. Try it out, and buy more when you run out.</Notice>}

      <Card className="mt-6 flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-3">
            <PartnerAvatar size={40} />
            <div>
              <p className="text-[15px] font-semibold text-ink">Joe</p>
              <p className="text-xs text-muted">{live ? `Your ${lang.english} partner · ${cost} credit a message` : `Your future ${lang.english} partner · example, not live`}</p>
            </div>
          </div>
          {live && messages.length > 1 && <Button variant="ghost" size="sm" onClick={restart}>New chat</Button>}
        </div>

        <ol className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-6" aria-label={live ? "Conversation" : "Example conversation"} aria-live="polite">
          {shown.map((m) => (
            <li key={m.id} className={cn("flex flex-col gap-2", m.role === "user" ? "items-end" : "items-start")}>
              <div className={cn("flex max-w-[85%] items-end gap-2", m.role === "user" && "w-full justify-end")}>
              {m.role !== "user" && <PartnerAvatar size={28} className="mb-0.5" />}
              <p lang={code} className={cn("whitespace-pre-wrap rounded-card px-4 py-3 text-[15px] leading-relaxed",
                m.role === "user" ? "rounded-br-md bg-ink text-white" : "rounded-bl-md border border-line bg-surface text-ink")}>{m.text}</p>
              </div>
              {m.correction && (
                <div className="ml-9 max-w-[85%] rounded-input bg-sage-50 px-4 py-3 text-sm ring-1 ring-inset ring-sage-100">
                  <p className="font-medium text-ink">
                    <span lang={code} className="text-muted line-through">{m.correction.wrong}</span>
                    <span aria-hidden className="mx-2 text-muted">to</span><span className="sr-only"> corrected to </span>
                    <span lang={code} className="font-semibold text-sage-700">{m.correction.right}</span>
                  </p>
                  <p className="mt-1 text-pretty leading-relaxed text-ink-2">{m.correction.why}</p>
                </div>
              )}
            </li>
          ))}
          {sending && (
            <li className="flex items-end gap-2" aria-label="Joe is writing">
              <PartnerAvatar size={28} className="mb-0.5" />
              <p className="flex gap-1 rounded-card rounded-bl-md border border-line bg-surface px-4 py-4" aria-hidden>
                {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />)}
              </p>
            </li>
          )}
          <li ref={end} aria-hidden />
        </ol>

        <div className="shrink-0 border-t border-line bg-canvas/50 p-3">
          {err && <Notice tone="danger" className="mb-3">{err}</Notice>}
          {outOfCredits ? (
            <Notice tone="warning" title="Out of credits" action={<Button size="sm" icon={Coins} onClick={() => setBuyOpen(true)}>Buy credits</Button>}>Buy a pack to keep chatting. Your conversation stays here.</Notice>
          ) : (
            <form className="flex items-center gap-2" onSubmit={send}>
              <label htmlFor="chat-input" className="sr-only">Your message</label>
              <input id="chat-input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={maxChars} disabled={!live || sending}
                placeholder={live ? `Write in ${lang.english}` : "Chat opens soon"} autoComplete="off" lang={code} className={cn(fieldClass, "h-12 flex-1")} />
              <Button type="submit" disabled={!live || sending || !draft.trim()} aria-label="Send message" icon={SendHorizontal} className="h-12 w-12 shrink-0 px-0" />
            </form>
          )}
          {live && !outOfCredits && <p className="mt-2 px-1 text-xs text-muted">Voice messages are coming later.</p>}
        </div>
      </Card>
      </div>

      {credits.data && <BuySheet open={buyOpen} onClose={() => setBuyOpen(false)} credits={credits.data} onBought={setBalance} />}
    </AppShell>
  );
}

type Step = null | "wallet" | "network" | "adding";
const STEP_TEXT: Record<Exclude<Step, null>, string> = { wallet: "Confirm in your wallet", network: "Waiting for the network", adding: "Adding your credits" };

/** Packs to buy. One G$ payment straight to the LearnIt treasury, then the server checks it on-chain and adds the credits. */
function BuySheet({ open, onClose, credits, onBought }: { open: boolean; onClose: () => void; credits: Credits; onBought: (balance: number) => void }) {
  const api = useApi();
  const pc = usePublicClient();
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const [step, setStep] = useState<Step>(null);
  const [busyPack, setBusyPack] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [pendingTx, setPendingTx] = useState<`0x${string}` | null>(null);
  // The wallet's G$, so a pack it cannot pay for says so before anything is sent. undefined while loading or if the read failed.
  const balances = useBalances();
  const gd = balances.data?.gd;
  const short = (priceG: string) => gd !== undefined && gd < parseUnits(priceG, 18);
  const gdText = (wei: bigint) => Math.floor(Number(formatUnits(wei, 18))).toLocaleString();

  /** Asks the server to credit a payment, waiting a little while the network catches up. */
  async function claim(hash: `0x${string}`) {
    setStep("adding");
    for (let i = 0; ; i++) {
      try {
        const r = await api<{ credits: number; balance: number }>("/api/chat/credits", { method: "POST", body: JSON.stringify({ txHash: hash }) });
        onBought(r.balance); setDone(r.credits); setPendingTx(null); return;
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404) || i >= 5) throw e;
        await new Promise((ok) => setTimeout(ok, 2000));
      }
    }
  }

  async function buy(pack: NonNullable<Credits["packs"]>[number]) {
    if (!pc || !address || !credits.treasury) { setErr("Connect your wallet first."); return; }
    setErr(null); setDone(null); setBusyPack(pack.id);
    try {
      const value = parseUnits(pack.priceG, 18);
      // Check the balance as it is now, not as it was when the sheet opened.
      const have = await pc.readContract({ address: credits.token, abi: erc20Abi, functionName: "balanceOf", args: [address] }).catch(() => undefined);
      if (have !== undefined && have < value) {
        setErr(`Not enough G$. This pack costs ${Number(pack.priceG).toLocaleString()} G$ and your wallet has ${gdText(have)} G$. Nothing was sent. Add G$ to your wallet or pick a smaller pack.`);
        void balances.refetch();
        return;
      }
      const { request } = await pc.simulateContract({ account: address, address: credits.token, abi: erc20Abi, functionName: "transfer", args: [credits.treasury, value] });
      setStep("wallet");
      const hash = await writeContractAsync(request);
      setPendingTx(hash);
      setStep("network");
      const r = await pc.waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error("The payment did not go through. Your G$ stayed in your wallet.");
      await claim(hash);
      void balances.refetch();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : friendlyError(e));
    } finally { setStep(null); setBusyPack(null); }
  }

  async function retryClaim() {
    if (!pendingTx) return;
    setErr(null);
    try { await claim(pendingTx); } catch (e) { setErr(e instanceof ApiError ? e.message : friendlyError(e)); } finally { setStep(null); }
  }

  const close = () => { if (!step) { setErr(null); setDone(null); onClose(); } };

  return (
    <Sheet open={open} onClose={close} title="Buy credits">
      <p className="text-sm text-ink-2">You have <span className="font-mono font-semibold tabular-nums text-ink">{credits.balance}</span> credits. Each text message costs {credits.cost.text}.</p>
      {gd !== undefined && <p className="mt-1 text-sm text-ink-2">Your wallet has <span className="font-mono font-semibold tabular-nums text-ink">{gdText(gd)}</span> G$.</p>}
      {done !== null && <Notice tone="success" className="mt-4" title={done > 0 ? `${done} credits added` : "Already added"}>{done > 0 ? "You are ready to keep chatting." : "That payment was counted before, so your balance is up to date."}</Notice>}
      {err && (
        <Notice tone="danger" className="mt-4" action={pendingTx && !step ? <Button size="sm" variant="outline" onClick={retryClaim}>Check my payment again</Button> : undefined}>
          {err}{pendingTx ? " Your payment went through, so your credits are safe." : ""}
        </Notice>
      )}
      {credits.packs ? (
        <ul className="mt-4 grid gap-3">
          {credits.packs.map((p) => (
            <li key={p.id}>
              {/* A pack the wallet cannot pay for stays tappable (the balance may have just changed) but says so up front. */}
              <button type="button" disabled={!!step} onClick={() => buy(p)}
                className={cn("flex w-full items-center justify-between gap-4 rounded-card border px-4 py-4 text-left transition hover:border-control active:scale-[0.99] disabled:cursor-not-allowed",
                  busyPack === p.id ? "border-coral-600 bg-coral-50" : "border-line bg-surface disabled:opacity-60")}>
                <span>
                  <span className="block font-mono text-xl font-semibold tabular-nums text-ink">{p.credits.toLocaleString()}</span>
                  <span className="text-sm text-muted">credits, {(p.credits / credits.cost.text).toLocaleString()} messages</span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold text-ink">{Number(p.priceG).toLocaleString()} G$</span>
                  {busyPack === p.id && step ? <span className="text-xs text-coral-700">{STEP_TEXT[step]}</span>
                    : short(p.priceG) && <span className="text-xs text-muted">Not enough G$</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Notice tone="info" className="mt-4">Buying credits opens soon.</Notice>
      )}
      <p className="mt-4 text-xs leading-relaxed text-muted">You pay once in G$ from your wallet, straight to LearnIt. Credits do not expire, and if your partner fails to answer, the credit comes back.</p>
    </Sheet>
  );
}
