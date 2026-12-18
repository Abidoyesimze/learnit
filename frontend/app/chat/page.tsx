"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { erc20Abi, formatUnits, parseUnits } from "viem";
import { Coins, Keyboard, Mic, RotateCcw, SendHorizontal, Sparkles, Volume2 } from "@/components/icons";
import { AppShell } from "@/components/AppShell";
import { Badge, Button, Notice, fieldClass } from "@/components/ui";
import { Sheet } from "@/components/ui/Sheet";
import { PartnerAvatar } from "@/components/PartnerAvatar";
import { VerifyCard } from "@/components/VerifyCard";
import { cn } from "@/lib/cn";
import type { ChatMessage, ChatReply, Credits } from "@/lib/chat";
import { CorrectionCard, TalkView, type LiveMinute, type SendResult } from "@/components/chat/TalkView";
import { hasVoice, say, stopSpeech } from "@/lib/speech";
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
    { id: "a2", role: "assistant", text: "Super ! Et qu'est-ce que tu as fait avec les pommes rouges ?", meaning: "Great! And what did you do with the red apples?" },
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

type Mode = "talk" | "text";
const MODE_KEY = "learnit:chat:mode";
/** For the device's speech recognition and voices. Latin American Spanish, as the course teaches. */
const SPEECH_LANG: Record<"fr" | "es", string> = { fr: "fr-FR", es: "es-MX" };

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
  // Talking uses the browser's own speech recognition and voices, so it is open whenever chat is.
  const voiceOn = live;

  // The conversation is saved on the server (the last 30 days), so it is still there after closing the tab or on another device.
  // This tab also keeps a copy per language, which is used if the saved one cannot be loaded.
  const storeKey = `learnit:chat:${code}`;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const history = useQuery({ queryKey: ["chat-history", code], enabled: ok, queryFn: () => api<{ messages: ChatMessage[] }>(`/api/chat/history?lang=${code}`), staleTime: 0, gcTime: 0, retry: 1 });
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!ok || loadedFor.current === code || history.isPending) return;
    loadedFor.current = code;
    const opener: ChatMessage = { id: "opener", role: "assistant", text: OPENER[code], meaning: OPENER_MEANING };
    const server = history.data?.messages ?? [];
    if (server.length) { setMessages([opener, ...server]); return; }
    let saved: ChatMessage[] | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(storeKey) ?? "null"); } catch { /* start fresh */ }
    setMessages(saved?.length ? saved : [opener]);
  }, [ok, code, history.isPending, history.data, storeKey]);
  useEffect(() => { if (messages.length) sessionStorage.setItem(storeKey, JSON.stringify(messages)); }, [messages, storeKey]);

  // Talk (voice first, like a call) or Text. Talk is the default once voice is open; the last choice is remembered.
  const [picked, setPicked] = useState<Mode | null>(null);
  useEffect(() => { const m = localStorage.getItem(MODE_KEY); if (m === "talk" || m === "text") setPicked(m); }, []);
  const mode: Mode = voiceOn ? picked ?? "talk" : "text";
  const choose = (m: Mode) => { setPicked(m); localStorage.setItem(MODE_KEY, m); if (m === "text") stopSpeech(); };

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [buyOpen, setBuyOpen] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, sending]);
  useEffect(() => stopSpeech, []);

  // Replies are spoken with the device's own voice. Some devices have none for the language: then they only show as text.
  const [noVoice, setNoVoice] = useState(false);
  useEffect(() => {
    const check = () => setNoVoice(!hasVoice(SPEECH_LANG[code]));
    check();
    const t = window.setTimeout(check, 1500); // the voice list loads late in some browsers
    return () => clearTimeout(t);
  }, [code]);
  /** Speaks a reply with the device's voice. Resolves when it finished or was stopped. */
  async function play(m: ChatMessage): Promise<void> {
    setSpeaking(true);
    try { if (!(await say(m.text, SPEECH_LANG[code])) && !hasVoice(SPEECH_LANG[code])) setNoVoice(true); } finally { setSpeaking(false); }
  }

  // The talking minute running now, on this device's clock (the server sends how long is left, not a time).
  const [minute, setMinute] = useState<LiveMinute>(null);
  const serverMinute = credits.data?.talk.minute;
  useEffect(() => { if (serverMinute) setMinute({ endsAt: Date.now() + serverMinute.msLeft, left: serverMinute.left }); }, [serverMinute]);
  function stopPlaying() { stopSpeech(); setSpeaking(false); }

  const balance = credits.data?.balance ?? 0;
  const cost = credits.data?.cost.text ?? 1;
  const minuteCost = credits.data?.cost.minute ?? 2;
  const minuteRunning = minute !== null && minute.endsAt > Date.now() && minute.left > 0;
  const maxChars = credits.data?.maxChars ?? 500;
  const outOfCredits = live && (mode === "talk" ? !minuteRunning && balance < minuteCost : balance < cost);
  const setBalance = (b: number) => qc.setQueryData<Credits>(["chat-credits"], (c) => (c ? { ...c, balance: b } : c));

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || outOfCredits) return;
    const mine: ChatMessage = { id: newId(), role: "user", text };
    const next = [...messages, mine];
    setMessages(next); setDraft(""); setErr(null); setSending(true);
    try {
      const r = await api<ChatReply>("/api/chat", { method: "POST", body: JSON.stringify({ messages: next.map(({ role, text }) => ({ role, text })) }) });
      setMessages((m) => [...m.map((x) => (x.id === mine.id ? { ...x, correction: r.correction } : x)), { id: newId(), role: "assistant", text: r.reply, meaning: r.meaning }]);
      setBalance(r.balance);
    } catch (e) {
      // The message did not count: take it back out so the learner can send it again.
      setMessages((m) => m.filter((x) => x.id !== mine.id)); setDraft(text);
      if (e instanceof ApiError && typeof e.body.balance === "number") setBalance(e.body.balance);
      if (e instanceof ApiError && e.body.code === "no-credits") setBuyOpen(true);
      else setErr(e instanceof ApiError && e.status < 500 ? e.message : "Your partner could not answer just now. Your credit was not used, so try again.");
    } finally { setSending(false); }
  }

  /** One spoken turn, already turned into text by the browser. Paid by the minute. The Talk screen speaks the reply it resolves. */
  async function sendSpoken(text: string): Promise<SendResult> {
    const mine: ChatMessage = { id: newId(), role: "user", text: text.slice(0, maxChars), voice: true };
    const next = [...messages, mine];
    setMessages(next);
    try {
      const r = await api<ChatReply>("/api/chat", { method: "POST", body: JSON.stringify({ talk: true, messages: next.map(({ role, text }) => ({ role, text })) }) });
      const reply: ChatMessage = { id: newId(), role: "assistant", text: r.reply, meaning: r.meaning, voice: true };
      setMessages((m) => [...m.map((x) => (x.id === mine.id ? { ...x, correction: r.correction } : x)), reply]);
      setBalance(r.balance);
      if (r.minute) setMinute({ endsAt: Date.now() + r.minute.msLeft, left: r.minute.left });
      return { reply };
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== mine.id));
      if (e instanceof ApiError && typeof e.body.balance === "number") setBalance(e.body.balance);
      if (e instanceof ApiError && e.body.code === "no-credits") { setMinute(null); setBuyOpen(true); return {}; }
      return { error: e instanceof ApiError && e.status < 500 ? e.message : "Your partner could not answer just now. Nothing was charged, so tap the mic to try again." };
    }
  }

  function restart() {
    stopPlaying();
    sessionStorage.removeItem(storeKey);
    void api(`/api/chat/history?lang=${code}`, { method: "DELETE" }).catch(() => {}); // the saved copy goes too
    setMessages([{ id: "opener", role: "assistant", text: OPENER[code], meaning: OPENER_MEANING }]); setErr(null);
  }

  if (!ok) return null;
  const shown = live ? messages : EXAMPLE[code];

  return (
    <AppShell width="narrow" immersive>
      {/* The page fills the screen like a messaging app: a short header, then the conversation takes the rest, with the input at the bottom.
          The heights take off the shell's own padding (and the top and bottom bars on small screens). */}
      <div className="flex h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom))] flex-col lg:h-[calc(100dvh-6.5rem)] lg:min-h-[32rem]">
      {/* No card and no lines: the chat is the page, on the app's own background, like every other screen. */}
      <header className="flex shrink-0 items-center gap-3 max-lg:px-4 max-lg:pb-2 max-lg:pt-[max(1rem,env(safe-area-inset-top))]">
        <span className="relative shrink-0">
          <PartnerAvatar size={40} className="lg:h-12 lg:w-12" />
          <span className="absolute -bottom-px -right-px block h-[11px] w-[11px] overflow-hidden rounded-full ring-[1.5px] ring-canvas lg:h-3 lg:w-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lang.flag} alt="" width={12} height={12} className="h-full w-full object-cover" />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl leading-tight text-ink lg:text-[2rem]">Joe</h1>
          <p className="truncate text-sm text-muted">{live ? `Your ${lang.english} partner` : `Your ${lang.english} partner, opening soon`}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {live && <button type="button" onClick={() => setBuyOpen(true)} aria-label={`${balance} credits. Buy credits`} className={RAISED}><Coins size={16} aria-hidden /><span className="font-mono tabular-nums">{balance}</span></button>}
          {!live && credits.isSuccess && !notVerified && <Badge tone="coral" icon={Sparkles} className="px-3 py-1 text-sm">Coming soon</Badge>}
          {voiceOn && <ModeSwitch mode={mode} onChange={choose} />}
          {live && messages.length > 1 && <button type="button" onClick={restart} aria-label="New chat" className={cn(RAISED, "w-10 justify-center px-0")}><RotateCcw size={16} aria-hidden /></button>}
        </div>
      </header>

      {notVerified && <div className="mt-4 shrink-0 max-lg:mx-4"><VerifyCard /></div>}
      {credits.isError && !notVerified && <Notice tone="danger" className="mt-4 shrink-0 max-lg:mx-4" action={<Button size="sm" variant="outline" onClick={() => void credits.refetch()}>Try again</Button>}>We could not load your chat credits.</Notice>}
      {live && credits.data!.trial > 0 && <Notice tone="success" className="mt-4 shrink-0 max-lg:mx-4" title={`${credits.data!.trial} free credits to start`}>A typed message costs {cost} credit{cost === 1 ? "" : "s"}{voiceOn ? ` and talking ${minuteCost} a minute` : ""}. Try it out, and buy more when you run out.</Notice>}

      <div className="flex min-h-0 flex-1 flex-col">
        {mode === "talk" ? (
          <TalkView messages={messages} code={code} speechLang={SPEECH_LANG[code]} partner="Joe" minuteCost={minuteCost}
            repliesPerMinute={credits.data?.talk.repliesPerMinute ?? 4} minute={minute} noVoice={noVoice}
            outOfCredits={outOfCredits} speaking={speaking} onSend={sendSpoken} onReplay={play} onStopSpeaking={stopPlaying}
            onTranscript={() => setTranscriptOpen(true)} onType={() => choose("text")} onBuy={() => setBuyOpen(true)} />
        ) : (
          <>
            <ol className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 lg:px-0 lg:py-7" aria-label={live ? "Conversation" : "Example conversation"} aria-live="polite">
              <Messages messages={shown} code={code} onReplay={live && !noVoice ? (m) => void play(m) : undefined} />
              {sending && (
                <li className="flex items-end gap-2" aria-label="Joe is writing">
                  <PartnerAvatar size={28} className="mb-0.5" />
                  <p className={cn(JOE_BUBBLE, "flex gap-1 px-4 py-4")} aria-hidden>
                    {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />)}
                  </p>
                </li>
              )}
              <li ref={end} aria-hidden />
            </ol>

            <div className="shrink-0 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 lg:px-0 lg:pb-0">
              {err && <Notice tone="danger" className="mb-3">{err}</Notice>}
              {outOfCredits ? (
                <Notice tone="warning" title="Out of credits" action={<Button size="sm" icon={Coins} onClick={() => setBuyOpen(true)}>Buy credits</Button>}>Buy a pack to keep chatting. Your conversation stays here.</Notice>
              ) : (
                <form className="flex items-center gap-2" onSubmit={send}>
                  {voiceOn && <Button type="button" variant="outline" icon={Mic} onClick={() => choose("talk")} aria-label="Talk instead" className="h-12 w-12 shrink-0 px-0" />}
                  <label htmlFor="chat-input" className="sr-only">Your message</label>
                  <input id="chat-input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={maxChars} disabled={!live || sending}
                    placeholder={live ? `Write in ${lang.english}` : "Chat opens soon"} autoComplete="off" lang={code} className={cn(fieldClass, "h-12 min-w-0 flex-1 rounded-btn")} />
                  <Button type="submit" disabled={!live || sending || !draft.trim()} aria-label="Send message" icon={SendHorizontal} className="h-12 w-12 shrink-0 px-0" />
                </form>
              )}
            </div>
          </>
        )}
      </div>
      </div>

      <Sheet open={transcriptOpen} onClose={() => setTranscriptOpen(false)} title="Transcript">
        <ol className="flex flex-col gap-5" aria-label="Transcript">
          <Messages messages={messages} code={code} onReplay={noVoice ? undefined : (m) => void play(m)} />
        </ol>
      </Sheet>

      {credits.data && <BuySheet open={buyOpen} onClose={() => setBuyOpen(false)} credits={credits.data} onBought={setBalance} />}
    </AppShell>
  );
}

