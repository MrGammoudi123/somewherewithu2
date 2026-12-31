/**
 * Where each body is at this instant, in room-local pixels. Pure: both screens derive the same pose
 * from the same state and the same server clock.
 *
 * `x` is the middle of the body, `top` the top of the game's 28 px character cell, `edge` the top
 * row of the blanket over that side of the bed.
 */
import type { Eyes, Mouth, View } from "@/game/character";
import type { ActKind, BedroomState, Role } from "../bedroom/state";
import { HOME, PILLOW_X, STAND } from "./geometry";

export type Pt = [number, number];
export type Pose = {
  role: Role;
  x: number;
  top: number;
  view: View;
  flip: boolean;
  eyes: Eyes;
  mouth: Mouth;
  blush: number;
  /** Pixels the crown leans sideways (whole rows, so it stays crisp). */
  tilt: number;
  /** Walking step while climbing in, -1 otherwise. */
  step: number;
  /** Hands [screen left, screen right]; null hides that arm. */
  hands: [Pt | null, Pt | null];
  edge: number;
  asleep: boolean;
  /** Sitting up against the headboard. */
  sitting: boolean;
  /** Not yet under the blanket: drawn over it. */
  climbing: boolean;
  /** Holding a pillow at this spot. */
  pillow: Pt | null;
};

export const LIE_TOP = 62, SIT_TOP = 55, LIE_EDGE = 78, SIT_EDGE = 77, OPEN_EDGE = 105, HIDE_EDGE = 60;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const other = (r: Role): Role => (r === "host" ? "guest" : "host");
/** +1 towards the other one. */
const toward = (r: Role) => (r === "host" ? 1 : -1);

export type Shared = { kind: ActKind; at: number; by: Role } | null;
/** The shared action, only while both are really in bed. */
export function running(state: BedroomState | Omit<BedroomState, "ops">, p: Record<Role, number>, now: number): Shared {
  const a = state.act;
  return a && now >= a.at && now < a.until && p.host > 0.9 && p.guest > 0.9 ? { kind: a.kind, at: now - a.at, by: a.by } : null;
}

/**
 * `p` is how far into bed this person is (0…1): up to 0.35 they climb on, to 0.6 they settle,
 * and from there the blanket is pulled up. The same numbers in reverse get them out.
 */
