/**
 * The posable character: numbers instead of frames, so any two poses can be blended.
 * Pure maths — painted by rig-art.ts, choreographed by choreography.ts, checked by Vitest.
 *
 * Coordinates are native pixels from the point between the feet: +x is screen right, -y is up.
 * Useful heights: belt -8, shoulder -12, mouth -16, eyes -19, top of the hair -25.
 */
import type { Dir } from "./bridge";
import type { Eyes, Mouth } from "./character";

/**
 * Where a hand is. `rx, ry` is an offset from the shoulder and moves with the body; `ax, ay` is a
 * fixed point (a partner's back, a joined hand). `pin` fades from the first to the second.
 * `z`: -1 behind both people, 0 part of my own body, 1 in front of both.
 */
export type Arm = { rx: number; ry: number; ax: number; ay: number; pin: number; bend: number; z: -1 | 0 | 1; grip: boolean };
export type Legs = "stand" | "sit" | "kneel" | "walk0" | "walk1" | "walk2" | "walk3";
export type Item = "rose" | "bud";

export type Rig = {
  face: Dir;
  legs: Legs;
  eyes: Eyes;
  mouth: Mouth;
  item: Item | null;
  /** Which arm holds the item. */
  hold: 1 | 2;
  wear: boolean;
  lift: number; // off the ground
  bx: number; // hips, sideways: the feet stay planted
  by: number; // body down (crouch) or up (tiptoe)
  lean: number; // shoulders relative to the hips
  hx: number; hy: number; tilt: number; // head relative to the shoulders
  swing: number; // loose hair
  blush: number;
  gaze: number;
  /** Feet: near / far in profile, screen left / right otherwise. x offset, y lift. */
  f1x: number; f1y: number; f2x: number; f2y: number;
  /** Arms, in the same order as the feet. */
  a1: Arm; a2: Arm;
};

/** Hanging at the side. */
export const hang = (z: Arm["z"] = 0): Arm => ({ rx: 0, ry: 4, ax: 0, ay: 0, pin: 0, bend: 0, z, grip: false });
/** At an offset from the shoulder. */
export const reach = (rx: number, ry: number, bend = 0, z: Arm["z"] = 1): Arm => ({ rx, ry, ax: rx, ay: ry - 12, pin: 0, bend, z, grip: false });
/** On a fixed point. `grip` shows only the hand in front: an arm that disappears behind somebody. */
export const touch = (ax: number, ay: number, bend = 0, z: Arm["z"] = 1, grip = false): Arm => ({ rx: 0, ry: 4, ax, ay, pin: 1, bend, z, grip });

