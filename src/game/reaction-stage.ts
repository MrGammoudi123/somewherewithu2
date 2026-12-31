/**
 * Plays the running reaction on this screen.
 *
 * It keeps no timers of its own: every frame asks "what time is it on the server?" and shows that
 * moment. Refreshing, reconnecting or waking a sleeping tab therefore always lands in the right
 * place, and when the time is over there is nothing left that could get stuck.
 */
import { duetTime, firstPart, isLive, partOf, type Duet } from "@/lib/reactions";
import type { Sfx } from "./audio";
import type { Dir, GameBridge } from "./bridge";
import { CUES, innerTime, lengthOf, linkRig, perform, type Fx, type Moment } from "./choreography";
import type { Layers } from "./puppet";
import { alongRoute, routeLength } from "./reaction-plan";
import type { Point } from "./rooms";
import { clamp, lerp, smooth, type Rig } from "./rig";

/** Poses change on this beat: hand-drawn animation, not sliding. */
const FRAME_MS = 50;

/** A painted pose. `ground`: standing or sitting on the floor, so it casts a shadow. */
export type Act = { rig: Rig; at: Layers; ground: boolean };
export type Placed = Point & { dir: Dir; moving: boolean; act: Act | null };
export type Shot = {
  duet: Duet;
  side: "a" | "b"; // a: this player asked
  phase: "walk" | "act" | "link";
  leads: boolean;
  /** Milliseconds into the choreography; negative while walking up to each other. */
  t: number;
  me: Placed;
  mate: Placed;
};
export type CueFn = (c: { fx?: Fx; sfx?: Sfx; x: number; y: number; n: number; seed: number }) => void;

