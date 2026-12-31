/**
 * What two people do together, as pure functions of the time since they reached each other.
 *
 * Poses are written for somebody standing on the left with their partner on the right (+x); whoever
 * stands on the other side plays the mirrored version. Both screens evaluate this with the same
 * server clock, so they show the same moment without exchanging anything, and somebody who arrives
 * late simply starts in the middle.
 *
 * In every reaction one of the two plays part `p` and the other part `q` (see MOVES).
 */
import type { Dir } from "./bridge";
import type { Sfx } from "./audio";
import { clamp, drift, hang, lerp, mirrorRig, mixRig, reach, sample, smooth, stand, touch, track, viewOf, type Rig } from "./rig";

export const KINDS = ["hug", "kiss", "hands", "dance", "flower", "comfort", "laugh", "five"] as const;
export type Kind = (typeof KINDS)[number];

/** `gap`: half the distance between their feet. `p`: who plays the first part. */
export const MOVES: Record<Kind, { length: number; gap: number; p: "host" | "asker" }> = {
  hug: { length: 5400, gap: 6, p: "host" },
  kiss: { length: 5200, gap: 7, p: "host" },
  hands: { length: 1500, gap: 5.5, p: "asker" }, // then they walk, until somebody lets go
  dance: { length: 19_200, gap: 7, p: "host" },
  flower: { length: 6800, gap: 9, p: "asker" },
  comfort: { length: 8300, gap: 7, p: "asker" }, // and they stay sitting, for as long as they like
  laugh: { length: 5400, gap: 8, p: "asker" },
  five: { length: 1900, gap: 8, p: "asker" },
};

/**
 * Comfort on a bench or a sofa. `p`, `q`: who was sitting there already. `dy`: from the seat to the
 * floor in front of it. `half`: half the distance between the two places.
 */
export type Seating = { dir: "down" | "up"; p: boolean; q: boolean; dy: number; half: number };
export type Setting = { flip: boolean; roam: boolean; seat?: Seating };
/** Position relative to the anchor, and the pose. `sat`: 0 standing … 1 on the seat. */
export type Actor = { x: number; y: number; rig: Rig; sat: number };
/** `front`: whose body is drawn over the other when their feet are level. */
export type Moment = { p: Actor; q: Actor; front: "p" | "q" };

