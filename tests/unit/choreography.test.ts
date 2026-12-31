import { describe, expect, it } from "vitest";
import { BEAT_MS, KINDS, lengthOf, linkRig, MOVES, perform, solo, soloLength, SOLOS, type Kind, type Setting } from "@/game/choreography";
import { alongRoute, planReaction, routeLength, walkPath, type Stage } from "@/game/reaction-plan";
import { atEase, handOf, mirrorRig, mixRig, stand, viewOf, type Rig } from "@/game/rig";
import { blocked, isSeat, nearestFree, roomAt, ROOM_IDS, ROOMS, islandSeats, type Point } from "@/game/rooms";

const SETTINGS: Setting[] = [false, true].flatMap((flip) => [{ flip, roam: true }, { flip, roam: false }]);
const SEATS: Setting[] = [false, true].flatMap((flip) => (["down", "up"] as const).flatMap((dir) => [[false, false], [true, false], [false, true], [true, true]].map(([p, q]) => ({ flip, roam: false, seat: { dir, p, q, dy: 14, half: 11 } }))));
const settings = (k: Kind) => (k === "comfort" ? [...SETTINGS, ...SEATS] : SETTINGS);
const hand = (m: { x: number; y: number; rig: Rig }, i: 1 | 2) => { const h = handOf(m.rig, i); return { x: m.x + h.x, y: m.y + h.y }; };
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** The closest their hands get, whichever arm is used. */
const joined = (k: Kind, t: number, set: Setting) => { const m = perform(k, t, set); return Math.min(...([1, 2] as const).flatMap((i) => ([1, 2] as const).map((j) => apart(hand(m.p, i), hand(m.q, j))))); };

