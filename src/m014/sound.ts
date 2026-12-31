"use client";
/** Small original sounds made with oscillators. They follow the game's existing sound-effects switch. */
import { audio } from "@/game/audio";

let ctx: AudioContext | null = null;
function at() {
  if (typeof window === "undefined" || !audio.sfxOn || document.hidden) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}
// Phones only start audio from a touch, and some of these sounds play on a timer: unlock early.
if (typeof window !== "undefined") {
  const unlock = () => { if (at()) window.removeEventListener("pointerdown", unlock); };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock, { once: true });
}
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
function note(c: AudioContext, midi: number, when: number, len: number, gain: number, type: OscillatorType = "sine") {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = hz(midi);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, when + len);
  o.connect(g); g.connect(c.destination); o.start(when); o.stop(when + len + 0.05);
}
function play(notes: [number, number][], len: number, gain: number, type?: OscillatorType) {
  const c = at();
  if (!c) return;
  for (const [midi, beat] of notes) note(c, midi, c.currentTime + 0.02 + beat, len, gain, type);
}

/** Each of the seven flowers has its own little voice. */
const BLOOM: Record<string, [number, number][]> = {
  arrived: [[79, 0], [86, 0.18], [91, 0.36]],
  coffee: [[60, 0], [64, 0.14], [67, 0.28], [71, 0.42]],
  pizza: [[67, 0], [67, 0.1], [72, 0.24], [76, 0.34]],
  bookshop: [[69, 0], [72, 0.22], [76, 0.44], [74, 0.66]],
  study: [[84, 0], [83, 0.3], [79, 0.6]],
  film: [[62, 0], [69, 0.12], [74, 0.24], [78, 0.4]],
  rose: [[72, 0], [76, 0.16], [79, 0.32], [84, 0.48], [83, 0.8], [79, 0.98], [84, 1.2]],
};
export const bloomSound = (id: string) => play(BLOOM[id] ?? BLOOM.arrived, 0.9, 0.07, "triangle");
export const chime = (step: number) => play([[72 + [0, 2, 4, 7, 9][step % 5], 0]], 1.4, 0.035);
export const starSound = (n: number) => play([[76 + [0, 2, 4, 7, 9, 12, 14][n % 7], 0], [88, 0.09]], 1.1, 0.05);
export const unwrap = () => play([[55, 0], [62, 0.08], [67, 0.16], [74, 0.24], [79, 0.34], [86, 0.5]], 0.5, 0.06, "triangle");
export const finaleBell = () => play([[60, 0], [67, 0.5], [72, 1], [76, 1.5]], 2.5, 0.03);
/** The teddy's music box: an original eight-bar lullaby written for this world. */
const LULLABY = [76, 79, 83, 81, 79, 0, 74, 76, 78, 81, 79, 0, 76, 79, 84, 83, 81, 79, 78, 74, 76, 0];
export const lullaby = () => play(LULLABY.flatMap((n, i): [number, number][] => (n ? [[n, i * 0.36]] : [])), 1.2, 0.055);
