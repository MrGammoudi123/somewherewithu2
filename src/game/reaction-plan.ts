/**
 * Where a shared reaction happens, and how both people walk there.
 *
 * Pure geometry. The server plans once, at the moment of the "yes"; both screens then follow the
 * same plan. A place is only accepted if every step of the choreography stands on free floor and
 * both people can really walk to it, so nobody slides through a table or ends inside a wall.
 */
import { lengthOf, MOVES, perform, type Kind, type Seating, type Setting } from "./choreography";
import { blocked, nearestFree, roomAt, seatsHere, type Point, type Seat } from "./rooms";

export type Stage = Setting & {
  /** The point between the two. */
  x: number;
  y: number;
  /** Walking routes as flat x, y pairs, starting where each of them stood. */
  p: number[];
  q: number[];
  /** How long the walk takes; both arrive together. */
  walk: number;
};
export type Standing = Point & { sitting?: boolean };

export const WALK_SPEED = 54; // px per second: a little calmer than running around
const GRID = 4, MAX_ROUTE = 170;

const homeOf = (p: Point) => roomAt(p)?.id ?? null;
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function clear(a: Point, b: Point): boolean {
  const n = Math.max(1, Math.ceil(far(a, b) * 2)), home = homeOf(a);
  for (let i = 1; i <= n; i++) {
    const q = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
    if (blocked(q) || homeOf(q) !== home) return false;
  }
  return true;
}

/** The shortest walk around whatever is in between, or null. Small A* on a 4 px grid, then straightened. */
export function walkPath(from: Point, to: Point): Point[] | null {
  if (clear(from, to)) return [from, to];
  const home = homeOf(from), reach = Math.ceil((far(from, to) + 56) / GRID);
  const at = (i: number, j: number) => ({ x: from.x + i * GRID, y: from.y + j * GRID });
  const key = (i: number, j: number) => (i + 512) * 1024 + j + 512;
  const free = new Map<number, boolean>();
  const open = (i: number, j: number) => {
    const k = key(i, j);
    let v = free.get(k);
    if (v === undefined) { const p = at(i, j); v = !blocked(p) && homeOf(p) === home; free.set(k, v); }
    return v;
  };
  type Node = { i: number; j: number; g: number; f: number; up: Node | null };
  const queue: Node[] = [{ i: 0, j: 0, g: 0, f: far(from, to) / GRID, up: null }], best = new Map<number, number>([[key(0, 0), 0]]);
  while (queue.length) {
    let k = 0;
    for (let n = 1; n < queue.length; n++) if (queue[n].f < queue[k].f) k = n;
    const cur = queue.splice(k, 1)[0], here = at(cur.i, cur.j);
    if (cur.g > (best.get(key(cur.i, cur.j)) ?? Infinity)) continue;
    if (far(here, to) <= GRID * 2 && clear(here, to)) {
      const raw: Point[] = [to];
      for (let n: Node | null = cur; n; n = n.up) raw.unshift(at(n.i, n.j));
      // Pull the string tight: skip every corner that is not needed.
      const path = [raw[0]];
      for (let n = 0; n < raw.length - 1; ) {
        let m = raw.length - 1;
        while (m > n + 1 && !clear(raw[n], raw[m])) m--;
        path.push(raw[m]);
        n = m;
      }
      return path;
    }
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const i = cur.i + di, j = cur.j + dj;
        if ((!di && !dj) || Math.abs(i) > reach || Math.abs(j) > reach || !open(i, j)) continue;
        if (di && dj && (!open(cur.i + di, cur.j) || !open(cur.i, cur.j + dj))) continue; // no cutting corners
        const g = cur.g + (di && dj ? Math.SQRT2 : 1), id = key(i, j);
        if (g >= (best.get(id) ?? Infinity)) continue;
        best.set(id, g);
        queue.push({ i, j, g, f: g + far(at(i, j), to) / GRID, up: cur });
      }
  }
  return null;
}

const flat = (path: Point[]) => path.flatMap((p) => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]);
export function routeLength(r: readonly number[]) {
  let n = 0;
  for (let i = 2; i < r.length; i += 2) n += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]);
  return n;
}
/** Where somebody is after a fraction `k` of the walk, and which way they are heading. */
export function alongRoute(r: readonly number[], k: number): Point & { dx: number; dy: number } {
  let left = routeLength(r) * Math.min(1, Math.max(0, k));
  for (let i = 2; i < r.length; i += 2) {
    const dx = r[i] - r[i - 2], dy = r[i + 1] - r[i - 1], n = Math.hypot(dx, dy);
    if (left <= n || i === r.length - 2) { const f = n ? Math.min(1, left / n) : 1; return { x: r[i - 2] + dx * f, y: r[i - 1] + dy * f, dx, dy }; }
    left -= n;
  }
  return { x: r[0], y: r[1], dx: 0, dy: 0 };
}