describe("choreography", () => {
  it("starts and ends with both people at rest, so nothing pops when it is over", () => {
    for (const k of KINDS) for (const set of settings(k)) for (const t of [0, lengthOf(k, set)]) {
      const m = perform(k, t, set);
      for (const { rig: r } of [m.p, m.q]) {
        const name = `${k} at ${t}`;
        if (k !== "hands" || t === 0) { expect(atEase(r.a1), name).toBe(true); expect(atEase(r.a2), name).toBe(true); } // hands stay joined for the walk
        expect(Math.abs(r.lean) + Math.abs(r.tilt) + Math.abs(r.lift) + Math.abs(r.bx), name).toBeLessThan(0.05);
        expect(r.item, name).toBeNull();
      }
    }
  });
  it("never teleports, never jumps a limb, and never puts two bodies in one place", () => {
    for (const k of KINDS) for (const set of settings(k)) {
      const end = lengthOf(k, set);
      let old = perform(k, 0, set);
      for (let t = 50; t <= end; t += 50) {
        const m = perform(k, t, set), at = `${k} ${JSON.stringify(set)} at ${t}`;
        for (const part of ["p", "q"] as const) {
          const a = m[part], b = old[part];
          expect(apart(a, b), at).toBeLessThan(3.6); // feet: at most a quick step per drawing
          if (a.rig.face === b.rig.face) for (const i of [1, 2] as const) expect(apart(hand(a, i), hand(b, i)), `${at} hand ${i}`).toBeLessThan(9.5);
          expect(a.rig.lift, at).toBeGreaterThanOrEqual(0);
        }
        const dip = k === "dance" && t > BEAT_MS * 20 && t < BEAT_MS * 23.3; // she leans away from him there
        expect(Math.hypot(m.p.x - m.q.x, (m.p.y - m.q.y) * 1.6), at).toBeGreaterThan(dip ? 7.9 : 9.9);
        old = m;
      }
    }
  });
  it("turns them towards each other whenever they touch", () => {
    for (const k of ["hug", "kiss", "flower", "five"] as const) for (const set of SETTINGS) for (let t = 0; t <= MOVES[k].length; t += 100) {
      const m = perform(k, t, set);
      expect([m.p.rig.face, m.q.rig.face], `${k} at ${t}`).toEqual(set.flip ? ["left", "right"] : ["right", "left"]);
      expect(Math.sign(m.q.x - m.p.x)).toBe(set.flip ? -1 : 1);
    }
    for (const set of SETTINGS) for (let t = 0; t < MOVES.dance.length; t += 100) {
      const m = perform("dance", t, set), twirling = t > BEAT_MS * 13 && t < BEAT_MS * 17;
      const f = m.p.rig.face, dx = m.q.x - m.p.x, dy = m.q.y - m.p.y;
      expect(f, `dance at ${t}`).toBe(viewOf(f) === "side" ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
      if (!twirling) expect([f, m.q.rig.face].sort().join(), `dance at ${t}`).toMatch(/^(left,right|down,up)$/);
    }
  });
  it("brings the hands really together", () => {
    for (const set of SETTINGS) {
      for (const t of [700, 900, 1250]) expect(joined("hands", t, set), `hands ${t}`).toBeLessThan(2.6);
      expect(joined("five", 560, set)).toBeLessThan(2.6);
      expect(joined("flower", 2750, set)).toBeLessThan(1.6);
      for (const t of [800, 3500, 4200]) expect(joined("kiss", t, set), `kiss ${t}`).toBeLessThan(2.6);
      expect(joined("hug", 4900, set)).toBeLessThan(2.6);
      expect(joined("comfort", 4500, set)).toBeLessThan(3);
      for (let t = BEAT_MS * 13.7; t < BEAT_MS * 16.3; t += 100) expect(joined("dance", t, set), `twirl ${t}`).toBeLessThan(1.6);
    }
  });
  it("hands the rose over once, and leaves it in the right hair", () => {
    for (const set of SETTINGS) {
      let owner = "";
      const seen: string[] = [];
      for (let t = 0; t <= MOVES.flower.length; t += 25) {
        const m = perform("flower", t, set), has = (["p", "q"] as const).filter((k) => m[k].rig.item);
        expect(has.length, `at ${t}`).toBeLessThan(2);
        const now = has[0] ?? (m.q.rig.wear ? "worn" : "none");
        if (now !== owner) { seen.push(now); owner = now; }
      }
      expect(seen).toEqual(["none", "p", "q", "worn"]);
    }
  });
  it("is the same scene from either side", () => {
    for (const k of KINDS) for (let t = 0; t <= MOVES[k].length; t += 330) {
      const a = perform(k, t, { flip: false, roam: true }), b = perform(k, t, { flip: true, roam: true });
      for (const part of ["p", "q"] as const) { expect(b[part].x + a[part].x).toBeCloseTo(0); expect(b[part].y).toBe(a[part].y); expect(mirrorRig(b[part].rig)).toEqual(expect.objectContaining({ face: a[part].rig.face, eyes: a[part].rig.eyes })); }
    }
  });
  it("keeps somebody on the bench seated while the other one walks up", () => {
    const m = perform("comfort", 200, { flip: false, roam: false, seat: { dir: "down", p: false, q: true, dy: 14, half: 7 } });
    expect(m.q.rig.legs).toBe("sit"); expect(m.q.sat).toBe(1); expect(m.q.y).toBe(0);
    expect(m.p.rig.legs).toBe("stand"); expect(m.p.y).toBe(14);
    const end = perform("comfort", 8300, { flip: false, roam: false, seat: { dir: "down", p: false, q: true, dy: 14, half: 7 } });
    for (const a of [end.p, end.q]) { expect(a.rig.legs).toBe("sit"); expect(a.sat).toBe(1); expect(Math.abs(a.x)).toBeCloseTo(7); }
  });
  it("joins hands while walking, in every direction", () => {
    for (const [dir, off] of [["down", { x: 11, y: 0 }], ["up", { x: -11, y: 0 }], ["right", { x: -13, y: 0 }], ["left", { x: 13, y: 0 }], ["down", { x: 0, y: 7 }]] as const) for (const moving of [true, false]) for (let t = 0; t < 1000; t += 62.5) {
      const a = { x: 0, y: 0, rig: linkRig(dir, moving, t, off) }, b = { ...off, rig: linkRig(dir, moving, t, { x: -off.x, y: -off.y }) };
      expect(Math.min(...([1, 2] as const).flatMap((i) => ([1, 2] as const).map((j) => apart(hand(a, i), hand(b, j))))), `${dir} ${t}`).toBeLessThan(2.6);
      expect(a.rig.legs).toBe(b.rig.legs); // in step
    }
  });
  it("plays every solo reaction standing or seated, then hands the body back", () => {
    for (const k of SOLOS) for (const o of [{ up: false, sit: false, toward: 0 }, { up: false, sit: false, toward: -1 }, { up: true, sit: true, toward: 1 }, { up: false, sit: true, toward: 0 }] as const) {
      for (let t = 0; t < soloLength(k); t += 50) { const r = solo(k, t, o)!; expect(r.legs === "sit").toBe(o.sit); if (o.up) expect(r.face).toBe("up"); }
      expect(solo(k, soloLength(k), o)).toBeNull();
    }
    expect(solo("heart", 900, { up: false, sit: false, toward: -1 })!.face).toBe("left");
  });
  it("blends without changing either end", () => {
    const a = stand("down"), b = perform("hug", 2000, SETTINGS[0]).p.rig;
    expect(mixRig(a, b, 0)).toBe(a); expect(mixRig(a, b, 1)).toBe(b);
  });
});

/* -------------------------------------------------------------- geometry */

/** Repeatable pseudo-random pairs of free standing points, close enough to ask. */
function pairs(room: string | null, n: number): [Point, Point][] {
  let s = 12345 + (room?.length ?? 0) * 77;
  const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
  const box = room ? ROOMS[room as keyof typeof ROOMS] : { x: 0, y: 0, w: 960, h: 700 }, out: [Point, Point][] = [];
  for (let i = 0; i < 200_000 && out.length < n; i++) {
    const a = { x: box.x + rnd() * box.w, y: box.y + rnd() * box.h }, w = rnd() * Math.PI * 2, r = 9 + rnd() * 46, b = { x: a.x + Math.cos(w) * r, y: a.y + Math.sin(w) * r };
    if (blocked(a) || blocked(b) || (roomAt(a)?.id ?? null) !== room || (roomAt(b)?.id ?? null) !== room || !walkPath(a, b)) continue;
    out.push([a, b]);
  }
  return out;
}
function check(k: Kind, s: Stage, p: Point, q: Point) {
  const name = `${k} ${JSON.stringify({ p, q })}`;
  for (const [r, from] of [[s.p, p], [s.q, q]] as const) {
    expect(Math.hypot(r[0] - from.x, r[1] - from.y), name).toBeLessThan(0.02);
    const n = Math.ceil(routeLength(r));
    for (let i = 0; i <= n; i++) { const at = alongRoute(r, i / Math.max(1, n)); expect(blocked(at), `${name} walks through something at ${at.x},${at.y}`).toBe(false); }
  }
  const first = perform(k, 0, s), end = [alongRoute(s.p, 1), alongRoute(s.q, 1)];
  expect(apart({ x: s.x + first.p.x, y: s.y + first.p.y }, end[0]), `${name} p arrives`).toBeLessThan(0.02);
  expect(apart({ x: s.x + first.q.x, y: s.y + first.q.y }, end[1]), `${name} q arrives`).toBeLessThan(0.02);
  for (let t = 0; t <= lengthOf(k, s); t += 90) { const m = perform(k, t, s); for (const a of [m.p, m.q]) if (!a.sat) expect(blocked({ x: s.x + a.x, y: s.y + a.y }), `${name} stands in something at ${t}`).toBe(false); }
  expect(s.walk).toBeLessThan(3300);
}

describe("planning a reaction", () => {
  it("finds a real place and a real way there, in every room and all over the island", () => {
    let none = 0, all = 0;
    for (const room of [null, ...ROOM_IDS]) for (const [p, q] of pairs(room, room ? 14 : 40)) for (const k of KINDS) {
      const s = planReaction(k, p, q);
      all++;
      if (!s) { none++; continue; }
      check(k, s, p, q);
    }
    expect(all).toBeGreaterThan(800);
    expect(none / all, `${none} of ${all} had no room`).toBeLessThan(0.01);
  });
  it("keeps people on the side where they already are", () => {
    const left = { x: 440, y: 470 }, right = { x: 470, y: 474 };
    expect(planReaction("hug", left, right)!.flip).toBe(false); expect(planReaction("hug", right, left)!.flip).toBe(true);
  });
  it("walks around the fountain, not through it", () => {
    const a = { x: 436, y: 400 }, b = { x: 524, y: 400 }, path = walkPath(a, b)!;
    expect(path.length).toBeGreaterThan(2);
    const r = path.flatMap((p) => [p.x, p.y]);
    for (let i = 0; i <= 300; i++) expect(blocked(alongRoute(r, i / 300))).toBe(false);
  });
  it("uses the bench, the sofa and the pier for comfort, and leaves whoever sits there in peace", () => {
    const bench = islandSeats().filter((s) => s.id.startsWith("b24-21")); // plaza
    const s = planReaction("comfort", { ...nearestFree({ x: bench[0].x - 20, y: bench[0].y + 24 }) }, { x: bench[1].x, y: bench[1].y, sitting: true })!;
    expect(s.seat).toMatchObject({ dir: "down", p: false, q: true });
    expect(s.q).toEqual([bench[1].x, bench[1].y]);
    const end = perform("comfort", lengthOf("comfort", s), s);
    for (const a of [end.p, end.q]) expect(isSeat({ x: s.x + a.x, y: s.y + a.y })).toBe(true);
    // She sits on the left half and he comes from the left: he walks round to the free side.
    const swap = planReaction("comfort", nearestFree({ x: bench[0].x - 24, y: bench[0].y + 20 }), { x: bench[0].x, y: bench[0].y, sitting: true })!;
    expect(swap.flip).toBe(true); expect(swap.seat).toMatchObject({ p: false, q: true });
    const [l, r] = ROOMS.vista.seats, pier = planReaction("comfort", { ...l, sitting: true }, { ...r, sitting: true })!;
    expect(pier.seat).toMatchObject({ dir: "up", p: true, q: true }); expect(pier.walk).toBe(0);
    expect(lengthOf("comfort", pier)).toBeLessThan(MOVES.comfort.length);
  });
  it("lets somebody get up from a seat first, and refuses two different rooms", () => {
    const seat = ROOMS["home-in"].seats[0], p = planReaction("hug", { x: seat.x, y: seat.y, sitting: true }, nearestFree({ x: seat.x + 30, y: seat.y + 26 }))!;
    expect(p.p.slice(0, 2)).toEqual([seat.x, seat.y]); expect(p.p.length).toBeGreaterThan(4 - 1);
    expect(planReaction("hug", { x: 200, y: 384 }, { x: ROOMS["cafe-in"].x + 150, y: 180 })).toBeNull();
  });
  it("dances on the spot when there is no room to travel", () => {
    const tight = planReaction("dance", { x: ROOMS["cinema-in"].x + 150, y: 197 }, { x: ROOMS["cinema-in"].x + 172, y: 197 });
    expect(tight).not.toBeNull();
    expect(planReaction("dance", { x: 440, y: 470 }, { x: 466, y: 470 })!.roam).toBe(true);
  });
});
