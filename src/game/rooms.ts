/**
 * Rooms, seats and interaction spots. Pure geometry shared by client, server and tests.
 * Each room is a disjoint coordinate region, so the existing presence rows need no migration.
 */
import type { Dir } from "./bridge";
import { GALLERY, GALLERY_DOOR, GALLERY_EXIT, GALLERY_FRAMES, SHOP_SPOTS, galleryCollides, gallerySpawn, inGallery, type BookshopSpotId } from "./gallery";
import { buildMap, collides, MAP_H, MAP_W, TILE, type WorldMap } from "./map";

export type Point = { x: number; y: number };
export type RoomId = "gallery" | "cafe-in" | "home-in" | "cinema-in" | "vista";
export type SpotId =
  | "station-a" | "station-b" | "deck" // café
  | "decor" | "fire" | "vase" // home
  | "tree" // island
  | "films" | "popcorn" // cinema
  | "library" | "pizza" | "months" // castle memory frames
  | BookshopSpotId; // Maram's bookshop & stationery store
export type Seat = { id: string; x: number; y: number; dir: Dir; stand: Point };
export type Action =
  | { kind: "enter" | "exit"; room: RoomId }
  | { kind: "spot"; id: SpotId };

type Rect = readonly [l: number, t: number, r: number, b: number];
type Spot = { id: SpotId; x: number; y: number; r: number };
export type Room = {
  id: RoomId;
  x: number; y: number; w: number; h: number;
  door: Point; doorR: number;
  exit: Point; exitR: number;
  spawnGap: number;
  walk: readonly Rect[]; // union of walkable floor, local px
  solids: readonly Rect[]; // furniture, local px
  seats: readonly Seat[];
  spots: readonly Spot[];
};

const seat = (ox: number, id: string, x: number, y: number, dir: Dir, dy = 14): Seat => ({ id, x: ox + x, y, dir, stand: { x: ox + x, y: y + dy } });

const CX = 2048, HX = 3200, VX = 4400, MX = 5600;

/** The cinema screen, local to the room: the video is laid exactly over this rectangle. */
export const CINEMA_SCREEN = { x: 64, y: 18, w: 192, h: 108 } as const;
/** Front row (the love sofa and two armchairs), then the back row. All face the screen. */
export const CINEMA_ROWS = { front: 182, back: 214 } as const;
/** The two places on the love sofa, so each of them has a side. */
export const LOVE_SEATS = { host: "m-love-l", guest: "m-love-r" } as const;
const front = (id: string, x: number) => seat(MX, id, x, CINEMA_ROWS.front, "up");
const back = (id: string, x: number) => seat(MX, id, x, CINEMA_ROWS.back, "up");

