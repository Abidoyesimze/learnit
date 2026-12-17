"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, HeartCrack, RotateCcw, Volume2, VolumeX, X } from "@/components/icons";
import { cn } from "@/lib/cn";
import { Button, ButtonLink, Card, Notice, ProgressRing } from "./ui";
import { Coin3D, Flame3D } from "./art/Objects";
import { Illustration } from "./Illustration";
import { sceneFor } from "@/lib/scenes";
import { ApiError, useApi } from "@/lib/useApi";
import { REGEN_MS } from "@learnit/backend/livesLogic";
import { Hearts, fmtWait, useSecondsUntil, type LivesInfo } from "./Lives";
import type { PublicExercise } from "@learnit/backend/lessons";
import { fmtGD } from "@learnit/backend/format";
import { LessonSkeleton } from "./Skeletons";
import { StakePrompt } from "./StakePrompt";
import { ReminderPrompt } from "./ReminderPrompt";
import { useMe } from "@/lib/useMe";
import { GoalReminder } from "./GoalReminder";
import { GoalPrompt } from "./GoalPrompt";
import { VerifyCard } from "./VerifyCard";
import { playBeat, playCorrect, playFinish, playFlame, playTap, playTile, playWrong, soundEnabled, setSoundEnabled } from "@/lib/sounds";
import { ClockMark } from "./FinishIcons";

type Loaded = { id: string; title: string; theme?: string; speechLang: string; token: string; lives?: LivesInfo; intro?: { target: string; english: string }[]; tip?: { title: string; body: string } | null; /** How many of the first questions are a review of earlier words. The new-words card comes after them. */ review?: number; exercises: PublicExercise[] };
type Pair = { target: string; english: string };
type Ans = number | string[] | Pair[];
type Feedback = { correct: boolean; answer: unknown; lives?: LivesInfo };
type Result = { passed: boolean; rewardEligible: boolean; accuracy: number; durationS: number; missedWordIds: string[]; streak: number; streakExtended: boolean; attemptId: string; voucherPending: boolean; reviewPending: boolean };

import { preloadSpeech, speak } from "@/lib/speech";

const isCheckpoint = (id: string) => id.endsWith("-cp");