const heading = (dx: number, dy: number): Dir => (Math.abs(dx) >= Math.abs(dy) * 0.9 ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down");

export class ReactionStage {
  private id = 0;
  private joined = 0;
  private heard = 0; // cues up to here have been played, or belong to a time before we arrived
  private off: Record<"p" | "q", Point> = { p: { x: 0, y: 0 }, q: { x: 0, y: 0 } };
  private cache: { key: string; m: Moment } | null = null;
  private links = new Map<string, { key: string; rig: Rig }>();

  constructor(private b: GameBridge, private cue: CueFn) {}

  /** What both of them should be doing right now, or null when they are free. */
  frame(now: number, me: Point, mate: Point | null): Shot | null {
    const duet = this.b.reaction.duet, role = this.b.me.role;
    if (!isLive(duet, now)) { this.id = 0; return null; }
    const s = duet.stage, t = duetTime(duet, now), mine = partOf(duet, role), theirs = mine === "p" ? "q" : "p";
    if (this.id !== duet.id) {
      this.id = duet.id; this.joined = now; this.heard = t; this.cache = null; this.links.clear();
      // The plan starts where the server last saw them. Whatever is missing is made up on the way.
      const gap = (from: Point | null, part: "p" | "q") => {
        const plan = this.at(duet, part, t);
        const dx = from ? from.x - plan.x : 0, dy = from ? from.y - plan.y : 0;
        return Math.hypot(dx, dy) > 40 ? { x: 0, y: 0 } : { x: dx, y: dy };
      };
      this.off = { [mine]: gap(me, mine), [theirs]: gap(mate, theirs) } as Record<"p" | "q", Point>;
    }
    const base = { duet, side: duet.by === role ? "a" as const : "b" as const, leads: this.b.reaction.leads(duet, role), t };
    const length = lengthOf(duet.kind, s);
    if (t >= 0) this.play(duet, t);
    if (duet.kind === "hands" && t >= length) return { ...base, phase: "link", me: this.at(duet, mine, length), mate: this.at(duet, theirs, length) };
    const rest = 1 - smooth((now - this.joined) / 420);
    const place = (part: "p" | "q"): Placed => { const a = this.at(duet, part, t), o = this.off[part]; return { ...a, x: a.x + o.x * rest, y: a.y + o.y * rest }; };
    return { ...base, phase: t < 0 ? "walk" : "act", me: place(mine), mate: place(theirs) };
  }

  /** Where one of the two is at a given time: on the way, or in the middle of it. */
  private at(duet: Duet, part: "p" | "q", t: number): Placed {
    const s = duet.stage, seated = !!s.seat?.[part];
    if (t < 0 && !seated) {
      const mine = part === "p" ? s.p : s.q, theirs = part === "p" ? s.q : s.p;
      const k = s.walk ? clamp((t + s.walk) / s.walk) : 1, go = lerp(k, smooth(k), 0.5), pos = alongRoute(mine, go);
      if (k > 0 && k < 1 && routeLength(mine) > 2) return { x: pos.x, y: pos.y, dir: heading(pos.dx, pos.dy), moving: true, act: null };
      // They notice each other first.
      return { x: pos.x, y: pos.y, dir: alongRoute(theirs, go).x < pos.x ? "left" : "right", moving: false, act: null };
    }
    const m = this.moment(duet, Math.max(0, t)), a = m[part], b = m[part === "p" ? "q" : "p"];
    const bias = a.sat > 0.5 ? (s.seat?.dir === "down" ? 9 : 2) : 0, y = s.y + a.y;
    // Far arms behind both, near arms in front of both.
    const at: Layers = { far: Math.min(y, s.y + b.y) + bias - 0.4, body: y + bias + (m.front === part ? 0.02 : 0), near: Math.max(y, s.y + b.y) + bias + 0.4 };
    return { x: s.x + a.x, y, dir: a.rig.face, moving: false, act: { rig: a.rig, at, ground: a.sat < 0.5 } };
  }
  private moment(duet: Duet, t: number): Moment {
    const step = Math.floor(t / FRAME_MS) * FRAME_MS, key = `${duet.id}:${step}`;
    if (this.cache?.key !== key) this.cache = { key, m: perform(duet.kind, step, duet.stage) };
    return this.cache.m;
  }

  /** Sounds and sparks, once each. Somebody who arrives late only gets what is still to come. */
  private play(duet: Duet, t: number) {
    const s = duet.stage, from = innerTime(duet.kind, this.heard, s), to = innerTime(duet.kind, t, s), side = s.flip ? -1 : 1;
    this.heard = t;
    CUES[duet.kind].forEach((c, i) => {
      if (c.at <= from || c.at > to || to - c.at > 700) return; // a tab that slept does not catch up
      if (c.fx === "tear" && s.seat?.dir === "up") return;
      // In "laugh together" the two voices belong to the people, not to the parts.
      const swap = duet.kind === "laugh" && firstPart(duet) === "guest";
      const sfx = swap && c.sfx === "laugh" ? "giggle" : swap && c.sfx === "giggle" ? "laugh" : c.sfx;
      this.cue({ fx: c.fx, sfx, x: s.x + side * (c.x ?? 0), y: s.y + (c.y ?? 0), n: c.n ?? 1, seed: duet.id * 17 + i });
    });
  }

  /** Hand in hand: `mate` is where the other one stands, relative to `who`. */
  linked(who: "me" | "mate", now: number, dir: Dir, moving: boolean, self: Point, mate: Point): Act {
    const beat = Math.floor(now / 62.5) * 62.5, dx = Math.round(mate.x), dy = Math.round(mate.y), key = `${dir}${moving}${beat}${dx},${dy}`;
    let l = this.links.get(who);
    if (l?.key !== key) { l = { key, rig: linkRig(dir, moving, beat, { x: dx, y: dy }) }; this.links.set(who, l); }
    const y = self.y, theirs = self.y + mate.y;
    return { rig: l.rig, at: { far: Math.min(y, theirs) - 0.4, body: y, near: Math.max(y, theirs) + 0.4 }, ground: true };
  }
}