/** Joe's bubble: white, with the same raised lower edge as the app's buttons. */
const JOE_BUBBLE = "rounded-[20px] rounded-bl-md bg-surface text-ink shadow-[inset_0_0_0_1.5px_var(--line),0_3px_0_var(--line)]";
/** A small raised button for the chat header (credits, new chat). */
const RAISED = "inline-flex h-10 items-center gap-1.5 rounded-[14px] bg-surface px-3 text-sm font-bold text-ink shadow-[inset_0_0_0_1.5px_var(--line-strong),0_3px_0_var(--raise)] transition active:translate-y-[2px] active:shadow-[inset_0_0_0_1.5px_var(--line-strong),0_1px_0_var(--raise)] motion-reduce:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink";

const OPENER_MEANING = "Hi! My name is Joe. How are you today?";

/** Talk or Text, as a small two-button switch. */
function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <div role="group" aria-label="How to chat" className="flex rounded-full bg-canvas p-0.5 ring-1 ring-inset ring-line">
      {(["talk", "text"] as const).map((m) => (
        <button key={m} type="button" onClick={() => onChange(m)} aria-pressed={mode === m}
          aria-label={m === "talk" ? "Talk" : "Type"}
          className={cn("flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium transition sm:px-3",
            mode === m ? "bg-surface font-bold text-ink shadow-[inset_0_0_0_1px_var(--line-strong),0_2px_0_var(--raise)]" : "text-muted hover:text-ink")}>
          {m === "talk" ? <Mic size={15} aria-hidden /> : <Keyboard size={15} aria-hidden />}
          <span className="hidden sm:inline">{m === "talk" ? "Talk" : "Text"}</span>
        </button>
      ))}
    </div>
  );
}