export function LessonPlayer({ id, onDone }: { id: string; onDone?: (r: Result) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const reduce = useReducedMotion();
  const [data, setData] = useState<Loaded | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // "retry": the answers could not be saved, show a Try again button. "saved": the server already has this attempt.
  const [submitState, setSubmitState] = useState<null | "sending" | "retry" | "saved">(null);
  const [needVerify, setNeedVerify] = useState(false);
  const [queue, setQueue] = useState<number[]>([]);
  const [pos, setPos] = useState(0);
  const [first, setFirst] = useState<Record<string, Ans>>({});
  const [cur, setCur] = useState<Ans | null>(null);
  const [fb, setFb] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const missed = useRef<number[]>([]);
  const firstRef = useRef<Record<string, Ans>>({}); // mirrors `first` so submit never reads a stale value
  const [introSeen, setIntroSeen] = useState(false);
  const [round, setRound] = useState(1); // 2 and up: retrying missed exercises
  /** Questions right in a row, first try or retry. A miss resets it. */
  const [combo, setCombo] = useState(0);
  // Lives belong to the learner, not the lesson: the server keeps the count and tells us after each wrong answer. Checkpoints are exams and use none.
  const livesOn = !isCheckpoint(id);
  const [livesInfo, setLivesInfo] = useState<LivesInfo | null>(null);
  const lives = livesInfo?.lives ?? 0;
  /** Set when the last life goes: nothing can be played until the next one is back. */
  const [gate, setGate] = useState<LivesInfo | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const [sound, setSound] = useState(true);
  useEffect(() => setSound(soundEnabled()), []);
  const base = isCheckpoint(id) ? `/api/checkpoints/${id}` : `/api/lessons/${id}`;

  useEffect(() => {
    api<Loaded>(base).then((d) => {
      setData(d); setQueue(d.exercises.map((_, i) => i)); setLivesInfo(livesOn ? d.lives ?? null : null);
      preloadSpeech([...(d.intro ?? []).map((w) => w.target), ...d.exercises.flatMap((e) => (e.type === "mc" && e.speak ? [e.speak] : []))], d.speechLang);
    }).catch((e) => {
      if (e instanceof ApiError && e.body.code === "no-lives") setGate(e.body.lives as LivesInfo);
      else if (e instanceof ApiError && e.body.code === "not-verified") setNeedVerify(true);
      else setErr(e.message);
    });
  }, [api, base, livesOn, loadKey]);

  const ex = data && queue[pos] !== undefined ? data.exercises[queue[pos]] : null;
  // The new-words card comes after the review of earlier words, so it waits until the first pass reaches the lesson's own questions.
  const introDue = !!data?.intro?.length && !introSeen && round === 1 && pos >= (data.review ?? 0);
  const inReview = !!data && round === 1 && !introSeen && pos < (data.review ?? 0) && queue[pos] < (data.review ?? 0);
  useEffect(() => { if (ex?.type === "mc" && ex.speak && data && !introDue) speak(ex.speak, data.speechLang); }, [ex, data, introDue]);

  const record = useCallback((exId: string, answer: Ans) => {
    if (exId in firstRef.current) return;
    firstRef.current = { ...firstRef.current, [exId]: answer };
    setFirst(firstRef.current);
  }, []);

  const check = useCallback(async () => {
    if (!data || !ex || cur === null) return;
    playTap(); // inside the press, so the browser allows audio
    setBusy(true);
    try {
      // Plain fetch: this endpoint needs no login token, only the signed start token, so it skips the auth round trip.
      const res = await fetch(`/api/lessons/${data.id}/check`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: data.token, exerciseId: ex.id, answer: cur }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "We could not check that answer. Try again.");
      const r = (await res.json()) as Feedback;
      if (r.correct) { playCorrect(combo + 1); setCombo(combo + 1); } else { playWrong(); setCombo(0); }
      record(ex.id, cur);
      if (!r.correct && !missed.current.includes(queue[pos])) missed.current.push(queue[pos]);
      if (r.lives) { setLivesInfo(r.lives); void qc.invalidateQueries({ queryKey: ["today"] }); }
      setFb(r);
    } catch (e) { setErr(e instanceof Error ? e.message : "We could not check that answer. Try again."); } finally { setBusy(false); }
  }, [data, ex, cur, queue, pos, record, qc, combo]);

  const submit = useCallback(async (answers: Record<string, Ans>) => {
    if (!data) return;
    setErr(null); setSubmitState("sending");
    const send = () => api<Result>(`${base}/submit`, { method: "POST", body: JSON.stringify({ token: data.token, answers }) });
    // Worth one quiet retry: the server or the connection failed, not the answers.
    const transient = (e: unknown) => !(e instanceof ApiError) || e.status >= 500;
    const refresh = () => { for (const key of ["today", "me", "leaderboard", "cohorts", "vouchers"]) void qc.invalidateQueries({ queryKey: [key] }); };
    try {
      let r: Result;
      try { r = await send(); }
      catch (e) { if (!transient(e)) throw e; await new Promise((ok) => setTimeout(ok, 1500)); r = await send(); }
      setResult(r); setSubmitState(null); onDone?.(r);
      // Queries are cached for a minute, so without this the path, streak and points stay stale after a pass.
      refresh();
    } catch (e) {
      // 409: an earlier try reached the server and saved this attempt before its answer was lost. Nothing to resend.
      if (e instanceof ApiError && e.status === 409) { setSubmitState("saved"); refresh(); return; }
      setSubmitState("retry");
      setErr(e instanceof ApiError && e.status < 500 ? e.message : "We could not save your lesson just now. Your answers are kept, so try again.");
    }
  }, [api, qc, data, base, onDone]);

  const next = useCallback(() => {
    if (!data) return;
    setFb(null); setCur(null);
    if (livesOn && livesInfo && livesInfo.lives <= 0) { setGate(livesInfo); return; }
    if (pos + 1 < queue.length) return setPos(pos + 1);
    // End of round: retry the exercises that were missed until all are right.
    const again = missed.current;
    missed.current = [];
    if (again.length) { setQueue(again); setPos(0); setRound((n) => n + 1); return; }
    void submit(firstRef.current);
  }, [data, pos, queue, submit, livesOn, livesInfo]);

  /** Match pairs are checked on the device, so finishing one needs no Check button and no network call. */
  const matchDone = useCallback((answer: Pair[], mistake: boolean) => {
    if (!ex) return;
    record(ex.id, answer);
    if (mistake) setCombo(0);
    if (mistake && !missed.current.includes(queue[pos])) missed.current.push(queue[pos]);
    // A match is judged on the device, so tell the server. It costs one life however many pairs were wrong.
    if (mistake && livesOn) {
      const left = Math.max(0, lives - 1);
      setLivesInfo((p) => (p ? { ...p, lives: left } : p));
      const told = api<{ lives: LivesInfo }>("/api/lives/lose", { method: "POST", body: "{}" })
        .then((r) => { setLivesInfo(r.lives); void qc.invalidateQueries({ queryKey: ["today"] }); return r.lives; })
        .catch(() => null);
      if (left <= 0) { void told.then((l) => setGate(l ?? { lives: 0, max: livesInfo?.max ?? 5, nextAt: Date.now() + REGEN_MS })); return; }
    }
    next();
  }, [ex, record, queue, pos, next, livesOn, lives, livesInfo, api, qc]);

  /** A life is back: load the lesson again from the start. */
  const reset = useCallback(() => {
    firstRef.current = {}; missed.current = [];
    setFirst({}); setData(null); setQueue([]); setPos(0); setCur(null); setFb(null); setRound(1); setCombo(0); setErr(null);
    setGate(null); setLoadKey((k) => k + 1);
  }, []);

  // Enter checks the answer, then continues. Ignored while typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (fb) { e.preventDefault(); next(); }
      else if (cur !== null && !busy && ex && ex.type !== "match") { e.preventDefault(); void check(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fb, cur, busy, ex, next, check]);

  if (gate) return <OutOfLives info={gate} onReady={reset} />;
  if (needVerify) return (
    <main className="mx-auto grid min-h-[100dvh] max-w-md content-center gap-4 px-5 py-8">
      <Notice tone="info" title="Verify to keep learning">You have used your free lessons. A quick face check proves you are one real person. Lessons, and the G$ you have already earned, open as soon as it is done.</Notice>
      <VerifyCard />
      <ButtonLink href="/home" variant="ghost" size="md">Back to home</ButtonLink>
    </main>
  );
  if (err && !data) return (
    <main className="mx-auto grid min-h-[100dvh] max-w-md place-items-center px-5">
      <Notice tone="danger" title="This lesson could not load" action={<ButtonLink href="/learn" variant="outline" size="sm">Back to your path</ButtonLink>}>{err}</Notice>
    </main>
  );
  if (!data) return <LessonSkeleton />;
  if (result) return <Results r={result} id={id} />;
  if (introDue && data.intro) return <Intro words={data.intro} tip={data.tip} scene={sceneFor(data.theme)} lang={data.speechLang} title={data.title} lives={livesOn ? livesInfo : null} onStart={() => setIntroSeen(true)} />;
  if (!ex) return <LessonSkeleton label="Submitting your answers" />;

  const total = data.exercises.length;
  const done = Math.min(total, Object.keys(first).length);
  const retry = round > 1;
  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas">
      <LessonTopBar title={data.title} done={done} total={total} combo={combo} lives={livesOn ? livesInfo : null} sound={sound} onSound={() => { const on = !sound; setSound(on); setSoundEnabled(on); if (on) playCorrect(); }} />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pb-40 pt-8 sm:pt-14">
        <motion.section key={`${ex.id}-${pos}`} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
          <p className="flex items-center gap-2 text-eyebrow uppercase text-muted">
            {retry ? <><RotateCcw size={13} aria-hidden /> One more try</> : inReview ? "Quick review" : ex.type === "match" ? "Match the pairs" : ex.type === "translate" ? "Translate" : "Choose the answer"}
          </p>
          <h1 className="mt-3 text-balance text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[2rem]">{ex.type === "translate" ? "Translate this sentence" : ex.prompt}</h1>
          {ex.type === "mc" && ex.speak && (
            <button onClick={() => speak(ex.speak!, data.speechLang)} className="mt-5 inline-flex items-center gap-2.5 rounded-full border border-line-strong bg-surface py-2 pl-2 pr-4 text-[15px] font-medium text-ink shadow-card transition hover:border-ink/30">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-sage-100 text-sage-700"><Volume2 size={16} aria-hidden /></span> Listen again
            </button>
          )}
          {ex.type === "translate" && (
            <Card className="mt-5 inline-flex px-5 py-4 text-lg font-medium text-ink-2 shadow-none">{ex.prompt}</Card>
          )}
          <div className="mt-8">
            {ex.type === "mc" && <Mc key={ex.id} ex={ex} onChange={setCur} locked={!!fb} result={fb} />}
            {ex.type === "translate" && <Translate key={ex.id} ex={ex} onChange={setCur} locked={!!fb} />}
            {ex.type === "match" && <Match key={ex.id} ex={ex} onFinish={matchDone} />}
          </div>
          {submitState === "saved" ? (
            <Notice tone="success" className="mt-6" title="Lesson saved" action={<ButtonLink href="/learn" variant="outline" size="sm">Back to your path</ButtonLink>}>Your answers reached us, so this lesson counts.</Notice>
          ) : err && (
            <Notice tone="danger" className="mt-6" action={submitState === "retry" ? <Button size="sm" variant="outline" icon={RotateCcw} onClick={() => void submit(firstRef.current)}>Try again</Button> : undefined}>{err}</Notice>
          )}
        </motion.section>
      </main>

      {/* Bottom bar: the Check button, or the feedback panel once an answer is checked. */}
      <div className="fixed inset-x-0 bottom-0 z-20">
        <AnimatePresence mode="wait" initial={false}>
          {fb ? (
            <motion.div key="fb" role="status" initial={reduce ? false : { y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}
              className={cn("border-t pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5", fb.correct ? "border-sage-100 bg-sage-50" : "border-coral-100 bg-coral-50")}>
              <div className="mx-auto flex max-w-2xl flex-col gap-4 px-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full text-white", fb.correct ? "bg-sage-600" : "bg-coral-600")}>
                    {fb.correct ? <Check size={20} strokeWidth={3} aria-hidden /> : <X size={20} strokeWidth={3} aria-hidden />}
                  </span>
                  <div>
                    <p className={cn("text-lg font-semibold tracking-[-0.015em]", fb.correct ? "text-sage-700" : "text-coral-700")}>{fb.correct ? (combo >= 3 ? `${combo} in a row` : PRAISE[done % PRAISE.length]) : "Not quite"}</p>
                    {!fb.correct && <p className="mt-0.5 text-[15px] text-ink-2">Correct answer: <span className="font-semibold text-ink">{fmtAnswer(ex, fb.answer)}</span></p>}
                    {!fb.correct && livesOn && livesInfo && <p className="mt-0.5 text-sm font-medium text-coral-700">{lives === 0 ? "That was your last life." : `${lives} ${lives === 1 ? "life" : "lives"} left.`}</p>}
                  </div>
                </div>
                <Button onClick={next} size="lg" variant={fb.correct ? "secondary" : "primary"} iconRight={ArrowRight} className="sm:min-w-[180px]" autoFocus>Continue</Button>
              </div>
            </motion.div>
          ) : ex.type !== "match" ? (
            <motion.div key="check" initial={false} className="border-t border-line bg-surface/90 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 backdrop-blur-md">
              <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-5">
                <p className="hidden text-sm text-muted sm:block">{cur === null ? "Pick an answer to continue" : <>Press <kbd className="rounded border border-line-strong bg-canvas px-1.5 py-0.5 font-sans text-xs">Enter</kbd> to check</>}</p>
                <Button onClick={check} disabled={cur === null} loading={busy} size="lg" variant="secondary" className="max-sm:w-full sm:min-w-[180px]">Check answer</Button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function LessonTopBar({ title, done, total, combo, lives, sound, onSound }: { title: string; done: number; total: number; combo: number; lives: LivesInfo | null; sound: boolean; onSound: () => void }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-2xl items-center gap-4 px-3 sm:px-5">
        <Link href="/learn" aria-label="Quit lesson" className="grid h-10 w-10 place-items-center rounded-full text-ink-2 transition hover:bg-sunken hover:text-ink"><X size={20} aria-hidden /></Link>
        <div className="min-w-0 flex-1">
          <p className="mb-1.5 truncate text-xs font-medium text-muted">{title}</p>
          <ProgressBar done={done} total={total} combo={combo} />
        </div>
        {lives && <Hearts lives={lives.lives} max={lives.max} />}
        <button onClick={onSound} aria-label={sound ? "Mute sounds" : "Turn sounds on"} aria-pressed={!sound} className="grid h-10 w-10 place-items-center rounded-full text-ink-2 transition hover:bg-sunken hover:text-ink">
          {sound ? <Volume2 size={19} aria-hidden /> : <VolumeX size={19} aria-hidden />}
        </button>
      </div>
    </header>
  );
}

/** A thick bar that springs forward on every answer. A sheen sweeps across each time it grows, and the glow
 *  warms with the run of correct answers, so a streak feels like momentum. Still and flat under reduced motion. */
function ProgressBar({ done, total, combo }: { done: number; total: number; combo: number }) {
  const reduce = useReducedMotion();
  const pct = total ? (done / total) * 100 : 0;
  const heat = Math.min(combo, 5) / 5;
  const finished = total > 0 && done >= total;
  return (
    <div className="relative h-3.5 overflow-hidden rounded-full bg-sunken shadow-[inset_0_1px_2px_rgb(15_23_42/0.12)]" role="progressbar" aria-label="Lesson progress" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
      <motion.div
        className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-sage-600 via-sage-500 to-sage-300"
        initial={false}
        animate={{ width: `${pct}%`, boxShadow: `0 0 ${6 + heat * 14}px ${heat * 3}px rgb(90 122 101 / ${0.15 + heat * 0.5})` }}
        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 160, damping: 14, mass: 0.8 }}
      >
        <span aria-hidden className="absolute inset-x-0 top-0 h-1/2 rounded-full bg-white/25" />
        {!reduce && (
          <motion.span
            key={done}
            aria-hidden
            className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent"
            initial={{ x: "-120%" }}
            animate={{ x: "420%" }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
        )}
      </motion.div>
      {finished && !reduce && (
        <motion.span aria-hidden className="absolute inset-0 rounded-full ring-2 ring-sage-300" initial={{ opacity: 0.9, scale: 1 }} animate={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.9 }} />
      )}
    </div>
  );
}