export const ROOMS: Record<RoomId, Room> = {
  gallery: {
    id: "gallery", ...GALLERY, door: GALLERY_DOOR, doorR: 28, exit: GALLERY_EXIT, exitR: 22, spawnGap: 16,
    walk: [[18, 64, GALLERY.w - 18, GALLERY.h - 18]], solids: [],
    seats: [
      { id: "g-l", x: GALLERY.x + 296, y: 184, dir: "right", stand: { x: GALLERY.x + 284, y: 196 } },
      { id: "g-r", x: GALLERY.x + 286, y: 214, dir: "up", stand: { x: GALLERY.x + 272, y: 218 } },
    ],
    spots: [
      ...GALLERY_FRAMES.map((f) => ({ id: f.id as SpotId, x: f.x, y: f.y, r: 24 })),
      ...SHOP_SPOTS.map((s) => ({ id: s.id as SpotId, x: s.x, y: s.y, r: s.r })),
    ],
  },
  "cafe-in": {
    id: "cafe-in", x: CX, y: 0, w: 304, h: 208,
    door: { x: 200, y: 376 }, doorR: 20, exit: { x: CX + 152, y: 190 }, exitR: 20, spawnGap: 12,
    walk: [[14, 62, 290, 196]],
    solids: [[88, 60, 240, 90], [66, 134, 102, 156], [202, 134, 266, 154], [14, 60, 36, 82], [258, 60, 290, 80]],
    seats: [
      seat(CX, "c-l", 54, 152, "right", 0), seat(CX, "c-r", 114, 152, "left", 0),
      seat(CX, "s-l", 221, 151, "down"), seat(CX, "s-r", 247, 151, "down"),
    ],
    spots: [
      { id: "station-a", x: CX + 126, y: 100, r: 24 },
      { id: "station-b", x: CX + 202, y: 100, r: 24 },
      { id: "deck", x: CX + 84, y: 162, r: 34 },
    ],
  },
  "home-in": {
    id: "home-in", x: HX, y: 0, w: 288, h: 208,
    door: { x: 760, y: 168 }, doorR: 20, exit: { x: HX + 144, y: 190 }, exitR: 20, spawnGap: 12,
    walk: [[14, 62, 274, 196]],
    solids: [[114, 56, 174, 72], [18, 116, 82, 137], [222, 60, 272, 110], [204, 60, 221, 76], [194, 136, 242, 157], [22, 60, 54, 77], [82, 58, 104, 74], [174, 74, 198, 86]],
    seats: [
      seat(HX, "h-l", 37, 134, "down"), seat(HX, "h-r", 63, 134, "down"),
      seat(HX, "f-l", 128, 98, "up", 0), seat(HX, "f-r", 160, 98, "up", 0),
    ],
    spots: [
      { id: "decor", x: HX + 38, y: 88, r: 20 },
      { id: "fire", x: HX + 144, y: 86, r: 24 },
      { id: "vase", x: HX + 218, y: 168, r: 22 },
    ],
  },
  "cinema-in": {
    id: "cinema-in", x: MX, y: 0, w: 320, h: 240,
    // The exit prompt waits until you actually walk back to the door.
    door: { x: 760, y: 378 }, doorR: 20, exit: { x: MX + 160, y: 224 }, exitR: 12, spawnGap: 12,
    walk: [[10, 150, 310, 232]],
    // screen wall is out of reach, so nobody ever stands in front of the film
    solids: [[135, 174, 185, 188], [94, 174, 112, 188], [208, 174, 226, 188], [80, 206, 130, 218], [190, 206, 240, 218], [268, 150, 304, 194], [12, 150, 48, 190]],
    seats: [
      front("m-love-l", 149), front("m-love-r", 171), front("m-arm-l", 103), front("m-arm-r", 217),
      back("m-back-1", 92), back("m-back-2", 118), back("m-back-3", 202), back("m-back-4", 228),
    ],
    spots: [
      { id: "films", x: MX + 56, y: 180, r: 18 },
      { id: "popcorn", x: MX + 260, y: 186, r: 18 },
    ],
  },
  vista: {
    id: "vista", x: VX, y: 0, w: 480, h: 448,
    door: { x: 784, y: 612 }, doorR: 26, exit: { x: VX + 240, y: 442 }, exitR: 13, spawnGap: 10,
    walk: [[156, 398, 324, 424], [218, 398, 262, 446]],
    solids: [[290, 396, 312, 408], [164, 396, 176, 406]],
    seats: [seat(VX, "v-l", 229, 404, "up", 10), seat(VX, "v-r", 251, 404, "up", 10)],
    spots: [],
  },
};
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];

/** Where the shared tree grows, and the two outside spots. */
export const TREE_PLOT = { x: 240, y: 144 } as const;
const ISLAND_SPOTS: Spot[] = [
  { id: "tree", x: 240, y: 154, r: 30 },
];

let cached: WorldMap | null = null;
export const islandMap = () => (cached ??= buildMap());

let benches: Seat[] | null = null;
export function islandSeats(): Seat[] {
  if (benches) return benches;
  const m = islandMap();
  benches = m.objects.filter((o) => o.kind === "bench" || o.kind === "picnic").flatMap((o) => {
    const y = (o.ty + 1) * TILE - 3;
    const xs = o.kind === "bench" ? [o.tx * TILE + 9, o.tx * TILE + 23] : [o.tx * TILE + 14, o.tx * TILE + 34];
    return xs.map((x, i) => ({ id: `b${o.tx}-${o.ty}-${i}`, x, y: o.kind === "bench" ? y : y + 6, dir: "down" as const, stand: { x, y: y + 14 } }));
  });
  return benches;
}

