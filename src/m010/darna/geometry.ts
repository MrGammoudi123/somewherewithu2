/**
 * Where the existing Darna bed is, and how to walk to it. Pure: no engine, no DOM.
 * All numbers are room-local native pixels, taken from the original painter (interiors.ts, "bed").
 */
import { blocked, ROOMS, type Point } from "@/game/rooms";
import type { Role } from "../bedroom/state";

export const HOME = ROOMS["home-in"];
/** The bed as painted: headboard to foot. */
export const BED = { x: 214, y: 40, w: 60, h: 74 } as const;
/** The blanket as painted. It is re-used pixel for pixel to cover whoever is in bed. */
export const BLANKET = { x: 216, y: 78, w: 56, h: 33 } as const;
/** Each keeps their own side, on both screens, without storing anything new. */
export const PILLOW_X: Record<Role, number> = { host: 232, guest: 257 };

const world = (x: number, y: number): Point => ({ x: HOME.x + x, y });
/** Free floor next to the bed. This is also the position that is synced while somebody is in it. */
export const STAND: Record<Role, Point> = { host: world(209, 98), guest: world(258, 118) };
/** In front of the little table with the jug: where coffee and breakfast are made. */
export const TABLE_STAND: Point = world(218, 172);

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const atBedside = (p: Point, role: Role) => dist(p, STAND[role]) <= 3;
/** Close enough to the bed for its little menu to appear. */
export const nearBed = (p: Point) => {
  const x = p.x - HOME.x;
  return x >= 188 && x <= HOME.w && p.y >= HOME.y && p.y <= 136;
};

const CELL = 4;
const COLS = Math.ceil(HOME.w / CELL), ROWS = Math.ceil(HOME.h / CELL);

/** Whether a straight walk stays on free floor. */
export function clear(a: Point, b: Point): boolean {
  const n = Math.ceil(dist(a, b));
  for (let i = 1; i <= n; i++) if (blocked({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false;
  return true;
}

/**
 * A walk around the furniture (A* on a 4 px grid, then straightened). Null when there is none.
 * The same `blocked` test the server uses, so the walk is never "corrected" half way.
 */
export function findPath(from: Point, to: Point): Point[] | null {
  if (clear(from, to)) return [to];
  const at = (c: number, r: number): Point => ({ x: HOME.x + c * CELL, y: HOME.y + r * CELL });
  const free = (c: number, r: number) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !blocked(at(c, r));
  const near = (p: Point): number | null => {
    const c0 = Math.round((p.x - HOME.x) / CELL), r0 = Math.round((p.y - HOME.y) / CELL);
    for (let d = 0; d <= 4; d++)
      for (let r = r0 - d; r <= r0 + d; r++)
        for (let c = c0 - d; c <= c0 + d; c++) if (free(c, r) && clear(p, at(c, r))) return r * COLS + c;
    return null;
  };
  const start = near(from), goal = near(to);
  if (start === null || goal === null) return null;
  const gc = goal % COLS, gr = Math.floor(goal / COLS);
  const cost = new Map<number, number>([[start, 0]]), back = new Map<number, number>();
  const open: [score: number, node: number][] = [[0, start]];
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[best][0]) best = i;
    const [, node] = open.splice(best, 1)[0];
    if (node === goal) break;
    const c = node % COLS, r = Math.floor(node / COLS);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nc = c + dc, nr = r + dr;
      // Diagonals never cut a furniture corner.
      if (!free(nc, nr) || (dc && dr && (!free(c + dc, r) || !free(c, r + dr)))) continue;
      const next = nr * COLS + nc, g = cost.get(node)! + (dc && dr ? 1.414 : 1);
      if (g >= (cost.get(next) ?? Infinity)) continue;
      cost.set(next, g);
      back.set(next, node);
      open.push([g + Math.hypot(gc - nc, gr - nr), next]);
    }
  }
  if (goal !== start && !back.has(goal)) return null;
  const cells: Point[] = [to];
  for (let n: number | undefined = goal; n !== undefined; n = back.get(n)) cells.unshift(at(n % COLS, Math.floor(n / COLS)));
  const out: Point[] = [];
  let here = from, i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !clear(here, cells[j])) j--;
    out.push(cells[j]);
    here = cells[j];
    i = j + 1;
  }
  return out;
}
