/**
 * How one screen follows the shared one. Pure, so every decision is unit-tested.
 * No network traffic: it only compares the local player with the server's timeline.
 */
import { INTRO_MS, positionAt, type CinemaView } from "./cinema";

export type Phase = "lobby" | "intro" | "playing" | "paused";
export function phaseAt(s: CinemaView | null, now: number): Phase {
  if (!s?.show) return "lobby";
  if (now < s.startedAt + INTRO_MS) return "intro";
  return s.playing ? "playing" : "paused";
}

export type Target = { playing: boolean; position: number };
/** Before `at`, play has been pressed but both screens are still lining up. */
export const targetAt = (s: CinemaView, now: number): Target => ({ playing: s.playing && now >= s.at, position: positionAt(s, now) });

export type Snapshot = { time: number; duration: number; paused: boolean; buffering: boolean; ended: boolean; rate: number };
export type Plan = { seek?: number; play?: true; pause?: true; rate?: number };
export type Tuning = { slack: number; hard: number; canRate: boolean; settle?: number };
/**
 * A plain video can be nudged by 5 %. YouTube only offers coarse speeds, so a lag left over from
 * buffering (beyond `settle`) is corrected with a single seek once playback is steady.
 */
export const TUNING: Record<"file" | "youtube", Tuning> = {
  file: { slack: 0.3, hard: 1.0, canRate: true },
  youtube: { slack: 0.5, hard: 1.5, canRate: false, settle: 0.45 },
};

export type SyncMemory = { lastSeek: number; seeks: number[]; steady: number | null; settles: number };
export const newMemory = (): SyncMemory => ({ lastSeek: -1e9, seeks: [], steady: null, settles: 0 });

const SOFT = 0.12, SETTLED = 0.04; // seconds of drift

/**
 * What to do with the local player right now. Never fights buffering, never seeks twice in
 * quick succession, and backs off when a connection keeps falling behind.
 * `mono` is a monotonic millisecond clock.
 */
export function planSync(p: Snapshot, t: Target, mem: SyncMemory, mono: number, tune: Tuning): Plan {
  const end = p.duration > 0 ? p.duration : Infinity;
  const want = Math.min(t.position, end);
  const recent = () => mem.seeks.filter((x) => mono - x < 30_000);
  const seek = (gap: number) => {
    if (mono - mem.lastSeek < gap) return false;
    mem.steady = null;
    mem.lastSeek = mono;
    mem.seeks = [...recent(), mono];
    return true;
  };
  const plan: Plan = {};

  if (!t.playing) {
    mem.steady = null;
    mem.settles = 0;
    if (!p.paused && !p.ended) plan.pause = true;
    if (Math.abs(p.time - want) > tune.slack && !p.buffering && seek(800)) plan.seek = want;
    if (p.rate !== 1) plan.rate = 1;
    return plan;
  }
  // Past the end: let it finish, never loop or re-seek.
  if (t.position >= end - 0.2) return p.rate !== 1 ? { rate: 1 } : {};
  const drift = p.time - want;
  if (p.paused || p.ended) {
    mem.steady = null;
    if (Math.abs(drift) > tune.slack && seek(800)) plan.seek = want;
    plan.play = true;
    if (p.rate !== 1) plan.rate = 1;
    return plan;
  }
  if (p.buffering) { mem.steady = null; return {}; }
  if (Math.abs(drift) > tune.hard) {
    if (!seek(recent().length >= 4 ? 10_000 : 2500)) return {};
    mem.settles = 0;
    return { seek: Math.min(end, want + 0.15), ...(p.rate !== 1 ? { rate: 1 } : {}) };
  }
  if (tune.settle !== undefined && Math.abs(drift) > tune.settle && mem.settles < 2) {
    mem.steady ??= mono;
    if (mono - mem.steady >= 4000 && seek(8000)) {
      mem.settles++;
      return { seek: Math.min(end, want + 0.3) };
    }
  }
  if (!tune.canRate) return {};
  const nudging = p.rate !== 1;
  if (Math.abs(drift) > SOFT || (nudging && Math.abs(drift) > SETTLED)) {
    const rate = drift > 0 ? 0.95 : 1.05;
    return p.rate === rate ? {} : { rate };
  }
  return nudging ? { rate: 1 } : {};
}

/** NTP-style estimate of the server clock from request timings; trusts the quickest recent sample. */
export class ClockEstimator {
  private samples: { offset: number; delay: number; at: number }[] = [];
  /** `sent`/`received` are monotonic ms here; `serverIn`/`serverOut` are server epoch ms. */
  add(sent: number, serverIn: number, serverOut: number, received: number) {
    if (![sent, serverIn, serverOut, received].every(Number.isFinite)) return;
    const delay = Math.max(0, received - sent - (serverOut - serverIn));
    const offset = (serverIn - sent + (serverOut - received)) / 2;
    this.samples = [...this.samples.filter((s) => received - s.at < 90_000), { offset, delay, at: received }].slice(-16);
  }
  /** Server epoch ms, or null before the first sample. */
  now(mono: number): number | null {
    if (!this.samples.length) return null;
    return mono + this.samples.reduce((a, b) => (b.delay < a.delay ? b : a)).offset;
  }
}

export type Box = { x: number; y: number; w: number; h: number };
/**
 * Where the video goes, in CSS pixels: exactly on the in-world screen, shrunk only as far as needed
 * so the controls never cover it; or, expanded, as large as the space above the controls allows.
 */
export function screenBox(screen: Box | null, view: { w: number; h: number }, controlsTop: number, expanded: boolean, minHeight = 0): Box | null {
  const bottom = Math.max(140, controlsTop - 6);
  if (expanded) {
    const top = view.h < 520 ? 8 : 52;
    const h = Math.max(minHeight, Math.min(bottom - top, ((view.w - 8) * 9) / 16));
    const w = Math.min(view.w - 8, (h * 16) / 9);
    return { x: Math.round((view.w - w) / 2), y: Math.round(top + Math.max(0, bottom - top - h) / 2), w: Math.round(w), h: Math.round(h) };
  }
  if (!screen) return null;
  const y = Math.max(screen.y, 4);
  const k = Math.min(1, (view.w - 4) / screen.w, (bottom - y) / screen.h);
  const w = screen.w * k, h = Math.max(screen.h * k, Math.min(minHeight, bottom - y));
  let x = screen.x + (screen.w - w) / 2;
  // Mostly on the page: keep all of it there. Walked away from it: let it follow the room.
  if (Math.min(screen.x + screen.w, view.w) - Math.max(screen.x, 0) > screen.w / 2) x = Math.min(Math.max(x, 2), view.w - 2 - w);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

/** m:ss, or h:mm:ss for long films. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