function fmtAnswer(ex: PublicExercise, a: unknown): string {
  if (ex.type === "mc") return ex.options[a as number];
  if (ex.type === "translate") return (a as string[]).join(" ");
  return (a as Pair[]).map((p) => `${p.target} = ${p.english}`).join(", ");
}

const KEYS = ["A", "B", "C", "D", "E", "F"];
const PRAISE = ["Well done", "Right", "Nice one", "Spot on"];

function Mc({ ex, onChange, locked, result }: { ex: Extract<PublicExercise, { type: "mc" }>; onChange: (a: Ans) => void; locked: boolean; result: Feedback | null }) {
  const reduce = useReducedMotion();
  const [sel, setSel] = useState<number | null>(null);
  // Number keys 1 to 4 pick an option.
  useEffect(() => {
    if (locked) return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key) - 1;
      if (Number.isInteger(n) && n >= 0 && n < ex.options.length) { setSel(n); onChange(n); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked, ex.options.length, onChange]);
  return (
    <div role="radiogroup" aria-label="Answers" className="grid gap-3">
      {ex.options.map((o, i) => {
        const picked = sel === i;
        const right = !!result && result.answer === i;
        const wrong = !!result && picked && !result.correct;
        return (
          <motion.button key={i} role="radio" aria-checked={picked} disabled={locked} onClick={() => { setSel(i); onChange(i); }}
            animate={reduce ? undefined : right && picked ? { scale: [1, 1.03, 1] } : wrong ? { x: [0, -7, 7, -5, 5, 0] } : undefined} transition={{ duration: 0.4, ease: "easeOut" }}
            className={cn("group flex items-center gap-4 rounded-card bg-surface px-4 py-4 text-left text-[17px] font-medium text-ink transition-[transform,box-shadow,background-color] duration-100 ease-soft",
              "shadow-[inset_0_0_0_1.5px_var(--line-strong),0_4px_0_var(--raise)]",
              !locked && "hover:bg-canvas active:translate-y-[3px] active:shadow-[inset_0_0_0_1.5px_var(--line-strong),0_1px_0_var(--raise)] motion-reduce:active:translate-y-0",
              picked && !result && "shadow-[inset_0_0_0_2px_var(--ink),0_4px_0_var(--ink)]",
              right && "bg-sage-50 text-sage-700 shadow-[inset_0_0_0_2px_var(--sage-500),0_4px_0_var(--sage-500)]",
              wrong && "bg-coral-50 text-coral-700 shadow-[inset_0_0_0_2px_var(--coral-300),0_4px_0_var(--coral-300)]",
              locked && !right && !wrong && "opacity-60")}>
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg border text-xs font-semibold transition",
              picked && !result ? "border-ink bg-ink text-white" : right ? "border-sage-600 bg-sage-600 text-white" : wrong ? "border-coral-600 bg-coral-600 text-white" : "border-line-strong text-muted group-hover:border-ink/30")}>
              {right ? <Check size={15} strokeWidth={3} aria-hidden /> : wrong ? <X size={15} strokeWidth={3} aria-hidden /> : KEYS[i]}
            </span>
            {o}
          </motion.button>
        );
      })}
    </div>
  );
}