export function pose(role: Role, state: Omit<BedroomState, "ops">, p: number, act: Shared, t: number): Pose {
  const person = state.p[role], sitting = person.place === "sit";
  const side = toward(role), phase = role === "host" ? 0 : 1700;
  const blink = (t + phase) % 3900 < 130;
  const breath = Math.sin(t / (person.asleep ? 1150 : 760) + (role === "host" ? 0 : 2.1)) > 0.35 ? 1 : 0;
  const q: Pose = {
    role, x: PILLOW_X[role], top: sitting ? SIT_TOP : LIE_TOP + breath, view: "down", flip: false,
    eyes: person.asleep || blink ? "blink" : "open", mouth: "rest", blush: 0, tilt: 0, step: -1,
    hands: [null, null], edge: sitting ? SIT_EDGE : LIE_EDGE, asleep: person.asleep, sitting, climbing: false, pillow: null,
  };
  const hand = (dx: number, dy: number): Pt => [q.x + dx, q.top + dy];
  q.hands = sitting ? [hand(-6, 22), hand(6, 22)] : [hand(-6, 21), hand(6, 21)];
  if (person.asleep) q.tilt = -side;

  if (p < 1) {
    const stand = { x: STAND[role].x - HOME.x, top: STAND[role].y - 28 };
    q.hands = [null, null];
    q.asleep = false;
    q.tilt = 0;
    if (p < 0.35) {
      const k = ease(p / 0.35);
      q.x = lerp(stand.x, PILLOW_X[role], k);
      q.top = lerp(stand.top, SIT_TOP + 9, k) - Math.sin(k * Math.PI) * 7;
      q.step = Math.floor(p * 24) % 4;
      q.edge = OPEN_EDGE;
      q.climbing = true;
    } else if (p < 0.6) {
      const k = ease((p - 0.35) / 0.25);
      q.top = lerp(SIT_TOP + 9, sitting ? SIT_TOP : LIE_TOP, k);
      q.edge = OPEN_EDGE;
      q.eyes = "open";
    } else {
      q.edge = lerp(OPEN_EDGE, sitting ? SIT_EDGE : LIE_EDGE, ease((p - 0.6) / 0.4));
      q.eyes = "happy";
      const grip = Math.min(q.edge + 1, q.top + 23);
      q.hands = [[q.x - 6, grip], [q.x + 6, grip]];
    }
    return q;
  }
  if (!act) return q;

  const at = act.at, k = ease(at / 1100), mine = act.by === role;
  const lean = (dx: number) => { q.x += side * dx * k; q.hands = q.hands.map((h) => h && [h[0] + side * dx * k, h[1]]) as Pose["hands"]; };
  /** The arm nearest the other one. */
  const reach = (to: Pt) => { q.hands[side > 0 ? 1 : 0] = to; };
  const profile = () => { q.view = "side"; q.flip = side > 0; };
  const kiss = (from: number, to: number) => {
    if (at > from && at < to) { lean(4); profile(); q.mouth = "kiss"; q.eyes = "soft"; q.blush = 2; q.tilt = side * 2; }
    else if (at >= to) { q.eyes = "happy"; q.mouth = "smile"; q.blush = 1; lean(1); }
  };
  switch (act.kind) {
    case "cuddle":
      lean(5); q.tilt = side * 3; q.eyes = at % 9000 < 6500 ? "soft" : "open"; q.mouth = "smile"; q.blush = 1;
      reach([q.x + side * (mine ? 14 : 11), q.top + (mine ? 19 : 23)]);
      break;
    case "hands":
      lean(1); reach([247 - side, 85]); q.eyes = blink ? "blink" : "open"; q.mouth = "smile"; q.tilt = side;
      break;
    case "hug":
      lean(6); q.tilt = side * 3; q.eyes = "happy"; q.mouth = "smile"; q.blush = 1;
      q.hands = side > 0 ? [hand(8, 23), hand(17, 17)] : [hand(-17, 17), hand(-8, 23)];
      break;
    case "kiss": kiss(900, 3800); break;
    case "forehead":
      if (mine) {
        if (at > 700 && at < 4200) { const d = ease((at - 700) / 800); q.x += side * 9 * d; q.top += 5 * d; profile(); q.mouth = "kiss"; q.eyes = "soft"; q.tilt = side * 2; q.hands = [null, null]; reach([q.x + side * 9, q.top + 24]); }
        else { q.mouth = "smile"; q.eyes = "soft"; }
      } else { q.eyes = at > 1200 ? "happy" : "open"; q.mouth = "smile"; q.blush = at > 1800 ? 1 : 0; }
      break;
    case "hair":
      if (mine) { lean(4); q.tilt = side * 2; q.eyes = "soft"; q.mouth = "smile"; reach([PILLOW_X[other(role)] - side * 4 + Math.round(Math.sin(at / 420) * 3), LIE_TOP + 4 + Math.round(Math.sin(at / 840))]); }
      else { q.eyes = "happy"; q.mouth = "smile"; q.blush = 1; q.tilt = -side; }
      break;
    case "pillowtalk": {
      profile(); lean(1);
      const talking = Math.floor(at / 4500) % 2 === (mine ? 0 : 1);
      q.mouth = talking && Math.floor(at / 190) % 2 ? "open" : "smile";
      q.eyes = blink ? "blink" : talking ? "open" : "soft";
      break;
    }
    case "pillowfight": {
      // One swings while the other one ducks.
      const beat = (at + (mine ? 0 : 650)) % 1300, swing = beat < 420 ? Math.sin((beat / 420) * Math.PI) : 0;
      q.x += side * Math.round(swing * 4); q.tilt = side * Math.round(swing * 3) - (beat > 650 && beat < 1070 ? side * 2 : 0);
      q.eyes = "laugh"; q.mouth = beat < 650 ? "open" : "grin"; q.blush = 1;
      q.pillow = [q.x + side * Math.round(3 + swing * 8), q.top + Math.round(19 - swing * 16)];
      q.hands = [[q.pillow[0] - 4, q.pillow[1] + 2], [q.pillow[0] + 4, q.pillow[1] + 2]];
      break;
    }
    case "breakfast": {
      const sip = (at + (mine ? 0 : 1600)) % 3400 < 900;
      reach([sip ? q.x + side : 247 - side * 5, sip ? q.top + 14 : 85]);
      q.eyes = sip ? "happy" : blink ? "blink" : "open"; q.mouth = sip ? "oh" : "smile";
      break;
    }
    case "goodnight":
      kiss(1500, 4200);
      if (at > 5000) { q.eyes = "blink"; q.mouth = "smile"; lean(2); q.tilt = side * 2; }
      break;
    case "morning":
      if (at < 2200) { q.eyes = "blink"; q.mouth = at > 1200 ? "oh" : "rest"; }
      else kiss(2600, 5200);
      break;
    case "wake":
      if (mine) { q.x += side * 7 * k; q.tilt = side * 2; q.mouth = "smile"; q.eyes = "soft"; reach([PILLOW_X[other(role)] - side * 3, LIE_TOP + 17 + (at < 2600 && Math.floor(at / 260) % 2 ? 1 : 0)]); }
      else { q.eyes = at < 2400 ? "blink" : at < 3400 ? "soft" : "happy"; q.mouth = at > 2000 && at < 3000 ? "oh" : "rest"; q.asleep = at < 2400; }
      break;
    case "private": {
      // The blanket goes over both heads; nothing else is shown.
      const up = Math.min(ease(at / 1600), ease((13_500 - at) / 1600));
      lean(4); q.eyes = "happy"; q.mouth = "smile"; q.blush = 2; q.hands = [null, null];
      q.edge = lerp(q.edge, HIDE_EDGE, up);
      break;
    }
  }
  return q;
}
