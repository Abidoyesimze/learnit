"use client";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Coins, Eye, EyeOff, Keyboard, Mic, MessageCircle, Square, Volume2, X } from "@/components/icons";
import { Button, Notice } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { ChatMessage, Correction } from "@/lib/chat";
import { canListen, useListener, type ListenError } from "@/lib/useListener";
import { unlockVoice } from "@/lib/speech";

export type TalkState = "idle" | "listening" | "thinking" | "speaking";

/** The talking minute as the page tracks it: when it ends on this device's clock, and how many replies it still covers. */
export type LiveMinute = { endsAt: number; left: number } | null;

/** Longest single turn. A turn usually ends sooner, when the learner pauses. */
const MAX_TURN_SECONDS = 45;

const LISTEN_TEXT: Record<ListenError, string> = {
  denied: "Allow the microphone for this site to talk, or type instead.",
  unsupported: "This browser cannot listen. Try Chrome, Edge or Safari, or type instead.",
  network: "Speech recognition needs a connection. Check your internet, or type instead.",
  "no-mic": "We could not find a microphone. Plug one in, or type instead.",
  failed: "Listening stopped unexpectedly. Try again, or type instead.",
};

/** What sending a spoken turn gave back: the reply to speak, an error to show, or neither (the page took over, e.g. out of credits). */
export type SendResult = { reply?: ChatMessage; error?: string };

/** Two quiet turns in a row and the conversation pauses, so the mic is not left open for someone who walked away. */
const MAX_MISSES = 2;

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * The voice screen, run like a call. One tap starts the conversation; after that the learner just talks. Their turn ends when
 * they pause, the partner answers out loud, and the mic opens again for their next turn, until they tap End. Paid by the minute.
 */