/** Every place feet touch during the whole reaction, relative to its centre. */
const footprints = new Map<string, Point[]>();
function footprint(kind: Kind, set: Setting): Point[] {
  const id = `${kind}${set.flip ? 1 : 0}${set.roam ? 1 : 0}`;
  let spots = footprints.get(id);
  if (!spots) {
    const seen = new Map<string, Point>(), end = lengthOf(kind, set);
    for (let t = 0; t <= end; t += 60) { const m = perform(kind, t, set); for (const a of [m.p, m.q]) seen.set(`${a.x.toFixed(1)},${a.y.toFixed(1)}`, { x: a.x, y: a.y }); }
    footprints.set(id, (spots = [...seen.values()]));
  }
  return spots;
}

/** Anybody in a seat first gets up, to the spot in front of it. */
function rise(w: Standing): Point[] {
  const seat = w.sitting ? seatsHere(w).find((s) => far(s, w) < 4) : undefined;
  if (seat) return [{ x: w.x, y: w.y }, nearestFree(seat.stand)];
  return blocked(w) ? [{ x: w.x, y: w.y }, nearestFree(w)] : [{ x: w.x, y: w.y }];
}
function route(w: Standing, to: Point): number[] | null {
  const start = rise(w), path = walkPath(start[start.length - 1], to);
  if (!path) return null;
  const r = flat([...start.slice(0, -1), ...path]);
  return routeLength(r) <= MAX_ROUTE ? r : null;
}
const walkTime = (...routes: number[][]) => { const n = Math.max(...routes.map(routeLength)); return n < 1.5 ? 0 : Math.round(Math.max(260, (n / WALK_SPEED) * 1000)); };

/** Two neighbouring places on a bench or a sofa: the best spot to sit close to somebody. */
function onSeats(p: Standing, q: Standing, mid: Point, flip: boolean): Stage | null {
  const seats = seatsHere(mid), gap = MOVES.comfort.gap;
  let pair: { a: Seat; b: Seat; d: number } | null = null;
  for (const a of seats) for (const b of seats) {
    if (a.x >= b.x || a.y !== b.y || a.dir !== b.dir || (a.dir !== "down" && a.dir !== "up") || b.x - a.x > 28) continue;
    const d = far(mid, { x: (a.x + b.x) / 2, y: a.y });
    if (d < 44 && (!pair || d < pair.d)) pair = { a, b, d };
  }
  if (!pair) return null;
  const { a, b } = pair, left = flip ? q : p, right = flip ? p : q;
  const sits = (w: Standing, s: Seat) => !!w.sitting && far(w, s) < 4;
  // Somebody in the "wrong" half of the bench keeps their place; the other one takes the free side.
  if ((sits(left, b) || sits(right, a)) && !(sits(left, a) || sits(right, b))) return flip === p.x > q.x ? onSeats(p, q, mid, !flip) : null;
  const x = Math.round((a.x + b.x) / 2), dy = a.stand.y - a.y;
  const seat: Seating = { dir: a.dir as Seating["dir"], p: sits(p, flip ? b : a), q: sits(q, flip ? a : b), dy, half: (b.x - a.x) / 2 };
  const slot = (onRight: boolean) => ({ x: x + (onRight ? gap : -gap), y: a.y + dy });
  const rp = seat.p ? flat([p]) : route(p, slot(flip)), rq = seat.q ? flat([q]) : route(q, slot(!flip));
  if (!rp || !rq || blocked(slot(true)) || blocked(slot(false))) return null;
  return { x, y: a.y, flip, roam: false, seat, p: rp, q: rq, walk: walkTime(rp, rq) };
}

export function planReaction(kind: Kind, p: Standing, q: Standing): Stage | null {
  const home = homeOf(p);
  if (homeOf(q) !== home) return null;
  const mid = { x: Math.round((p.x + q.x) / 2), y: Math.round((p.y + q.y) / 2) }, natural = p.x > q.x;
  if (kind === "comfort") { const s = onSeats(p, q, mid, natural); if (s) return s; }

  // Closest place first. Changing sides is possible, but costs a detour.
  const spots: { x: number; y: number; flip: boolean; cost: number }[] = [];
  for (let r = 0; r <= 60; r += 3)
    for (let a = 0; a < (r ? 16 : 1); a++) {
      const w = (a / 16) * Math.PI * 2, x = Math.round(mid.x + Math.cos(w) * r), y = Math.round(mid.y + Math.sin(w) * r);
      spots.push({ x, y, flip: natural, cost: r }, { x, y, flip: !natural, cost: r + 18 });
    }
  spots.sort((a, b) => a.cost - b.cost);

  // A dance would rather turn on the spot right here than travel to a ballroom.
  for (const roam of kind === "dance" ? [true, false] : [false]) {
    for (const s of spots) {
      if (roam && s.cost > 34) break;
      const set = { flip: s.flip, roam };
      if (!footprint(kind, set).every((f) => { const at = { x: s.x + f.x, y: s.y + f.y }; return !blocked(at) && homeOf(at) === home; })) continue;
      const g = MOVES[kind].gap * (s.flip ? -1 : 1);
      const rp = route(p, { x: s.x - g, y: s.y }), rq = rp && route(q, { x: s.x + g, y: s.y });
      if (rp && rq) return { ...set, x: s.x, y: s.y, p: rp, q: rq, walk: walkTime(rp, rq) };
    }
  }
  return null;
}
