// Shared geometry: Maram's Bookshop & Stationery Store (formerly the Castle Library).
// Disjoint coordinate region from the island and other rooms.
export const GALLERY = { x: 1024, y: 0, w: 368, h: 248 } as const;
export const GALLERY_DOOR = { x: 568, y: 120 } as const;
export const GALLERY_EXIT = { x: GALLERY.x + 184, y: 224 } as const;

export const GALLERY_FRAMES = [
  { id: "library", x: GALLERY.x + 84, y: 74 },
  { id: "pizza", x: GALLERY.x + 148, y: 74 },
  { id: "months", x: GALLERY.x + 208, y: 74 },
] as const;

export type FrameId = typeof GALLERY_FRAMES[number]["id"];
export type BookshopSpotId =
  | "shelf-novel"
  | "shelf-poetry"
  | "shelf-journal"
  | "stationery"
  | "wrap-desk"
  | "register-drop"
  | "register"
  | "upgrades"
  | "maram-note"
  | "shop-cat"
  | "book";
export type GalleryAction = "enter" | "exit" | FrameId | BookshopSpotId;

type Point = { x: number; y: number };
type Rect = readonly [l: number, t: number, r: number, b: number];

/** Local solid rects inside the bookshop (walkable floor is [16, 62, 352, 232]). */
export const GALLERY_SOLIDS: readonly Rect[] = [
  [12, 58, 34, 198],    // Left wall oak bookshelves
  [100, 108, 174, 138], // Center-left Stationery & Gift-Wrapping Island (covers 136,120)
  [212, 92, 304, 118],  // Brass Cash Register Service Counter
  [312, 172, 344, 196], // Reading Nook round table
  [334, 58, 356, 128],  // Right Flower Cart & Upgrade Crate alcove
];

export const SHOP_SPOTS: readonly { id: BookshopSpotId; x: number; y: number; r: number }[] = [
  { id: "shelf-novel", x: GALLERY.x + 46, y: 92, r: 24 },
  { id: "shelf-poetry", x: GALLERY.x + 46, y: 142, r: 24 },
  { id: "shelf-journal", x: GALLERY.x + 46, y: 190, r: 24 },
  { id: "stationery", x: GALLERY.x + 114, y: 150, r: 24 },
  { id: "wrap-desk", x: GALLERY.x + 162, y: 150, r: 24 },
  { id: "maram-note", x: GALLERY.x + 136, y: 100, r: 16 },
  { id: "register-drop", x: GALLERY.x + 224, y: 130, r: 24 },
  { id: "register", x: GALLERY.x + 266, y: 78, r: 26 },
  { id: "upgrades", x: GALLERY.x + 322, y: 112, r: 22 },
  { id: "shop-cat", x: GALLERY.x + 318, y: 154, r: 19 },
  { id: "book", x: GALLERY.x + 326, y: 208, r: 22 },
];

/** Default demo starting positions: Maram welcomes in the aisle, Iheb smiles behind the register. */
export const SHOP_DEMO_SPAWN = {
  host: { x: GALLERY.x + 266, y: 80, dir: "down" as const },
  guest: { x: GALLERY.x + 136, y: 164, dir: "right" as const },
} as const;

/** Safe, walkable waypoints for animated NPC customers inside the bookshop. */
export const SHOP_WAYPOINTS = {
  door: { x: GALLERY.x + 184, y: 226 },
  entry: { x: GALLERY.x + 184, y: 192 },
  browse: {
    "shelf-novel": { x: GALLERY.x + 58, y: 92 },
    "shelf-poetry": { x: GALLERY.x + 58, y: 142 },
    "shelf-journal": { x: GALLERY.x + 60, y: 190 },
    stationery: { x: GALLERY.x + 118, y: 158 },
  },
  wait: [
    { x: GALLERY.x + 188, y: 164 },
    { x: GALLERY.x + 194, y: 192 },
    { x: GALLERY.x + 158, y: 192 },
    { x: GALLERY.x + 216, y: 192 },
  ],
  register: [
    { x: GALLERY.x + 266, y: 130 },
    { x: GALLERY.x + 242, y: 148 },
    { x: GALLERY.x + 286, y: 148 },
    { x: GALLERY.x + 266, y: 166 },
  ],
} as const;

/** Visual anchors for items placed on the marble counter (world px). */
export const COUNTER_ANCHORS = {
  parcel: { x: GALLERY.x + 228, y: 102 },
  register: { x: GALLERY.x + 266, y: 98 },
  bill: { x: GALLERY.x + 252, y: 104 },
  cat: { x: GALLERY.x + 318, y: 150 },
  note: { x: GALLERY.x + 136, y: 109 },
  bell: { x: GALLERY.x + 184, y: 229 },
  vase: { x: GALLERY.x + 344, y: 108 },
} as const;

export function inGallery(p: Point) {
  return p.x >= GALLERY.x && p.x < GALLERY.x + GALLERY.w && p.y >= GALLERY.y && p.y < GALLERY.y + GALLERY.h;
}

export function gallerySpawn(role: "host" | "guest") {
  return { x: GALLERY_EXIT.x + (role === "host" ? -16 : 16), y: GALLERY_EXIT.y - 10, dir: "up" as const };
}

const near = (a: Point, b: Point, distance: number) => Math.hypot(a.x - b.x, a.y - b.y) <= distance;

export function galleryActionAt(p: Point): GalleryAction | null {
  if (!inGallery(p)) return near(p, GALLERY_DOOR, 28) ? "enter" : null;
  if (near(p, GALLERY_EXIT, 22)) return "exit";
  let best: { id: GalleryAction; d: number } | null = null;
  for (const f of GALLERY_FRAMES) {
    const d = Math.hypot(p.x - f.x, p.y - f.y);
    if (d <= 24 && (!best || d < best.d)) best = { id: f.id, d };
  }
  for (const s of SHOP_SPOTS) {
    const d = Math.hypot(p.x - s.x, p.y - s.y);
    if (d <= s.r && (!best || d < best.d)) best = { id: s.id, d };
  }
  return best?.id ?? null;
}

export function galleryCollides(p: Point) {
  const x = p.x - GALLERY.x, y = p.y - GALLERY.y;
  const overlaps = ([l, t, r, b]: Rect) => x + 4 > l && x - 4 < r && y + 0.5 > t && y - 4 < b;
  return x < 18 || x > GALLERY.w - 18 || y < 64 || y > GALLERY.h - 18 || GALLERY_SOLIDS.some(overlaps);
}