function Translate({ ex, onChange, locked }: { ex: Extract<PublicExercise, { type: "translate" }>; onChange: (a: Ans) => void; locked: boolean }) {
  const [picked, setPicked] = useState<number[]>([]);
  const set = (p: number[]) => { setPicked(p); if (p.length) onChange(p.map((i) => ex.bank[i])); };
  const chip = "rounded-input border px-4 py-2.5 text-[16px] font-medium shadow-[0_3px_0_var(--raise)] transition duration-150 ease-soft active:translate-y-[2px] active:shadow-[0_1px_0_var(--raise)] motion-reduce:active:translate-y-0";
  return (
    <div>
      <div className="flex min-h-[76px] flex-wrap content-start gap-2 rounded-card border border-dashed border-line-strong bg-surface/60 p-3" aria-label="Your answer">
        {picked.length === 0 && <p className="px-1 py-2 text-sm text-muted">Tap the words below in order</p>}
        {picked.map((i, k) => (
          <motion.button layout key={`${i}-${k}`} disabled={locked} onClick={() => set(picked.filter((_, j) => j !== k))} className={cn(chip, "border-ink/20 bg-surface text-ink hover:border-ink/40")}>{ex.bank[i]}</motion.button>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {ex.bank.map((w, i) => {
          const used = picked.includes(i);
          return (
            <button key={i} disabled={locked || used} onClick={() => set([...picked, i])}
              className={cn(chip, used ? "border-transparent bg-sunken text-transparent shadow-none" : "border-line bg-surface text-ink hover:-translate-y-px hover:border-ink/30")}>{w}</button>
          );
        })}
      </div>
    </div>
  );
}

function Match({ ex, onFinish }: { ex: Extract<PublicExercise, { type: "match" }>; onFinish: (answer: Pair[], mistake: boolean) => void }) {
  const [left, setLeft] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const firstChoice = useRef<Record<string, string>>({});
  const mistake = useRef(false);
  const truth = useMemo(() => Object.fromEntries(ex.pairs.map((p) => [p.target, p.english])), [ex]);
  const doneRight = useMemo(() => new Set(matched.map((l) => truth[l])), [matched, truth]);

  function pickRight(r: string) {
    if (!left) return;
    if (!(left in firstChoice.current)) firstChoice.current[left] = r; // only the first try counts towards accuracy
    if (truth[left] === r) {
      playCorrect();
      const m = [...matched, left];
      setMatched(m); setLeft(null);
      if (m.length === ex.left.length) setTimeout(() => onFinish(ex.left.map((t) => ({ target: t, english: firstChoice.current[t] })), mistake.current), 450);
    } else {
      mistake.current = true;
      playWrong();
      setWrong(r); setLeft(null);
      setTimeout(() => setWrong(null), 450);
    }
  }
  const tile = "min-h-[56px] rounded-card border bg-surface px-4 py-3 text-[16px] font-medium shadow-[0_4px_0_var(--raise)] transition duration-150 ease-soft active:translate-y-[3px] active:shadow-[0_1px_0_var(--raise)] motion-reduce:active:translate-y-0";
  return (
    <div>
      <p className="mb-4 text-sm text-muted">Pick a word on the left, then its meaning on the right.</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-3">
          {ex.left.map((l) => {
            const ok = matched.includes(l);
            return <button key={l} disabled={ok} onClick={() => setLeft(l)} aria-pressed={left === l}
              className={cn(tile, ok ? "border-sage-100 bg-sage-50 text-sage-700 shadow-none" : left === l ? "border-ink text-ink ring-4 ring-ink/5" : "border-line text-ink hover:border-ink/30")}>{l}</button>;
          })}
        </div>
        <div className="grid gap-3">
          {ex.right.map((r) => {
            const ok = doneRight.has(r);
            return <button key={r} disabled={ok || !left} onClick={() => pickRight(r)}
              className={cn(tile, ok ? "border-sage-100 bg-sage-50 text-sage-700 shadow-none" : wrong === r ? "border-coral-300 bg-coral-50 text-coral-700" : "border-line text-ink enabled:hover:border-ink/30 disabled:text-ink-2")}>{r}</button>;
          })}
        </div>
      </div>
    </div>
  );
}

const CONFETTI_COLOURS = ["bg-sage-300", "bg-coral-500", "bg-ink", "bg-sage-500", "bg-coral-300"];

/** A short burst on a pass, about two seconds, using the app's own colours. The caller skips it when the user prefers reduced motion. */
function Confetti() {
  const [pieces] = useState(() => Array.from({ length: 22 }, (_, i) => ({
    left: Math.random() * 96, delay: Math.random() * 0.6, spin: 120 + Math.random() * 240, start: Math.random() * 90, colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
  })));
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p, i) => (
        <motion.i key={i} className={cn("absolute top-0 block h-2 w-3 rounded-[2px]", p.colour)} style={{ left: `${p.left}%` }}
          initial={{ y: -14, rotate: p.start, opacity: 1 }} animate={{ y: 560, rotate: p.start + p.spin, opacity: 0 }}
          transition={{ duration: 2.2, delay: p.delay, ease: "easeIn" }} />
      ))}
    </div>
  );
}