export function TalkView({ messages, code, speechLang, partner, minuteCost, repliesPerMinute, minute, outOfCredits, speaking, noVoice, onSend, onReplay, onStopSpeaking, onTranscript, onType, onBuy }: {
  messages: ChatMessage[];
  code: string;
  /** For speech recognition, e.g. fr-FR. */
  speechLang: string;
  partner: string;
  minuteCost: number;
  repliesPerMinute: number;
  minute: LiveMinute;
  outOfCredits: boolean;
  /** The partner's reply is being spoken. */
  speaking: boolean;
  /** This device has no voice for the language, so replies are shown, not spoken. */
  noVoice: boolean;
  /** Sends what was heard. */
  onSend: (text: string) => Promise<SendResult>;
  /** Speaks a reply; resolves when it has finished or was stopped. */
  onReplay: (m: ChatMessage) => Promise<void>;
  onStopSpeaking: () => void;
  onTranscript: () => void;
  onType: () => void;
  onBuy: () => void;
}) {
  const [thinking, setThinking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [meaning, setMeaning] = useState(false);
  const [supported, setSupported] = useState(true);
  useEffect(() => setSupported(canListen()), []);

  // The conversation is "on" from the first tap until End. A ref too, because the loop runs across awaits.
  const [inCall, setInCall] = useState(false);
  const call = useRef(false);
  const misses = useRef(0);
  const auto = useRef(false); // this turn's mic was opened by the app, not by a tap
  useEffect(() => () => { call.current = false; }, []);

  function endCall(message: string | null = null) {
    call.current = false; setInCall(false);
    ear.cancel();
    onStopSpeaking();
    setErr(message);
  }

  /** Opens the mic for the learner's next turn, if the conversation is still on. */
  function listen(fromTap: boolean) {
    if (!call.current) return;
    auto.current = !fromTap;
    ear.start();
  }

  /** The partner speaks a reply (or, with no voice on this device, gives time to read it), then it is the learner's turn. */
  async function answer(reply: ChatMessage) {
    if (noVoice) await wait(Math.min(8000, Math.max(1500, reply.text.length * 60)));
    else await onReplay(reply);
    listen(false);
  }

  const ear = useListener({
    lang: speechLang,
    maxSeconds: MAX_TURN_SECONDS,
    onError: (e) => {
      // A mic the app opened on its own can be refused where the browser wants a tap (some iPhones): ask for one.
      if (auto.current && e !== "unsupported" && e !== "no-mic") endCall("Your turn: tap the mic to answer.");
      else endCall(LISTEN_TEXT[e]);
    },
    onDone: async (text) => {
      if (!call.current) return;
      if (!text) {
        if (++misses.current < MAX_MISSES) { listen(false); return; }
        endCall("Still there? Tap the mic to keep talking.");
        return;
      }
      misses.current = 0;
      setThinking(true);
      let res: SendResult;
      try { res = await onSend(text); } finally { setThinking(false); }
      if (res.error) { endCall(res.error); return; }
      if (!res.reply) { endCall(); return; }
      if (call.current) await answer(res.reply);
    },
  });

  // The time left in the minute, ticking.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!minute) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [minute]);
  const secsLeft = minute ? Math.max(0, Math.ceil((minute.endsAt - now) / 1000)) : 0;
  const running = minute !== null && secsLeft > 0 && minute.left > 0;

  const state: TalkState = ear.listening ? "listening" : speaking ? "speaking" : thinking ? "thinking" : "idle";
  const lastReply = [...messages].reverse().find((m) => m.role === "assistant");
  const lastMine = [...messages].reverse().find((m) => m.role === "user");
  // What the learner last said, shown only while it belongs to the exchange on screen.
  const showMine = lastMine && lastReply && messages.indexOf(lastMine) === messages.indexOf(lastReply) - 1 ? lastMine : null;

  /** The mic button: starts the conversation, ends the learner's turn early, or cuts the partner off to answer. */
  async function tap() {
    setErr(null);
    if (ear.listening) { ear.stop(); return; }
    if (thinking) return;
    if (call.current && speaking) { onStopSpeaking(); return; } // the reply loop then opens the mic
    if (outOfCredits) return;
    unlockVoice(); // from this tap, so replies can be spoken on their own later (iPhone)
    onStopSpeaking(); // a Replay still playing: the mic must not hear it
    misses.current = 0;
    if (!call.current) {
      call.current = true; setInCall(true);
      // A fresh conversation: the partner says hello first, like picking up a call.
      if (messages.length === 1 && lastReply && !noVoice) { await onReplay(lastReply); listen(false); return; }
    }
    listen(true);
  }

  const status = state === "listening" ? (ear.heard ? "Listening" : `Listening · speak in ${code === "fr" ? "French" : "Spanish"}`)
    : state === "thinking" ? `${partner} is thinking` : state === "speaking" ? `${partner} is speaking`
    : outOfCredits ? "Out of credits" : inCall ? "Your turn" : "Tap the mic to start talking";

  const meter = running
    ? `0:${String(secsLeft).padStart(2, "0")} left · ${minute!.left} ${minute!.left === 1 ? "reply" : "replies"}`
    : `${minuteCost} credits a minute`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-5 pb-4 pt-8 text-center">
        <Orb state={state} />
        <p className="mt-6 text-sm font-medium text-muted" aria-live="polite">{status}</p>
        {ear.listening && ear.heard && <p lang={code} className="mt-2 max-w-md text-pretty text-lg text-ink-2">{ear.heard}</p>}

        {!ear.listening && lastReply && (
          <div className="mt-6 w-full max-w-md">
            <p lang={code} className="text-balance text-2xl font-semibold leading-snug text-ink">{lastReply.text}</p>
            {meaning && lastReply.meaning && <p className="mt-2 text-pretty text-[15px] leading-relaxed text-ink-2">{lastReply.meaning}</p>}
            <div className="mt-4 flex justify-center gap-2">
              {lastReply.meaning && (
                <Button variant="outline" size="sm" icon={meaning ? EyeOff : Eye} onClick={() => setMeaning((x) => !x)} aria-pressed={meaning}>Meaning</Button>
              )}
              {!noVoice && <Button variant="outline" size="sm" icon={Volume2} onClick={() => onReplay(lastReply)} disabled={state === "thinking"}>Replay</Button>}
            </div>
          </div>
        )}

        {!ear.listening && showMine && (
          <div className="mt-6 w-full max-w-md text-left">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">{showMine.voice ? "We heard" : "You wrote"}</p>
            <p lang={code} className="mt-1 text-[15px] leading-relaxed text-ink-2">{showMine.text}</p>
            {showMine.correction && <CorrectionCard c={showMine.correction} code={code} />}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line bg-canvas/50 px-4 pb-4 pt-3">
        {!supported ? (
          <Notice tone="info" title="Talking needs another browser" action={<Button size="sm" variant="outline" icon={Keyboard} onClick={onType}>Type instead</Button>}>
            This browser cannot turn speech into text. Chrome, Edge and Safari can.
          </Notice>
        ) : outOfCredits && !ear.listening ? (
          <Notice tone="warning" title="Out of credits" action={<Button size="sm" icon={Coins} onClick={onBuy}>Buy credits</Button>}>Buy a pack to keep talking. Your conversation stays here.</Notice>
        ) : (
          <>
            {err && <Notice tone="danger" className="mb-3">{err}</Notice>}
            {noVoice && !err && <Notice tone="info" className="mb-3">This device has no {code === "fr" ? "French" : "Spanish"} voice, so {partner}&apos;s replies show as text.</Notice>}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="flex justify-start gap-1">
                {inCall ? (
                  <Button variant="ghost" size="sm" icon={X} onClick={() => endCall()}>End</Button>
                ) : (
                  <>
                    <Button variant="ghost" size="sm" icon={Keyboard} onClick={onType} aria-label="Type instead" className="w-11 px-0" />
                    <Button variant="ghost" size="sm" icon={MessageCircle} onClick={onTranscript} aria-label="Transcript" className="w-11 px-0" />
                  </>
                )}
              </div>
              <MicButton listening={ear.listening} busy={thinking} onClick={() => void tap()}
                label={ear.listening ? "Send now" : inCall && speaking ? `Interrupt ${partner}` : inCall ? "Talk now" : "Start talking"} />
              <p className="text-right text-xs leading-snug text-muted" title={`A minute covers up to ${repliesPerMinute} replies`}>
                {ear.listening ? "Just pause when you finish" : meter}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function CorrectionCard({ c, code, className }: { c: Correction; code: string; className?: string }) {
  return (
    <div className={cn("mt-2 rounded-input bg-sage-50 px-4 py-3 text-left text-sm ring-1 ring-inset ring-sage-100", className)}>
      <p className="font-medium text-ink">
        <span lang={code} className="text-muted line-through">{c.wrong}</span>
        <span aria-hidden className="mx-2 text-muted">to</span><span className="sr-only"> corrected to </span>
        <span lang={code} className="font-semibold text-sage-700">{c.right}</span>
      </p>
      <p className="mt-1 text-pretty leading-relaxed text-ink-2">{c.why}</p>
    </div>
  );
}

/** The big round mic. While listening it shows a stop square (send now) with a soft ring that pulses. */
function MicButton({ listening, busy, label, onClick }: { listening: boolean; busy: boolean; label: string; onClick: () => void }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative grid h-20 w-20 place-items-center">
      {listening && !reduce && (
        <motion.span aria-hidden className="absolute inset-0 rounded-full bg-coral-300/50"
          animate={{ scale: [1, 1.25, 1], opacity: [0.8, 0.3, 0.8] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
      )}
      <button type="button" onClick={onClick} disabled={busy} aria-pressed={listening}
        aria-label={label}
        className={cn("relative grid h-[72px] w-[72px] place-items-center rounded-full text-white shadow-lg transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50",
          listening ? "bg-ink" : "bg-coral-600 hover:bg-coral-700")}>
        {listening ? <Square size={24} strokeWidth={2.5} aria-hidden /> : <Mic size={30} strokeWidth={2} aria-hidden />}
      </button>
    </div>
  );
}

/**
 * A soft gradient circle that shows the state of the conversation: it breathes while waiting, swells slowly while listening, turns slowly while thinking and pulses while speaking. With reduced motion it stays still.
 */
function Orb({ state }: { state: TalkState }) {
  const reduce = useReducedMotion();
  const anim = reduce ? {} :
    state === "listening" ? { scale: [1, 1.1, 1], rotate: 0 } :
    state === "thinking" ? { scale: 0.94, rotate: 360 } :
    state === "speaking" ? { scale: [1, 1.07, 1], rotate: 0 } :
    { scale: [1, 1.03, 1], rotate: 0 };
  const transition = reduce ? {} :
    state === "listening" ? { duration: 1.6, repeat: Infinity, ease: "easeInOut" as const } :
    state === "thinking" ? { rotate: { duration: 2.4, repeat: Infinity, ease: "linear" as const }, scale: { duration: 0.4 } } :
    state === "speaking" ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" as const } :
    { duration: 4, repeat: Infinity, ease: "easeInOut" as const };
  return (
    <div className="relative grid h-44 w-44 shrink-0 place-items-center" aria-hidden>
      <div className={cn("absolute inset-2 rounded-full blur-2xl transition-opacity duration-500", state === "idle" ? "opacity-40" : "opacity-70")}
        style={{ background: "radial-gradient(circle, var(--coral-300), transparent 70%)" }} />
      <motion.div className="relative h-40 w-40 rounded-full" animate={anim} transition={transition}
        style={{ background: "conic-gradient(from 200deg, var(--coral-500), var(--coral-300), var(--sage-300), var(--coral-500))" }}>
        <div className="absolute inset-[6px] rounded-full" style={{ background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.85), rgba(255,255,255,0.15) 55%, transparent 75%)" }} />
      </motion.div>
    </div>
  );
}