/** The conversation as bubbles, with correction cards, and Meaning and Replay under the partner's lines. */
function Messages({ messages, code, onReplay }: { messages: ChatMessage[]; code: string; onReplay?: (m: ChatMessage) => void }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const flip = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <>
      {messages.map((m) => (
        <li key={m.id} className={cn("flex flex-col gap-2", m.role === "user" ? "items-end" : "items-start")}>
          <div className={cn("flex max-w-[85%] items-end gap-2", m.role === "user" && "w-full justify-end")}>
            {m.role !== "user" && <PartnerAvatar size={28} className="mb-0.5" />}
            <p lang={code} className={cn("whitespace-pre-wrap px-4 py-3 text-[15px] leading-relaxed",
              m.role === "user" ? "rounded-[20px] rounded-br-md bg-ink text-white shadow-[0_3px_0_rgb(0_0_0/0.35)]" : JOE_BUBBLE)}>
              {m.voice && m.role === "user" && <Mic size={13} aria-label="Spoken" className="mr-1.5 inline-block align-[-1px] opacity-70" />}
              {m.text}
            </p>
          </div>
          {m.role === "assistant" && (m.meaning || onReplay) && (
            <div className="ml-9 flex max-w-[85%] flex-col items-start gap-1">
              {open.has(m.id) && m.meaning && <p className="text-pretty text-sm leading-relaxed text-ink-2">{m.meaning}</p>}
              <div className="flex gap-3 text-xs font-medium text-muted">
                {m.meaning && <button type="button" onClick={() => flip(m.id)} aria-pressed={open.has(m.id)} className="hover:text-ink">{open.has(m.id) ? "Hide meaning" : "Meaning"}</button>}
                {onReplay && <button type="button" onClick={() => onReplay(m)} className="inline-flex items-center gap-1 hover:text-ink"><Volume2 size={13} aria-hidden />Play</button>}
              </div>
            </div>
          )}
          {m.correction && <CorrectionCard c={m.correction} code={code} className="ml-9 mt-0 max-w-[85%]" />}
        </li>
      ))}
    </>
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
      <p className="text-sm text-ink-2">You have <span className="font-mono font-semibold tabular-nums text-ink">{credits.balance}</span> credits. A typed message costs {credits.cost.text}, and talking costs {credits.cost.minute} a minute (up to {credits.talk.repliesPerMinute} replies).</p>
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