const GLOW = { sage: "#dbe8de", warm: "#eae6dc", coral: "#f7e0d6" } as const;
type Beat = "acc" | "time" | "streak" | "sum";
/** How long each finish moment stays on screen. */
const BEAT_MS: Record<Beat, number> = { acc: 3000, time: 2400, streak: 2700, sum: 0 };
const EASE = [0.22, 1, 0.36, 1] as const;

/** Counts from `from` up to `to` once it mounts. With `still` (reduced motion) it simply shows `to`. */
function useCount(to: number, ms: number, still: boolean, from = 0) {
  const [v, setV] = useState(still ? to : from);
  useEffect(() => {
    if (still) { setV(to); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, still, from]);
  return v;
}

const fmtTime = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, "0")}s` : `${Math.round(s)}s`);

/**
 * The finish. A completed lesson plays out one moment at a time: accuracy, then time, then (only on the first lesson of the day, when the streak
 * grows) the streak. The three then settle in a row, and only then do the reward, the prompts and Continue appear. Tapping anywhere skips to the end;
 * with reduced motion it starts there. The celebration (confetti and the chord) is for every completed lesson, whatever the score.
 * A checkpoint that was not passed gets a calm summary instead.
 */
function Results({ r, id }: { r: Result; id: string }) {
  const api = useApi();
  const reduce = !!useReducedMotion();
  const { data: me } = useMe();
  const [voucher, setVoucher] = useState<{ amount: string } | null>(null);
  const [locked, setLocked] = useState<{ amount: string } | null>(null); // earned during the free lessons, claimable once they verify
  const [pending, setPending] = useState(r.voucherPending);
  const [review, setReview] = useState(r.reviewPending);
  useEffect(() => {
    if (!r.voucherPending) return;
    let dead = false;
    api<{ voucher: { amount: string } | null; reviewPending: boolean; locked?: { amount: string } }>("/api/vouchers/issue", { method: "POST", body: JSON.stringify({ attemptId: r.attemptId }) })
      .then((x) => { if (!dead) { setVoucher(x.voucher); setReview(x.reviewPending); setLocked(x.locked ?? null); } })
      .catch(() => {})
      .finally(() => { if (!dead) setPending(false); });
    return () => { dead = true; };
  }, [api, r]);

  const pct = Math.round(r.accuracy * 100);
  const timeText = fmtTime(r.durationS);
  const title = r.passed ? (isCheckpoint(id) ? "Checkpoint cleared" : "Lesson complete") : "Almost there";
  const beats: Beat[] = r.passed ? (r.streakExtended ? ["acc", "time", "streak", "sum"] : ["acc", "time", "sum"]) : ["sum"];
  const last = beats.length - 1;
  const [step, setStep] = useState(reduce ? last : 0);
  const [actions, setActions] = useState(reduce || !r.passed);
  const beat = beats[step];

  useEffect(() => {
    if (step >= last) return;
    const t = setTimeout(() => setStep(step + 1), BEAT_MS[beat]);
    return () => clearTimeout(t);
  }, [step, last, beat]);

  // The reward, prompts and Continue come in once the row has settled.
  useEffect(() => {
    if (beat !== "sum" || actions) return;
    const t = setTimeout(() => setActions(true), 1800);
    return () => clearTimeout(t);
  }, [beat, actions]);

  // Sounds, one per moment. They follow the Sound setting (the speaker in the lesson's top bar).
  useEffect(() => {
    if (reduce || !r.passed) return;
    if (beat === "acc") { playBeat(); const t = setTimeout(playFinish, 1000); return () => clearTimeout(t); }
    if (beat === "time") playBeat();
    if (beat === "streak") playFlame();
    if (beat === "sum") { const ts = [0, 420, 840].slice(0, r.streakExtended ? 3 : 2).map((d) => setTimeout(playTile, d)); return () => ts.forEach(clearTimeout); }
  }, [beat, reduce, r.passed, r.streakExtended]);

  const skip = () => { setStep(last); setActions(true); };
  const glow: keyof typeof GLOW = beat === "time" ? "warm" : beat === "streak" ? "coral" : "sage";
  const label = "text-eyebrow uppercase text-muted";
  const summary = `${pct}% accuracy, ${timeText}${r.passed && r.streakExtended ? `, streak ${r.streak} day${r.streak === 1 ? "" : "s"}` : ""}.`;

  return (
    <div onClick={skip} className="relative min-h-[100dvh] overflow-hidden" style={{ background: "linear-gradient(180deg, #fbfaf6 0%, #f4f0e8 100%)" }}>
      {(Object.keys(GLOW) as (keyof typeof GLOW)[]).map((k) => (
        <motion.div key={k} aria-hidden className="pointer-events-none absolute inset-0" initial={false} animate={{ opacity: glow === k ? 1 : 0 }} transition={{ duration: 0.6 }}
          style={{ background: `radial-gradient(120% 60% at 50% 26%, ${GLOW[k]} 0%, rgb(248 246 241 / 0) 62%)` }} />
      ))}
      {r.passed && !reduce && <Confetti />}
      <main className="relative mx-auto flex min-h-[100dvh] max-w-lg flex-col px-5 pb-8 pt-10">
        <h1 className="sr-only">{title}</h1>
        <p role="status" aria-live="polite" className="sr-only">{summary}</p>
        <div className="grid min-h-[340px] flex-1 place-items-center content-center">
          <AnimatePresence mode="wait" initial={false}>
            {beat === "acc" && <AccuracyBeat key="acc" pct={pct} still={reduce} />}
            {beat === "time" && <TimeBeat key="time" seconds={r.durationS} still={reduce} />}
            {beat === "streak" && <StreakBeat key="streak" streak={r.streak} still={reduce} />}
            {beat === "sum" && (
              <motion.div key="sum" className="grid w-full gap-6" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }}>
                {r.passed && (
                  <div className="flex flex-col items-center text-center">
                    <span aria-hidden className="grid h-[88px] w-[88px] place-items-center rounded-full bg-sage-500 text-white shadow-[0_6px_0_var(--sage-700)]"><Check size={44} strokeWidth={3} /></span>
                    <h2 className="mt-6 text-display-md text-ink" aria-hidden>{title}</h2>
                  </div>
                )}
                {!r.passed && (
                  <div className="text-center">
                    <h2 className="text-display-md text-ink" aria-hidden>{title}</h2>
                    <p className="mx-auto mt-2 max-w-[36ch] text-pretty leading-relaxed text-ink-2">So close. Pass at 80% to clear this checkpoint. Have another go and the words you missed will come up first.</p>
                  </div>
                )}
                <div className="flex justify-center gap-2.5">
                  {[
                    { k: "Accuracy", v: `${pct}%`, icon: <ProgressRing value={r.accuracy} size={40} stroke={5} tone={r.passed ? "sage" : "coral"} /> },
                    { k: "Time", v: timeText, icon: <ClockMark size={40} /> },
                    ...(r.passed && r.streakExtended ? [{ k: "Streak", v: `${r.streak} day${r.streak === 1 ? "" : "s"}`, icon: <Flame3D size={40} /> }] : []),
                  ].map((t, i) => (
                    <motion.div key={t.k} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: reduce ? 0 : i * 0.3, ease: EASE }}
                      className="flex max-w-[120px] flex-1 flex-col items-center gap-1 px-1.5 pb-1 pt-1">
                      {t.icon}
                      <b className="tabular text-[17px] font-semibold tracking-[-0.02em] text-ink">{t.v}</b>
                      <span className="text-xs text-muted">{t.k}</span>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {actions && (
          <motion.div className="grid gap-3" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            {pending && <div className="flex items-center justify-center gap-2 rounded-input bg-sunken px-4 py-3 text-sm text-muted"><span className="h-2 w-2 animate-pulse rounded-full bg-sage-500" /> Working out your reward…</div>}
            {voucher && (
              <ButtonLink href="/earn" variant="subtle" size="lg" block className="justify-between px-5">
                <span className="flex items-center gap-2.5"><Coin3D size={30} />You earned {fmtGD(voucher.amount)} G$</span>
                <span className="flex items-center gap-1 text-sm">Claim <ArrowRight size={15} aria-hidden /></span>
              </ButtonLink>
            )}
            {me && !me.verified && !isCheckpoint(id) && (
              <section aria-label="Verify to earn" className="rounded-card border border-coral-100 bg-coral-50 p-4 text-left">
                <p className="text-sm font-semibold text-ink">{locked ? `You earned ${fmtGD(locked.amount)} G$` : "Verify to earn G$"}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-ink-2">{locked ? "It is waiting for you. Verify with GoodDollar and it is yours to claim." : "Verify with GoodDollar and your lessons start paying G$."}</p>
                <ButtonLink href="/home" size="md" block className="mt-3">Verify to earn</ButtonLink>
              </section>
            )}
            {r.passed && <GoalPrompt />}
            {r.passed && !review && <StakePrompt />}
            {!r.passed && <GoalReminder />}
            {r.passed && <ReminderPrompt />}
            {r.passed && !isCheckpoint(id) && !r.rewardEligible && <Notice tone="info">You scored {pct}%. G$ rewards need 80% or more. Your points still count, and they rise with accuracy.</Notice>}
            {r.passed && !pending && !voucher && review && <Notice tone="info">Your reward is being reviewed. It will show up in Rewards once that clears.</Notice>}
            <ButtonLink href="/learn" size="lg" block variant={voucher ? "secondary" : "primary"} iconRight={ArrowRight}>{r.passed ? "Continue" : "Back to your path"}</ButtonLink>
          </motion.div>
        )}
      </main>
    </div>
  );
}

const beatMotion = (still: boolean) => (still ? {} : { initial: { opacity: 0, y: 14, scale: 0.96 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: -14, scale: 0.96 }, transition: { duration: 0.45, ease: EASE } });

function AccuracyBeat({ pct, still }: { pct: number; still: boolean }) {
  const n = useCount(pct, 1600, still);
  return (
    <motion.div className="flex flex-col items-center" {...beatMotion(still)}>
      <ProgressRing value={pct / 100} size={150} stroke={9} tone="sage" label={`${pct}% accuracy`}>
        <span className="tabular text-4xl font-semibold leading-none tracking-[-0.04em] text-ink">{n}%</span>
      </ProgressRing>
      <p className={cn("mt-4", "text-eyebrow uppercase text-muted")}>Accuracy</p>
    </motion.div>
  );
}

function TimeBeat({ seconds, still }: { seconds: number; still: boolean }) {
  const n = useCount(Math.round(seconds), 1300, still);
  return (
    <motion.div className="flex flex-col items-center" {...beatMotion(still)}>
      <ClockMark size={92} />
      <p className="tabular mt-3 text-[44px] font-semibold leading-none tracking-[-0.04em] text-ink">{fmtTime(n)}</p>
      <p className="mt-3 text-eyebrow uppercase text-muted">Time</p>
    </motion.div>
  );
}

function StreakBeat({ streak, still }: { streak: number; still: boolean }) {
  const n = useCount(streak, 800, still, Math.max(0, streak - 1));
  return (
    <motion.div className="flex flex-col items-center" {...beatMotion(still)}>
      <motion.div initial={still ? false : { scale: 0.6 }} animate={{ scale: [0.6, 1.15, 1] }} transition={{ duration: 0.7, ease: EASE }}><Flame3D size={96} /></motion.div>
      <p className="tabular mt-3 text-[44px] font-semibold leading-none tracking-[-0.04em] text-ink">{n} day{streak === 1 ? "" : "s"}</p>
      <p className="mt-3 text-eyebrow uppercase text-muted">Streak extended</p>
    </motion.div>
  );
}

/** Shown before the questions so a complete beginner meets each word, and hears it, before being asked about it. */
function Intro({ words, tip, scene, lang, title, lives, onStart }: { scene?: string | null; words: { target: string; english: string }[]; tip?: { title: string; body: string } | null; lang: string; title: string; lives: LivesInfo | null; onStart: () => void }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-2xl items-center gap-3 px-3 sm:h-16 sm:px-5">
          <Link href="/learn" aria-label="Quit lesson" className="grid h-9 w-9 place-items-center rounded-full text-ink-2 transition hover:bg-sunken sm:h-10 sm:w-10 hover:text-ink"><X size={20} aria-hidden /></Link>
          <p className="truncate text-sm font-medium text-ink-2">{title}</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-24 pt-3 sm:px-5 sm:pb-36 sm:pt-14">
        {scene && <Illustration scene={scene} alt={`An illustration for ${title}`} className="mx-auto mb-3 max-w-md max-sm:h-[19dvh] max-sm:w-auto sm:mb-8" />}
        <p className="text-eyebrow uppercase text-sage-700">New words</p>
        <h1 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-ink sm:mt-3 sm:text-[2rem]">Meet the words first</h1>
        <p className="mt-1 text-[13px] leading-snug text-muted sm:mt-2 sm:text-[15px]">Tap a word to hear it. Then you will practise them.{lives && ` You have ${lives.lives >= lives.max ? lives.max : `${lives.lives} of ${lives.max}`} lives, shared across lessons. A wrong answer costs one, and one comes back every 30 minutes.`}</p>
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:mt-8 sm:gap-3">
          {words.map((w, i) => (
            <motion.li key={w.target} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}>
              <button onClick={() => speak(w.target, lang)} className="group flex w-full items-center justify-between gap-2 rounded-card border border-line bg-surface p-3 text-left sm:gap-4 sm:p-5 shadow-card transition duration-150 ease-soft hover:border-ink/25 hover:shadow-raised">
                <span><span lang={lang} className="block text-base font-semibold tracking-[-0.015em] text-ink sm:text-xl">{w.target}</span><span className="mt-0.5 block text-[13px] text-muted sm:text-[15px]">{w.english}</span></span>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sage-50 sm:h-10 sm:w-10 text-sage-700 transition group-hover:bg-sage-100"><Volume2 size={18} aria-hidden /></span>
              </button>
            </motion.li>
          ))}
        </ul>
        {tip && (
          <section aria-labelledby="grammar-tip" className="mt-3 rounded-card border border-line bg-sage-50 p-3 sm:mt-8 sm:p-5">
            <p className="text-eyebrow uppercase text-sage-700">Grammar tip</p>
            <h2 id="grammar-tip" className="mt-2 text-lg font-semibold tracking-[-0.01em] text-ink">{tip.title}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{tip.body}</p>
          </section>
        )}
      </main>
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface/90 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pt-5">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-5">
          <p className="hidden text-sm text-muted sm:block">{words.length} new word{words.length === 1 ? "" : "s"}</p>
          <Button onClick={onStart} size="lg" variant="secondary" iconRight={ArrowRight} className="max-sm:w-full sm:min-w-[180px]">Start practice</Button>
        </div>
      </div>
    </div>
  );
}

/** Shown when the last life goes, or when a lesson is opened with none. Lessons wait until the next one is back. */
function OutOfLives({ info, onReady }: { info: LivesInfo; onReady: () => void }) {
  const reduce = useReducedMotion();
  const left = useSecondsUntil(info.nextAt);
  const ready = left <= 0;
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-lg flex-col justify-center px-5 py-12">
      <motion.div initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
        <Card className="overflow-hidden text-center">
          <div className="bg-canvas px-6 pb-8 pt-10">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sunken text-ink-2"><HeartCrack size={30} strokeWidth={1.75} aria-hidden /></span>
            <p className="mt-6 text-eyebrow uppercase text-muted">Lessons paused</p>
            <h1 className="mt-2 text-display-md text-ink">You are out of lives</h1>
            <p className="mx-auto mt-2 max-w-[38ch] text-pretty leading-relaxed text-ink-2">
              {ready ? "A life is back. Pick up where you left off." : `Lives are shared by every lesson, and one comes back every 30 minutes. Your progress and streak are safe.`}
            </p>
          </div>
          <div className="grid gap-3 p-6">
            <Button onClick={onReady} size="lg" block icon={ready ? RotateCcw : undefined} disabled={!ready} autoFocus={ready}>{ready ? "Start this lesson" : `Next life in ${fmtWait(left)}`}</Button>
            <ButtonLink href="/learn" size="lg" block variant="outline">Back to your path</ButtonLink>
          </div>
        </Card>
      </motion.div>
    </main>
  );
}
