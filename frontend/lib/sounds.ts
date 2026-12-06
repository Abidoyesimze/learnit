"use client";

/** Tiny synthesized feedback sounds (Web Audio, no files to download). Playing needs a prior tap, which the Check button and pair taps provide. */
let ctx: AudioContext | null = null;
const KEY = "learnit.sound";

export function soundEnabled(): boolean {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
export function setSoundEnabled(on: boolean) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {}
}

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain: number) {
  const c = ac(); if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

/** Soft, very short tick the moment Check is pressed, so the button answers before the network does. */
export function playTap() {
  if (!soundEnabled()) return;
  tone(440, 0, 0.05, "sine", 0.1);
  tone(660, 0.012, 0.05, "sine", 0.06);
}

/** Bright rising two-note chime. */
export function playCorrect(inARow = 1) {
  if (!soundEnabled()) return;
  // Each answer in a row lifts the chime a whole tone, up to a fifth, so a run feels like it is building.
  const lift = 2 ** ((Math.min(Math.max(inARow, 1) - 1, 4) * 2) / 12);
  tone(659.25 * lift, 0, 0.16, "sine", 0.22);   // E5
  tone(987.77 * lift, 0.09, 0.28, "sine", 0.2); // B5
}

/** Low, short, descending buzz. */
export function playWrong() {
  if (!soundEnabled()) return;
  tone(196, 0, 0.18, "triangle", 0.25);    // G3
  tone(155.56, 0.12, 0.26, "triangle", 0.25); // Eb3
}

/** One soft blip per finish moment (accuracy, time). */
export function playBeat() {
  if (!soundEnabled()) return;
  tone(783.99, 0, 0.18, "sine", 0.12); // G5
}

/** Bright three-note chime for the streak. */
export function playFlame() {
  if (!soundEnabled()) return;
  tone(587.33, 0, 0.14, "sine", 0.18);  // D5
  tone(739.99, 0.08, 0.14, "sine", 0.18); // F#5
  tone(987.77, 0.16, 0.3, "sine", 0.18);  // B5
}

/** A small pop as each result tile appears. */
export function playTile() {
  if (!soundEnabled()) return;
  tone(880, 0, 0.1, "sine", 0.1); // A5
}

/** The finish: a warm major chord swelling in together. Plays on every completed lesson, whatever the score. */
export function playFinish() {
  if (!soundEnabled()) return;
  [261.63, 329.63, 392, 523.25].forEach((f, k) => { // C4 E4 G4 C5
    tone(f, k * 0.04, 1.1, "triangle", 0.14);
    tone(f * 2, k * 0.04, 0.9, "sine", 0.05);
  });
}