export function roomAt(p: Point): Room | null {
  if (inGallery(p)) return ROOMS.gallery;
  return ROOM_IDS.map((id) => ROOMS[id]).find((r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) ?? null;
}
export function roomSpawn(room: Room, role: "host" | "guest"): Point & { dir: Dir } {
  if (room.id === "gallery") return gallerySpawn(role);
  return { x: room.exit.x + (role === "host" ? -room.spawnGap : room.spawnGap), y: room.exit.y - (room.id === "vista" ? 16 : 4), dir: "up" };
}

/** Feet hitbox (8 × 4.5 px) against the room or the island. */
export function blocked(p: Point): boolean {
  const room = roomAt(p);
  if (!room) return p.x < 4 || p.y < 5 || p.x > MAP_W * TILE - 4 || p.y > MAP_H * TILE - 1 || collides(islandMap(), p.x, p.y);
  if (room.id === "gallery") return galleryCollides(p);
  const x = p.x - room.x, y = p.y - room.y;
  // Each feet corner must stand on some floor rect; no overlap with furniture.
  for (const cx of [x - 4, x + 4]) for (const cy of [y - 4, y + 0.5]) if (!room.walk.some(([l, t, r, b]) => cx >= l && cx <= r && cy >= t && cy <= b)) return true;
  return room.solids.some(([l, t, r, b]) => x + 4 > l && x - 4 < r && y + 0.5 > t && y - 4 < b);
}

/** Closest standable point, staying in the same room (used after sitting, refreshes and corrections). */
export function nearestFree(p: Point): Point {
  if (!blocked(p)) return p;
  const home = roomAt(p)?.id ?? null;
  for (let r = 2; r <= 96; r += 2)
    for (let a = 0; a < 16; a++) {
      const t = (a / 16) * Math.PI * 2 + Math.PI / 2; // try "in front" (down) first
      const q = { x: Math.round(p.x + Math.cos(t) * r), y: Math.round(p.y + Math.sin(t) * r) };
      if ((roomAt(q)?.id ?? null) === home && !blocked(q)) return q;
    }
  const room = roomAt(p);
  return room ? roomSpawn(room, "host") : { x: 29.5 * TILE, y: 33 * TILE };
}

/** A midpoint where both partners fit side by side, so couple poses never end inside a wall. */
export function pairAnchor(p: Point, gap = 10): Point {
  const fits = (q: Point) => !blocked({ x: q.x - gap, y: q.y }) && !blocked({ x: q.x + gap, y: q.y }) && !blocked(q);
  const home = roomAt(p)?.id ?? null;
  for (let r = 0; r <= 64; r += 2)
    for (let a = 0; a < (r ? 16 : 1); a++) {
      const t = (a / 16) * Math.PI * 2;
      const q = { x: Math.round(p.x + Math.cos(t) * r), y: Math.round(p.y + Math.sin(t) * r) };
      if ((roomAt(q)?.id ?? null) === home && fits(q)) return q;
    }
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

/**
 * A short stroll through the cinema to a seat: along the lanes between the rows, never through
 * furniture. The last step (stand → seat) is the sit itself. Null if nothing clear was found.
 */
export function pathToSeat(from: Point, seat: Seat): Point[] | null {
  const { x: ox, y: oy } = ROOMS["cinema-in"], { stand } = seat;
  const lane = oy + 198, gaps = [ox + 160, ox + 124, ox + 196];
  // The server checks every synced position, so keep a 1 px margin from furniture.
  const tight = (p: Point) => blocked(p) || (Math.hypot(p.x - from.x, p.y - from.y) > 3 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => blocked({ x: p.x + dx, y: p.y + dy })));
  const clear = (a: Point, b: Point) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
    for (let i = 1; i <= n; i++) if (tight({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false;
    return true;
  };
  const candidates: Point[][] = [
    [stand],
    [{ x: from.x, y: lane }, { x: stand.x, y: lane }, stand],
    ...gaps.map((x) => [{ x, y: from.y }, { x, y: lane }, { x: stand.x, y: lane }, stand]),
    ...gaps.map((x) => [{ x, y: from.y }, { x, y: stand.y }, stand]),
    [{ x: from.x, y: lane }, { x: ox + 160, y: lane }, { x: ox + 160, y: stand.y }, stand],
  ];
  return candidates.find((path) => path.every((p, i) => clear(i ? path[i - 1] : from, p))) ?? null;
}

const near = (a: Point, b: Point, d: number) => Math.hypot(a.x - b.x, a.y - b.y) <= d;

export const seatsHere = (p: Point): readonly Seat[] => roomAt(p)?.seats ?? islandSeats();
export function seatNear(p: Point, taken?: Point | null, range = 24): Seat | null {
  let best: Seat | null = null, bd = range;
  for (const s of seatsHere(p)) {
    if (taken && near(s, taken, 6)) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d <= bd) { best = s; bd = d; }
  }
  return best;
}
export const isSeat = (p: Point) => seatsHere(p).some((s) => near(s, p, 2));

export function actionAt(p: Point): Action | null {
  const room = roomAt(p);
  if (!room) {
    for (const id of ROOM_IDS) if (near(p, ROOMS[id].door, ROOMS[id].doorR)) return { kind: "enter", room: id };
    const s = ISLAND_SPOTS.find((q) => near(p, q, q.r));
    return s ? { kind: "spot", id: s.id } : null;
  }
  if (near(p, room.exit, room.exitR)) return { kind: "exit", room: room.id };
  let best: Spot | null = null, bd = Infinity;
  for (const s of room.spots) {
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d <= s.r && d < bd) { best = s; bd = d; }
  }
  return best ? { kind: "spot", id: best.id } : null;
}

/** Server-side proximity guard, a little wider than the prompt to tolerate sync latency. */
export function nearSpot(p: Point, id: SpotId): boolean {
  const all = [...ISLAND_SPOTS, ...ROOM_IDS.flatMap((r) => ROOMS[r].spots)];
  return all.some((s) => s.id === id && near(p, s, s.r + 20));
}