export const viewOf = (d: Dir) => (d === "left" || d === "right" ? "side" : d);
/** Standing at ease; exactly the idle frame of the walking sheet. */
export function stand(face: Dir): Rig {
  return {
    face, legs: "stand", eyes: "open", mouth: "rest", item: null, hold: 1, wear: false,
    lift: 0, bx: 0, by: 0, lean: 0, hx: 0, hy: 0, tilt: 0, swing: 0, blush: 0, gaze: 0, f1x: 0, f1y: 0, f2x: 0, f2y: 0,
    a1: hang(), a2: hang(viewOf(face) === "side" ? -1 : 0),
  };
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => { const c = clamp(k); return c * c * (3 - 2 * c); };
export type Ease = "io" | "out" | "in" | "back" | "lin";
const EASE: Record<Ease, (k: number) => number> = {
  io: smooth,
  out: (k) => 1 - (1 - k) ** 3,
  in: (k) => k * k,
  back: (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, // a small overshoot, then settles
  lin: (k) => k,
};

const NUMBERS = ["lift", "bx", "by", "lean", "hx", "hy", "tilt", "swing", "blush", "gaze", "f1x", "f1y", "f2x", "f2y"] as const;

function mixArm(a: Arm, b: Arm, k: number): Arm {
  return {
    rx: lerp(a.rx, b.rx, k), ry: lerp(a.ry, b.ry, k), ax: lerp(a.pin ? a.ax : b.ax, b.pin ? b.ax : a.ax, k), ay: lerp(a.pin ? a.ay : b.ay, b.pin ? b.ay : a.ay, k),
    pin: lerp(a.pin, b.pin, k), bend: lerp(a.bend, b.bend, k),
    // An arm leaves its resting layer at once and only returns to it at the very end.
    z: b.z !== 0 ? b.z : k > 0.85 ? 0 : a.z,
    // The hand appears on the shoulder when it arrives, not on the way.
    grip: k > 0.9 ? b.grip : a.grip && k < 0.1,
  };
}

/** Blends two poses. Faces lead the movement; a change of view is a clean turn, never a smear. */
export function mixRig(a: Rig, b: Rig, k: number): Rig {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const r = { ...(k < 0.5 ? a : b) };
  for (const n of NUMBERS) r[n] = lerp(a[n], b[n], k);
  r.eyes = k < 0.35 ? a.eyes : b.eyes;
  r.mouth = k < 0.35 ? a.mouth : b.mouth;
  // Things change hands exactly on a key, where both hands are in the same place.
  r.item = a.item; r.hold = a.hold; r.wear = a.wear;
  if (a.face === b.face) { r.a1 = mixArm(a.a1, b.a1, k); r.a2 = mixArm(a.a2, b.a2, k); }
  return r;
}

const flipArm = (a: Arm): Arm => ({ ...a, rx: -a.rx, ax: -a.ax, bend: -a.bend });
/** The same pose for somebody standing on the other side. */
export function mirrorRig(r: Rig): Rig {
  const side = viewOf(r.face) === "side";
  const m: Rig = { ...r, face: r.face === "left" ? "right" : r.face === "right" ? "left" : r.face, bx: -r.bx, lean: -r.lean, hx: -r.hx, tilt: -r.tilt, swing: -r.swing, gaze: -r.gaze };
  if (side) return { ...m, f1x: -r.f1x, f2x: -r.f2x, a1: flipArm(r.a1), a2: flipArm(r.a2) };
  return { ...m, f1x: -r.f2x, f1y: r.f2y, f2x: -r.f1x, f2y: r.f1y, a1: flipArm(r.a2), a2: flipArm(r.a1), hold: r.hold === 1 ? 2 : 1 };
}

/** Moves the whole upper body and everything it holds sideways: two people swaying as one. */
export function drift(r: Rig, dx: number): Rig {
  return dx ? { ...r, bx: r.bx + dx, a1: { ...r.a1, ax: r.a1.ax + dx }, a2: { ...r.a2, ax: r.a2.ax + dx } } : r;
}

export const shoulder = (r: Rig, i: 1 | 2) => ({
  x: Math.round(r.bx + r.lean) + (viewOf(r.face) === "side" ? 0 : i === 1 ? -5 : 5),
  y: -12 + Math.round(r.by) - Math.round(r.lift),
});
export function handOf(r: Rig, i: 1 | 2) {
  const m = i === 1 ? r.a1 : r.a2, s = shoulder(r, i);
  return { x: lerp(s.x + m.rx, m.ax, m.pin), y: lerp(s.y + m.ry, m.ay, m.pin) };
}
export const atEase = (m: Arm) => m.pin < 0.05 && Math.abs(m.rx) <= 2.5 && Math.abs(m.ry - 4) <= 1.5;

/* ------------------------------------------------------------------ tracks */

/** "Be in this pose at this moment." Anything not mentioned carries over from the key before. */
export type Key = [at: number, pose: Partial<Rig>, ease?: Ease];
export type Track = { at: number; rig: Rig; ease: Ease }[];
export function track(face: Dir, keys: Key[]): Track {
  let rig = stand(face);
  return keys.map(([at, pose, ease = "io"]) => {
    // Turning around puts the arms down first, unless the key says otherwise.
    if (pose.face && viewOf(pose.face) !== viewOf(rig.face)) rig = { ...rig, a1: hang(), a2: hang(viewOf(pose.face) === "side" ? -1 : 0), f1x: 0, f1y: 0, f2x: 0, f2y: 0 };
    rig = { ...rig, ...pose };
    return { at, rig, ease };
  });
}
export function sample(tr: Track, t: number): Rig {
  if (t <= tr[0].at) return tr[0].rig;
  for (let i = 1; i < tr.length; i++) {
    if (t < tr[i].at) return mixRig(tr[i - 1].rig, tr[i].rig, EASE[tr[i].ease]((t - tr[i - 1].at) / (tr[i].at - tr[i - 1].at)));
  }
  return tr[tr.length - 1].rig;
}
