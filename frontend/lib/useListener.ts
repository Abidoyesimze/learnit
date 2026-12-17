"use client";
import { useCallback, useEffect, useRef, useState } from "react";

// The browser's own speech recognition (Chrome, Edge, Android Chrome, iPhone Safari). It is free and runs through the browser
// maker's service; Brave and Firefox do not offer it. TypeScript's DOM types do not include it, so the parts we use are typed here.
type Alt = { transcript: string };
type Result = { isFinal: boolean; 0: Alt; length: number };
type ResultEvent = { resultIndex: number; results: { length: number; [i: number]: Result } };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Whether this browser can listen at all. False on the server and in Brave and Firefox. */
export const canListen = () => ctor() !== null;

export type ListenError = "denied" | "unsupported" | "network" | "no-mic" | "failed";

/** How long a pause after some words ends the turn. Long enough for a beginner to look for the next word. */
const SILENCE_MS = 1300;
/** How long to wait for any words before giving up on the turn. */
const QUIET_SECONDS = 10;

/**
 * Listens for one turn. `heard` is the live caption while the learner speaks. The turn ends on its own once they stop talking
 * (`silenceMs` of quiet after some words), after `quietSeconds` with no words at all, at `maxSeconds`, or when they tap stop().
 * Then `onDone` gets everything heard ("" when nothing was). cancel() ends it with no onDone.
 */

export function useListener({ lang, maxSeconds, onDone, onError }: { lang: string; maxSeconds: number; onDone: (text: string) => void; onError: (e: ListenError) => void }) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<Recognition | null>(null);
  const finals = useRef("");
  const interim = useRef("");
  const cancelled = useRef(false);
  const failed = useRef(false);
  const timer = useRef<number>(0);
  const silence = useRef<number>(0);
  const cb = useRef({ onDone, onError });
  cb.current = { onDone, onError };

  const start = useCallback(() => {
    if (rec.current) return;
    const Ctor = ctor();
    if (!Ctor) { cb.current.onError("unsupported"); return; }
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true; // some browsers (Android, Safari) still end at the first pause: that just sends sooner
    r.interimResults = true;
    r.maxAlternatives = 1;
    finals.current = ""; interim.current = ""; cancelled.current = false; failed.current = false;
    r.onresult = (e) => {
      let fin = "", mid = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) fin += res[0].transcript + " "; else mid += res[0].transcript + " ";
      }
      finals.current = fin; interim.current = mid;
      const text = (fin + mid).replace(/\s+/g, " ").trim();
      setHeard(text);
      // Words keep coming in while they talk; a pause with no new words means they finished.
      clearTimeout(silence.current);
      if (text) silence.current = window.setTimeout(() => rec.current?.stop(), SILENCE_MS);
    };
    r.onerror = (e) => {
      if (e.error === "aborted" || e.error === "no-speech") return; // ended by us, or silence: onend handles both
      failed.current = true;
      cb.current.onError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied"
        : e.error === "network" ? "network" : e.error === "audio-capture" ? "no-mic" : "failed");
    };
    r.onend = () => {
      clearInterval(timer.current);
      clearTimeout(silence.current);
      rec.current = null;
      setListening(false); setSeconds(0);
      // Some browsers end before marking the last words final: keep them.
      const text = (finals.current + interim.current).replace(/\s+/g, " ").trim();
      setHeard("");
      if (!cancelled.current && !failed.current) cb.current.onDone(text);
    };
    try { r.start(); } catch { cb.current.onError("failed"); return; }
    rec.current = r;
    setListening(true); setHeard(""); setSeconds(0);
    const began = Date.now();
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setSeconds(s);
      if (s >= maxSeconds || (s >= QUIET_SECONDS && !finals.current.trim() && !interim.current.trim())) rec.current?.stop();
    }, 250);
  }, [lang, maxSeconds]);

  /** Finish the turn and send what was heard. */
  const stop = useCallback(() => { rec.current?.stop(); }, []);

  /** Throw the turn away. */
  const cancel = useCallback(() => { cancelled.current = true; rec.current?.abort(); }, []);

  useEffect(() => () => { cancelled.current = true; rec.current?.abort(); clearInterval(timer.current); clearTimeout(silence.current); }, []);

  return { listening, heard, seconds, start, stop, cancel };
}