const wave = (t: number, period: number) => Math.sin((t / period) * Math.PI * 2);
/** 0 → 1 → 1 → 0, with soft edges. */
const during = (t: number, from: number, to: number, edge = 300) => smooth((t - from) / edge) * smooth((to - t) / edge);
/** A number that visits values at given times. */
function lane(t: number, keys: readonly (readonly [number, number])[]) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], smooth((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys[keys.length - 1][1];
}

/* -------------------------------------------------------------------- hug */

const HUG_P = track("right", [
  [0, { mouth: "smile" }],
  [280, { lean: -1, by: 1, eyes: "happy", mouth: "grin", a1: reach(6, -2, 1), a2: reach(7, -5, -1, -1) }],
  [600, { lean: 2, by: 0, a1: touch(13, -9, 1.5), a2: touch(14, -13, -1, -1) }, "out"],
  [760, { by: 1, lean: 2.6, eyes: "soft", mouth: "smile" }],
  [1000, { by: 0, lean: 2, hy: -1, tilt: 1 }],
  [4300, {}],
  [4700, { lean: 0.4, hy: 0, tilt: 0, eyes: "happy", a1: touch(5, -8, 1), a2: touch(6, -9, 0, -1) }],
  [5050, {}],
  [5400, { lean: 0, eyes: "open", a1: hang(), a2: hang(-1) }],
]);
const HUG_Q = track("right", [
  [0, { mouth: "smile" }],
  [340, { lean: -1, by: 1, eyes: "happy", mouth: "grin", blush: 1, a1: reach(5, -5, 1), a2: reach(6, -7, -1, -1) }],
  [640, { lean: 2, by: 0, a1: touch(11.5, -13, 1), a2: touch(13, -14, -1, -1) }, "out"],
  [780, { by: 1, eyes: "soft", mouth: "smile" }],
  [1080, { by: 1, lean: 2.4, hx: 0.6, hy: 1, tilt: 1 }], // tucked under his chin
  [4300, {}],
  [4750, { lean: 0.4, by: 0, hx: 0, hy: 0, tilt: 0, eyes: "happy", a1: touch(7, -8, 1), a2: touch(6, -9, 0, -1) }],
  [5050, {}],
  [5400, { lean: 0, eyes: "open", a1: hang(), a2: hang(-1), blush: 0 }],
]);

/* ------------------------------------------------------------------- kiss */

const KISS_P = track("right", [
  [0, { mouth: "smile" }],
  [380, { lean: 0.6, blush: 1, a1: touch(6, -8, 1), a2: touch(7, -9, 0, -1) }],
  [1000, { mouth: "rest" }],
  [1550, { lean: 1, tilt: 1, eyes: "soft", mouth: "kiss", a1: touch(13, -9, 1.5) }],
  [2950, {}],
  [3400, { lean: 0.4, tilt: 0, eyes: "happy", mouth: "smile", blush: 2, a1: touch(6, -8, 1) }],
  [3850, { lean: 1.6, tilt: 1, eyes: "soft" }], // forehead to forehead
  [4650, {}],
  [5200, { lean: 0, tilt: 0, eyes: "open", blush: 0, a1: hang(), a2: hang(-1) }],
]);
const KISS_Q = track("right", [
  [0, { mouth: "smile" }],
  [460, { lean: 0.4, blush: 1, a1: touch(8, -8, 1), a2: touch(7, -9, 0, -1) }],
  [1050, { by: 1, mouth: "rest" }], // gathers herself…
  [1550, { by: -1, hy: 1, lean: 1, tilt: -0.6, eyes: "soft", mouth: "kiss", a1: touch(11, -12, 1) }, "out"], // …and up on tiptoe
  [1900, { f2x: -3, f2y: 3 }], // one foot leaves the ground
  [2750, {}],
  [2950, { f2x: 0, f2y: 0 }],
  [3350, { by: 0, hy: 0, lean: 0.4, tilt: 0, eyes: "happy", mouth: "grin", blush: 2, a1: touch(8, -8, 1) }],
  [3850, { lean: 1.6, tilt: 1, eyes: "soft", mouth: "smile" }],
  [4650, {}],
  [5200, { lean: 0, tilt: 0, eyes: "open", blush: 0, a1: hang(), a2: hang(-1) }],
]);

/* ------------------------------------------------------------------ hands */

const HANDS_P = track("right", [
  [0, { mouth: "smile" }],
  [420, { eyes: "happy", lean: 0.6, a1: touch(4.5, -8, 1) }], // offers a hand
  [900, {}],
  [1100, { face: "down", lean: 0, gaze: 1, a2: touch(4.5, -8, -1) }],
  [1500, { gaze: 0, eyes: "open" }],
]);
const HANDS_Q = track("right", [
  [0, { mouth: "smile" }],
  [250, { blush: 1 }],
  [620, { eyes: "happy", lean: 0.6, a1: touch(4.5, -8, 1) }],
  [950, {}],
  [1150, { face: "down", lean: 0, gaze: 1, a2: touch(4.5, -8, -1) }],
  [1500, { gaze: 0, eyes: "open", blush: 0 }],
]);

/* ----------------------------------------------------------------- flower */

const FLOWER_P = track("right", [
  [0, { mouth: "smile" }],
  [320, { eyes: "happy", tilt: 1, a1: reach(-5, 3, -1, -1) }], // something behind the back
  [321, { item: "rose" }],
  [900, { tilt: -1, lean: -0.6 }],
  [1300, { legs: "kneel", by: 3, lean: 1, tilt: 0, mouth: "grin", a1: reach(7, -3, -2) }, "back"],
  [2300, { lean: 1.6 }],
  [2750, {}],
  [2751, { item: null }],
  [3200, { lean: 0, mouth: "smile", a1: hang() }],
  [3650, { legs: "stand", by: 0 }],
  [4050, { a1: reach(-3, -8, -2), blush: 1, hy: 1 }], // suddenly shy: a hand behind the head
  [5300, {}],
  [5800, { a1: hang(), hy: 0 }],
  [6800, { eyes: "open", blush: 0 }],
]);
const FLOWER_Q = track("right", [
  [0, {}],
  [520, { tilt: 1, lean: 0.6 }], // what are you hiding?
  [1250, { tilt: 0 }],
  [1420, { eyes: "wide", mouth: "oh", lean: -0.6, a1: reach(5, -3, 2), a2: reach(6, -4, 0, -1) }, "out"],
  [1560, { lift: 3 }, "out"],
  [1720, { lift: 0, by: 1 }, "in"],
  [1900, { by: 0, blush: 2, eyes: "happy", mouth: "grin" }],
  [2750, { lean: 2.4, a1: touch(9, -12, 1), a2: hang(-1) }],
  [2751, { item: "rose" }],
  [3400, { lean: 0, hy: 1, eyes: "soft", mouth: "smile", a1: reach(6, 2, 2) }], // breathes it in
  [4300, {}],
  [4420, { hy: 0, a1: reach(6, 0, 3) }],
  [4421, { item: "bud" }],
  [4850, { eyes: "happy", a1: reach(-1, -7, 3) }], // …and into her hair
  [5100, {}],
  [5101, { item: null, wear: true }],
  [5500, { a1: hang(), tilt: 1, mouth: "grin" }],
  [6300, {}],
  [6800, { tilt: 0, eyes: "open", mouth: "smile", blush: 0 }],
]);

/* ------------------------------------------------------------------ laugh */

const BELLY = { a1: reach(4, 2, 2, 0), a2: reach(-4, 3, -2, 0) } as const;
const LAUGH_P = track("right", [
  [0, { mouth: "smile" }],
  [320, { lean: 2, eyes: "happy", a1: reach(5, -4, 2) }], // "listen to this one…"
  [1050, {}],
  [1200, { lean: 0, eyes: "wide", mouth: "rest", a1: hang() }],
  [1500, {}],
  [1700, { by: 1, lean: 3, hy: 1, eyes: "laugh", mouth: "open", a1: reach(2, 4, 3) }, "back"], // doubled over
  [2800, {}],
  [3000, { face: "down", by: 0, lean: 0, hy: -1, ...BELLY }],
  [3950, {}],
  [4250, { hy: 0, eyes: "happy", mouth: "grin", a1: hang(), a2: reach(-1, -6, -2.5) }], // wipes away a tear
  [4650, {}],
  [4850, { face: "right", mouth: "smile" }],
  [5400, { eyes: "open" }],
]);
const LAUGH_Q = track("right", [
  [0, {}],
  [380, { lean: 1.6, tilt: 1, mouth: "smile" }], // leans in to hear
  [1100, {}],
  [1280, { lean: 0, tilt: 0, eyes: "wide", mouth: "oh" }],
  [1480, {}],
  [1600, { face: "down", hy: -1, eyes: "laugh", mouth: "open", ...BELLY }],
  [2800, {}],
  [3000, { face: "right", by: 1, lean: 3, hy: 1, a1: touch(11.5, -11, 1.5) }, "back"], // has to hold on to him
  [4000, {}],
  [4400, { by: 0, lean: 0, hy: 0, eyes: "happy", mouth: "grin", a1: reach(3, 4, 2) }],
  [5000, { a1: hang(), mouth: "smile" }],
  [5400, { eyes: "open" }],
]);

/* ---------------------------------------------------------------- comfort */

const SIT_AT = 1050, SETTLED = 1760;
const COMFORT_P = track("right", [
  [0, {}],
  [420, { lean: 1.4, tilt: 1, a1: touch(10, -10, 1) }], // a hand on the arm
  [900, {}],
  [SIT_AT, { face: "down", lean: 0, tilt: 0 }],
  [1450, { legs: "sit", by: 3 }],
  [1600, { by: 4 }],
  [SETTLED, { by: 3 }],
  [2450, { gaze: 1, lean: 1, a2: touch(16, -9, -2, -1, true) }], // an arm around the shoulders
  [3150, { eyes: "soft", mouth: "smile", gaze: 0, tilt: 1, hx: 0.6, a1: touch(5.6, -5, 1.5) }],
  [6900, {}],
  [7350, { eyes: "happy", tilt: 0, hx: 0, gaze: 1 }],
  [7800, {}],
  [8300, { lean: 0, a1: hang(), a2: hang(), gaze: 0, eyes: "open", mouth: "rest" }],
]);
const COMFORT_Q = track("right", [
  [0, { eyes: "sad", mouth: "sad" }],
  [420, { hy: 1 }],
  [900, {}],
  [SIT_AT, { face: "down" }],
  [1500, { legs: "sit", by: 3 }],
  [1630, { by: 4 }],
  [SETTLED, { by: 3 }],
  [2400, { hy: 2 }],
  [3200, { lean: 2, hx: 2.6, tilt: 1.4, hy: 2, eyes: "soft", mouth: "rest", a2: touch(7.6, -5, -1.5) }], // head on the shoulder
  [5500, {}],
  [5800, { mouth: "smile", blush: 1 }],
  [6900, {}],
  [7400, { lean: 0, hx: 0, tilt: 0, hy: 0, eyes: "happy", mouth: "grin", gaze: 1 }],
  [7850, {}],
  [8300, { a2: hang(), gaze: 0, eyes: "open", mouth: "rest", blush: 0 }],
]);
/** Somebody who was sitting there first stays seated and only turns their eyes. */
const waiting = (r: Rig): Rig => ({ ...stand("down"), legs: "sit", by: 3, eyes: r.eyes, mouth: r.mouth, hy: r.hy, gaze: r.eyes === "sad" ? 0 : 1 });
/** From behind — on the pier, in the cinema — only the arm and the two heads tell the story. */
const fromBehind = (r: Rig, holds: boolean): Rig => (r.face !== "down" ? r : { ...r, face: "up", a2: holds && r.a2.pin > 0 ? { ...r.a2, z: 1, grip: false, bend: 1 } : r.a2 });

/* --------------------------------------------------------------- high five */

const FIVE = track("right", [
  [0, { mouth: "smile" }],
  [300, { by: 1, lean: -1.4, mouth: "grin", a2: reach(-5, -5, -1, -1) }],
  [470, { by: 0, lift: 2, lean: 1.4, eyes: "happy", mouth: "open", a2: touch(7, -23, 0, -1) }, "in"], // the far hand, so both faces show
  [660, {}],
  [840, { lift: 0, by: 1, lean: 0, a2: reach(5, -5, 0, -1) }, "out"],
  [1000, { by: 0, a2: hang(-1), a1: reach(6, -1, 2.5) }],
  [1130, { a1: reach(7, -5, 2.5) }], // yes!
  [1250, { a1: reach(6, -1, 2.5) }],
  [1370, { a1: reach(7, -5, 2.5) }],
  [1900, { eyes: "open", mouth: "smile", a1: hang() }],
]);

/* ------------------------------------------------------------- slow dance */

export const BEAT_MS = 800, BEATS = 24;
/** How dancers hold each other when their partner stands at (dx, dy). In screen space. */
function hold(dx: number, dy: number, leads: boolean, close: number): Rig {
  const s = dx < 0 ? -1 : 1, side = Math.abs(dx) > 4.4;
  const r = stand(side ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  r.eyes = close > 0.5 ? "soft" : "happy"; r.mouth = "smile"; r.blush = leads ? 0 : 1;
  if (side) {
    r.lean = s * lerp(0.6, 1.8, close);
    r.tilt = s * close;
    r.a1 = leads ? touch(dx + s, dy - 8, s * 1.5) : touch(dx - s, dy - 13, s);
    r.a2 = touch(dx / 2, dy / 2 - 13, 0, -1);
  } else if (dy > 0) {
    // Facing the viewer, partly hidden: only the hands show, on the partner's back.
    r.a1 = touch(dx - 3, dy + (leads ? -9 : -13), 1, -1, true); r.a2 = touch(dx + 3, dy + (leads ? -9 : -13), -1, -1, true);
  } else {
    r.a1 = leads ? reach(1, 2, 2, 0) : touch(dx - 5, dy - 12, 1, 0); r.a2 = leads ? reach(-1, 2, -2, 0) : touch(dx + 5, dy - 12, -1, 0);
  }
  return r;
}
const SPIN: Dir[] = ["left", "up", "right", "down"];

function dance(t: number, roam: boolean): Moment {
  const b = t / BEAT_MS;
  const angle = roam ? smooth((b - 7) / 6) * Math.PI * 2 : 0;
  const apart = lane(b, [[0, 7], [1, 6.5], [13, 6.5], [13.6, 8], [16.4, 8], [17.2, 5.5], [20, 5.5], [20.8, 4], [22.2, 4], [23, 6], [24, 7]]);
  const p = { x: -Math.cos(angle) * apart, y: -Math.sin(angle) * 4 }, q = { x: -p.x, y: -p.y };
  const travel = roam ? lane(b, [[1, 0], [2.6, 3], [5.4, -3], [7, 0]]) : 0; // a few steps to one side and back
  const close = lane(b, [[16.6, 0], [17.4, 1], [19.8, 1], [20.4, 0]]);
  const on = lane(b, [[0, 0], [0.9, 1], [23.1, 1], [24, 0]]);
  // Weight goes from one foot to the other; the slow part breathes slower.
  const slow = b > 16.5, beat = slow ? (b - 17) / 1.5 : b - 1;
  const swayed = Math.sin(beat * Math.PI) * lane(b, [[0.6, 0], [1.4, 1.5], [12.6, 1.5], [13.2, 0], [16.8, 0], [17.4, 1.2], [19.6, 1.2], [20.2, 0]]);
  const step = Math.sin((slow ? beat : b * (b > 7 && b < 13 && roam ? 2 : 1)) * Math.PI) * lane(b, [[0.8, 0], [1.2, 1.6], [13, 1.6], [13.4, 0], [17, 0], [17.4, 1], [19.6, 1], [20, 0]]);

  let rp = hold(q.x - p.x, q.y - p.y, true, close), rq = hold(p.x - q.x, p.y - q.y, false, close);
  rp = drift({ ...rp, tilt: rp.tilt + swayed * 0.4, f1y: Math.max(0, step), f2y: Math.max(0, -step) }, swayed);
  rq = drift({ ...rq, tilt: rq.tilt + swayed * 0.4, f1y: Math.max(0, -step), f2y: Math.max(0, step), swing: -swayed * 0.8 }, swayed);

  const twirl = lane(b, [[13, 0], [13.6, 1], [16.4, 1], [17, 0]]);
  if (twirl > 0) {
    const u = smooth((b - 13.7) / 2.5), face = SPIN[Math.floor(u * 8 + 0.5) % 4], spinning = u > 0.04 && u < 0.96;
    const joint = { x: 0, y: -25 }, away = viewOf(face) === "side";
    // Their joined hands meet between the heads; the arms come up from behind.
    rp = mixRig(rp, { ...stand("right"), eyes: "happy", mouth: "grin", tilt: -1, lean: 0.6, a1: reach(3, 3, 1), a2: touch(joint.x - p.x - 0.5, joint.y, 0, -1) }, twirl);
    const up = touch(joint.x - q.x + 0.5, joint.y, 0, -1), out = reach(4, 0, -1, 0);
    const spin: Rig = { ...stand(face), eyes: "happy", mouth: "grin", blush: 1, by: spinning ? -1 : 0, swing: spinning ? 2 : 0, a1: away ? reach(face === "left" ? 3 : -3, 3, 1) : up, a2: away ? up : out };
    rq = spinning || twirl >= 1 ? spin : mixRig(rq, spin, twirl);
  }
  const dip = lane(b, [[20, 0], [20.8, 1], [22.2, 1], [23, 0]]);
  if (dip > 0) {
    rp = mixRig(rp, { ...stand("right"), eyes: "soft", mouth: "smile", lean: 3, by: 1, hx: 1, hy: 1, a1: touch(q.x - p.x + 3, -8, 2), a2: touch(q.x - p.x + 4, -11, 0, -1) }, dip);
    rq = mixRig(rq, { ...stand("left"), eyes: "soft", mouth: "smile", blush: 2, lean: 4, by: 1, hx: 2, hy: 3, tilt: 2, swing: 2, a1: touch(p.x - q.x + 3, -13, -1), a2: reach(3, 5, 0, -1), f1x: -3, f1y: 2 }, dip);
  }
  const front = q.y > p.y + 0.5 ? "q" : p.y > q.y + 0.5 ? "p" : dip > 0.3 ? "p" : "q";
  return {
    p: { x: p.x + travel, y: p.y, sat: 0, rig: on < 1 ? mixRig({ ...stand("right"), mouth: "smile" }, rp, on) : rp },
    q: { x: q.x + travel, y: q.y, sat: 0, rig: on < 1 ? mixRig({ ...stand("left"), mouth: "smile" }, rq, on) : rq },
    front,
  };
}

/* ------------------------------------------------------------ performances */

const PAIR = {
  hug: [HUG_P, HUG_Q], kiss: [KISS_P, KISS_Q], hands: [HANDS_P, HANDS_Q], flower: [FLOWER_P, FLOWER_Q],
  comfort: [COMFORT_P, COMFORT_Q], laugh: [LAUGH_P, LAUGH_Q], five: [FIVE, FIVE],
} as const;

const together = (seat?: Seating) => !!seat?.p && !!seat.q;
/** Already sitting side by side: they skip sitting down. */
export const lengthOf = (kind: Kind, set: Pick<Setting, "seat">) => MOVES[kind].length - (kind === "comfort" && together(set.seat) ? SETTLED : 0);
/** Time inside the full choreography. */
export const innerTime = (kind: Kind, t: number, set: Pick<Setting, "seat">) => (kind === "comfort" && together(set.seat) ? t + SETTLED : t);

/** The laughing fit: shoulders and heads shake against each other. */
function shaken(r: Rig, t: number, late: number): Rig {
  if (r.eyes !== "laugh") return r;
  const n = Math.floor((t + late) / 85);
  return { ...r, by: r.by + (n % 2), hy: r.hy - ((n + 1) % 2), hx: r.hx + [0, 0.6, 0, -0.6][n % 4] };
}

export function perform(kind: Kind, time: number, set: Setting): Moment {
  const t = clamp(innerTime(kind, time, set), 0, MOVES[kind].length), g = MOVES[kind].gap;
  let m: Moment;
  if (kind === "dance") m = dance(t, set.roam);
  else {
    let p = sample(PAIR[kind][0], t), q = sample(PAIR[kind][1], t);
    const breath = wave(t, 2600) * 0.5 + 0.5;
    let front: "p" | "q" = "q", sway = 0;
    if (kind === "hug") {
      sway = wave(t - 1000, 2400) * 1.1 * during(t, 1000, 4300, 500);
      // two soft pats on the back
      const pat = during(t, 1900, 2900, 120) * Math.abs(wave(t, 900)) * 2;
      p = { ...p, a1: { ...p.a1, ay: p.a1.ay - pat } };
    } else if (kind === "kiss") {
      sway = wave(t - 1550, 2800) * 0.8 * during(t, 1700, 2900, 300) + wave(t, 1700) * 0.7 * during(t, 3850, 4650, 250);
    } else if (kind === "flower") {
      if (t > 3400 && t < 4300) q = { ...q, hy: q.hy + Math.round(wave(t - 3400, 900) * 0.6) };
      if (t > 4050 && t < 5300) p = { ...p, a1: { ...p.a1, rx: p.a1.rx + wave(t, 380) * 1.1 } };
      if (t > 5500 && t < 6300) q = { ...q, bx: q.bx + wave(t - 5500, 800) };
    } else if (kind === "laugh") {
      if (t > 320 && t < 1050) p = { ...p, mouth: Math.floor(t / 130) % 2 ? "open" : "smile" };
      p = shaken(p, t, 0); q = shaken(q, t, 40);
    } else if (kind === "comfort") {
      if (set.seat?.p && t < SETTLED) p = waiting(p);
      if (set.seat?.q && t < SETTLED) q = waiting(q);
      const calm = during(t, 3150, 6900, 500);
      if (calm > 0) {
        p = { ...p, by: p.by + breath * calm * 0.9, a2: { ...p.a2, ay: p.a2.ay - during(t, 3800, 6600, 200) * Math.max(0, wave(t, 1100)) * 1.6 } };
        q = { ...q, by: q.by + breath * calm * 0.9 };
      }
    }
    if (kind === "laugh" && t > 3000 && t < 4400) front = "p";
    if (sway) { p = drift(p, sway); q = drift(q, -sway); } // -: q is written mirrored
    const seat = kind === "comfort" ? set.seat : undefined;
    if (seat?.dir === "up") { p = fromBehind(p, true); q = fromBehind(q, false); }
    // Onto the seat, close together, and back to their own places at the end.
    const sat = (first: boolean) => (!seat ? 0 : first ? 1 : smooth((t - SIT_AT) / 420));
    const at = (first: boolean) => (seat ? lerp(seat.half, g, (first ? smooth((t - SETTLED) / 600) : 1) * (1 - smooth((t - 7850) / 450))) : g);
    const ps = sat(!!seat?.p), qs = sat(!!seat?.q), dy = seat?.dy ?? 0;
    m = { p: { x: -at(!!seat?.p), y: dy * (1 - ps), sat: ps, rig: p }, q: { x: at(!!seat?.q), y: dy * (1 - qs), sat: qs, rig: mirrorRig(q) }, front };
  }
  if (!set.flip) return m;
  return { p: { ...m.p, x: -m.p.x, rig: mirrorRig(m.p.rig) }, q: { ...m.q, x: -m.q.x, rig: mirrorRig(m.q.rig) }, front: m.front };
}

/* ------------------------------------------------------- sounds and sparks */

export type Fx = "hearts" | "kiss" | "spark" | "petals" | "tear" | "ha" | "note" | "clap" | "glow" | "zz" | "sigh" | "fly";
/** Positions are relative to the anchor, with `p` on the left. */
export type Cue = { at: number; fx?: Fx; sfx?: Sfx; x?: number; y?: number; n?: number };

const every = (from: number, to: number, gap: number, make: (i: number) => Omit<Cue, "at">): Cue[] =>
  Array.from({ length: Math.floor((to - from) / gap) + 1 }, (_, i) => ({ at: from + i * gap, ...make(i) }));

export const CUES: Record<Kind, readonly Cue[]> = {
  hug: [{ at: 600, sfx: "hug" }, { at: 1000, fx: "hearts", y: -28, n: 3 }, { at: 2100, sfx: "pat" }, { at: 2550, sfx: "pat" }, { at: 2600, fx: "hearts", y: -28, n: 2 }, { at: 3700, fx: "hearts", y: -28, n: 2, sfx: "heart" }],
  kiss: [{ at: 420, sfx: "pop" }, { at: 1620, fx: "kiss", y: -27, sfx: "kiss" }, { at: 3950, fx: "glow", y: -22, n: 4, sfx: "heart" }],
  hands: [{ at: 640, fx: "hearts", y: -28, n: 2, sfx: "heart" }],
  dance: [
    ...every(BEAT_MS * 1.5, BEAT_MS * 12.5, BEAT_MS * 2, (i) => ({ fx: "note", x: i % 2 ? 13 : -13, y: -26 })),
    { at: BEAT_MS * 13.7, sfx: "whoosh" }, { at: BEAT_MS * 14, fx: "spark", x: 5, y: -16, n: 5 }, { at: BEAT_MS * 15.2, fx: "spark", x: 5, y: -12, n: 5 },
    { at: BEAT_MS * 17.6, fx: "hearts", y: -28, n: 2 }, { at: BEAT_MS * 21, fx: "hearts", x: 3, y: -26, n: 5 }, { at: BEAT_MS * 21.2, fx: "petals", x: 3, y: -34, n: 7 },
  ],
  flower: [{ at: 1300, sfx: "flower", fx: "spark", x: -2, y: -20, n: 6 }, { at: 1560, sfx: "pop" }, { at: 2750, sfx: "tap" }, { at: 3500, sfx: "sniff", fx: "petals", x: 3, y: -20, n: 4 }, { at: 4300, fx: "hearts", x: 9, y: -28, n: 3, sfx: "heart" }, { at: 5100, fx: "spark", x: 10, y: -24, n: 5, sfx: "star" }],
  comfort: [{ at: 1500, sfx: "sit" }, { at: 1800, sfx: "calm" }, { at: 2050, fx: "tear", x: 4, y: -14 }, { at: 2700, fx: "tear", x: 7, y: -13 }, { at: 4150, sfx: "pat" }, { at: 5250, sfx: "pat" }, { at: 5500, fx: "glow", y: -22, n: 5 }, { at: 6200, fx: "hearts", y: -25, n: 2, sfx: "heart" }],
  laugh: [
    { at: 330, sfx: "whisper" }, { at: 1600, sfx: "giggle" }, { at: 1750, sfx: "laugh" }, { at: 2900, sfx: "giggle" }, { at: 3050, sfx: "laugh" },
    ...every(1700, 3800, 420, (i) => ({ fx: "ha", x: i % 2 ? -12 : 12, y: -27 })), { at: 3400, fx: "tear", x: -4, y: -18 }, { at: 4300, sfx: "sigh" },
  ],
  five: [{ at: 280, sfx: "whoosh" }, { at: 470, fx: "clap", y: -23, sfx: "clap" }, { at: 1150, fx: "spark", y: -30, n: 5, sfx: "done" }],
};

/* ---------------------------------------------------------- walking linked */

/** One of two people hand in hand. `mate`: where the other one stands, relative to me. */
export function linkRig(dir: Dir, moving: boolean, t: number, mate: { x: number; y: number }): Rig {
  const r = stand(dir), step = Math.floor(t / 125) % 4, pass = moving && step % 2 === 1, side = viewOf(dir) === "side";
  r.mouth = "smile";
  r.by = moving ? (pass ? -1 : 0) : Math.floor(t / 640) % 2;
  if (moving) r.legs = `walk${step}` as Rig["legs"];
  // The joined hands swing with the steps. Each hand stops one pixel short, so both show.
  const len = Math.hypot(mate.x, mate.y) || 1, swing = moving ? (step === 0 ? -1 : step === 2 ? 1 : 0) : 0;
  const joint = { x: mate.x / 2 - (mate.x / len), y: mate.y / 2 - 8 + (moving ? -Math.abs(swing) * 0.6 : 0) + (r.by > 0 ? 1 : 0) };
  if (side) { r.a1 = touch(joint.x, joint.y, 0); if (moving) r.a2 = hang(-1); }
  else {
    const inner = touch(joint.x, joint.y, mate.x > 0 ? -1 : 1), outer = moving ? { ...hang(), ry: 4 - Math.max(0, mate.x > 0 ? -swing : swing) } : hang();
    r.a1 = mate.x > 0 ? outer : inner; r.a2 = mate.x > 0 ? inner : outer;
  }
  // Every few seconds they look at each other.
  const glance = t % 5200;
  if (glance < 1300) { r.eyes = "happy"; r.gaze = side ? 0 : Math.sign(mate.x); r.blush = 1; r.tilt = side ? 0 : Math.sign(mate.x) * 0.8; }
  else if (glance > 3000 && glance < 3130) r.eyes = "blink";
  return r;
}

/* ------------------------------------------------------------- on my own */

export const SOLOS = ["wave", "heart", "laugh", "sparkle", "flower", "shy", "sad", "sleepy"] as const;
export type Solo = (typeof SOLOS)[number];

/** Written facing the viewer; `heart` also has a profile version, blown towards somebody. */
const SOLO: Record<Solo, ReturnType<typeof track>> = {
  wave: track("down", [
    [0, {}], [120, { by: 1 }], [280, { by: 0, lift: 1, eyes: "happy", mouth: "grin", a2: reach(5, -8, 1) }], [400, { lift: 0 }], [1650, {}], [1950, { eyes: "open", mouth: "smile", a2: hang() }],
  ]),
  heart: track("down", [
    [0, {}], [320, { eyes: "soft", mouth: "kiss", blush: 1, a2: reach(-4, -3, -2) }], [820, {}], [1050, { eyes: "happy", mouth: "smile", a2: reach(5, -4, 1) }, "out"], [1800, {}], [2200, { eyes: "open", blush: 0, a2: hang() }],
  ]),
  laugh: track("down", [
    [0, {}], [200, { eyes: "laugh", mouth: "open", hy: -1, ...BELLY }], [1300, { hy: 1, by: 1 }], [2000, { hy: 0, by: 0 }], [2250, { eyes: "happy", mouth: "grin", a1: hang(), a2: reach(-1, -6, -2.5) }], [2700, {}], [3000, { eyes: "open", mouth: "smile", a2: hang() }],
  ]),
  sparkle: track("down", [
    [0, {}], [200, { by: 2, eyes: "happy", mouth: "smile" }], [430, { by: -1, lift: 7, mouth: "open", a1: reach(-3, -8), a2: reach(3, -8) }, "out"], [660, { by: 0, lift: 0 }, "in"], [740, { by: 2 }], [900, { by: 0 }],
    [1060, { lift: 4 }, "out"], [1230, { lift: 0 }, "in"], [1310, { by: 1 }], [1420, { by: 0, mouth: "grin" }], [1900, { eyes: "open", mouth: "smile", a1: hang(), a2: hang() }],
  ]),
  flower: track("down", [
    [0, {}], [400, { eyes: "soft", mouth: "smile", hy: 1, a1: reach(4, 0, 2), a2: reach(-4, 0, -2) }], [780, {}], [960, { eyes: "happy", mouth: "grin", hy: -1, lift: 1, a1: reach(-4, -7), a2: reach(4, -7) }, "out"], [1080, { lift: 0 }], [1800, {}], [2300, { eyes: "open", mouth: "smile", hy: 0, a1: hang(), a2: hang() }],
  ]),
  shy: track("down", [
    [0, {}], [350, { eyes: "soft", mouth: "smile", blush: 2, hy: 1, a1: reach(0.6, -4, -1), a2: reach(-0.6, -4, 1) }], [2200, {}], [2700, { eyes: "open", blush: 1, hy: 0, a1: hang(), a2: hang() }],
  ]),
  sad: track("down", [
    [0, {}], [600, { eyes: "sad", mouth: "sad", hy: 1, by: 1 }], [1500, { hy: 0, by: 0 }], [2300, { hy: 2, by: 1 }], [3900, {}], [4400, { eyes: "open", mouth: "rest", hy: 0, by: 0 }],
  ]),
  sleepy: track("down", [
    [0, {}], [420, { eyes: "soft", mouth: "oh", hy: -1, a2: reach(-3.5, -3, -2) }], [1300, {}], [1650, { mouth: "rest", hy: 1, a2: hang() }], [2500, { hy: 3, by: 1 }, "in"], [2620, { hy: 0, by: 0, eyes: "wide" }, "out"], [3200, { eyes: "open" }],
  ]),
};
const BLOW = track("right", [
  [0, {}], [320, { eyes: "soft", mouth: "kiss", blush: 1, a1: reach(5, -3, 2) }], [820, {}], [1050, { eyes: "happy", mouth: "smile", lean: 1, a1: reach(9, -4, 0) }, "out"], [1800, {}], [2200, { eyes: "open", blush: 0, lean: 0, a1: hang() }],
]);
export const soloLength = (k: Solo) => SOLO[k][SOLO[k].length - 1].at;

/** `toward`: -1 or 1 when somebody is standing on that side. Null once it is over. */
export function solo(kind: Solo, t: number, o: { up: boolean; sit: boolean; toward: -1 | 0 | 1 }): Rig | null {
  if (t < 0 || t >= soloLength(kind)) return null;
  let r: Rig;
  if (kind === "heart" && o.toward && !o.up && !o.sit) { r = sample(BLOW, t); if (o.toward < 0) r = mirrorRig(r); }
  else {
    r = sample(SOLO[kind], t);
    if (kind === "wave" && t > 280 && t < 1650) r = { ...r, a2: { ...r.a2, rx: r.a2.rx + wave(t - 280, 340) * 2 } };
    if (kind === "laugh") r = shaken(r, t, 0);
    if (kind === "shy") r = { ...r, bx: r.bx + wave(t, 700) * during(t, 350, 2200, 200) };
    if (o.up) r = { ...r, face: "up" };
  }
  return o.sit ? { ...r, legs: "sit", by: 3 + clamp(Math.round(r.by), 0, 1), lift: 0 } : r;
}
/** Relative to the feet. `fly` crosses to whoever stands nearby. */
export const SOLO_CUES: Record<Solo, readonly Cue[]> = {
  wave: [{ at: 280, sfx: "pop" }],
  heart: [{ at: 1050, fx: "fly", y: -17, sfx: "kiss" }],
  laugh: [{ at: 220, sfx: "laugh" }, { at: 300, fx: "ha", x: 9, y: -27 }, { at: 800, fx: "ha", x: -9, y: -27 }, { at: 1300, fx: "ha", x: 8, y: -27, sfx: "giggle" }, { at: 1750, fx: "tear", x: 5, y: -18 }],
  sparkle: [{ at: 210, sfx: "whoosh" }, { at: 430, fx: "spark", y: -32, n: 7, sfx: "done" }, { at: 1060, fx: "spark", y: -30, n: 4 }],
  flower: [{ at: 960, fx: "petals", y: -32, n: 10, sfx: "flower" }],
  shy: [{ at: 360, sfx: "pop" }, { at: 700, fx: "hearts", x: 6, y: -27, n: 1 }, { at: 1500, fx: "hearts", x: -6, y: -27, n: 1 }],
  sad: [{ at: 900, fx: "tear", x: -3, y: -17 }, { at: 1500, sfx: "sigh", fx: "sigh", x: 8, y: -17 }, { at: 2500, fx: "tear", x: 3, y: -16 }, { at: 3200, fx: "tear", x: -3, y: -16 }],
  sleepy: [{ at: 420, sfx: "sigh" }, { at: 1500, fx: "zz", x: 7, y: -25 }, { at: 2100, fx: "zz", x: 9, y: -27 }],
};
