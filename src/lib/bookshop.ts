/**
 * Maram's Bookshop & Stationery Store — pure rules, catalog, NPC state machine & geometry pathing.
 * Zero DB, zero DOM, zero Phaser imports: shared cleanly by client, server, DemoServer and Vitest.
 */
import type { Appearance } from "@/db/schema";
import type { Dir } from "@/game/bridge";
import { GALLERY, GALLERY_SOLIDS, galleryCollides, SHOP_SPOTS, SHOP_WAYPOINTS, type BookshopSpotId } from "@/game/gallery";
import type { Role } from "./activities";

import { atCounter } from "@/m011/register";

export const BOOKSHOP_KEY = "m008:bookshop";

export type ItemId = "novel" | "poetry" | "journal" | "pen" | "washi" | "bookmark";
export type BowColor = "rose" | "gold" | "blue";
export type UpgradeId = "lights" | "flowers" | "catbed" | "chandelier" | "tea" | "bunting";
export type CustomerPhase = "entering" | "browsing" | "waiting" | "at_register" | "happy_leaving";

export type Point = { x: number; y: number };

export type ItemDef = {
  id: ItemId;
  name: string;
  tn: string;
  price: number; // integer millimes (1000 = 1.000 DT)
  source: Extract<BookshopSpotId, "shelf-novel" | "shelf-poetry" | "shelf-journal" | "stationery">;
  color: string;
  icon: "book" | "poetry" | "journal" | "pen" | "washi" | "bookmark";
};

export const ITEMS: readonly ItemDef[] = [
  { id: "novel", name: "Novel", tn: "Rewaya", price: 8500, source: "shelf-novel", color: "#3b8a82", icon: "book" },
  { id: "poetry", name: "Poetry Book", tn: "Diwan Ch3er", price: 6000, source: "shelf-poetry", color: "#d65d82", icon: "poetry" },
  { id: "journal", name: "Starry Journal", tn: "Mufakkira", price: 7500, source: "shelf-journal", color: "#5463a8", icon: "journal" },
  { id: "pen", name: "Fountain Pen", tn: "Qalam Hibr", price: 4500, source: "stationery", color: "#d9a24c", icon: "pen" },
  { id: "washi", name: "Washi & Stickers", tn: "Wara9 & Washi", price: 3500, source: "stationery", color: "#e58fb2", icon: "washi" },
  { id: "bookmark", name: "Jasmine Bookmark", tn: "Signet Yasmin", price: 2500, source: "stationery", color: "#52a672", icon: "bookmark" },
] as const;

export const ITEM_BY_ID: Record<ItemId, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i])) as Record<ItemId, ItemDef>;

export const WRAP_PRICE = 2000; // 2.000 DT extra when customer requests gift wrap
export const WRAP_BONUS_TIP = 1500; // cozy bonus tip even for surprise gift wrap

/** Tunisian Dinar denominations in millimes, descending for cash drawer display. */
export const DENOMS = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100] as const;
export const IS_NOTE = (v: number) => v >= 5000;

export function formatDT(millimes: number): string {
  const neg = millimes < 0;
  const abs = Math.abs(Math.round(millimes));
  if (abs < 1000) return `${neg ? "-" : ""}${abs}m`;
  const dt = Math.floor(abs / 1000);
  const rem = abs % 1000;
  return rem === 0 ? `${neg ? "-" : ""}${dt} DT` : `${neg ? "-" : ""}${dt}.${String(rem).padStart(3, "0")} DT`;
}

export function formatDenom(v: number): string {
  return v >= 1000 ? `${v / 1000} DT` : `${v}m`;
}

export type UpgradeDef = {
  id: UpgradeId;
  name: string;
  tn: string;
  effect: string;
  cost: number; // millimes
  tipPct: number;
};

export const UPGRADES: readonly UpgradeDef[] = [
  { id: "lights", name: "Fairy String Lights", tn: "Fwenes Dafyin", effect: "Warm twilight glow +5% tips", cost: 12000, tipPct: 5 },
  { id: "flowers", name: "Jasmine Flower Cart", tn: "Karritta Yasmin", effect: "Blooming corner +10% tips", cost: 20000, tipPct: 10 },
  { id: "catbed", name: "Biscuit's Velvet Bed", tn: "Frach el Qattous", effect: "Extra patient guests +10% tips", cost: 30000, tipPct: 10 },
  { id: "chandelier", name: "Lantern Chandelier", tn: "Fanous el 9asr", effect: "Golden center glow +15% tips", cost: 48000, tipPct: 15 },
  { id: "tea", name: "Mint Tea Corner", tn: "Roken et Tey", effect: "Steaming tea service +20% tips", cost: 70000, tipPct: 20 },
  { id: "bunting", name: "Castle Royal Bunting", tn: "Zinet el 9asr", effect: "Celebration banners +30% tips", cost: 100000, tipPct: 30 },
] as const;

export const UPGRADE_BY_ID: Record<UpgradeId, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u])) as Record<UpgradeId, UpgradeDef>;

export type CustomerDef = {
  id: string;
  name: string;
  appearance: Appearance;
  greeting: string;
  wrapLine: string;
  payLine: string;
  exactLine: string;
  closeLine: string;
  prefs: ItemId[];
};

export const CUSTOMERS: readonly CustomerDef[] = [
  {
    id: "amira",
    name: "Amira",
    appearance: { skin: "#f2c6a0", hair: "#2f1f26", hairStyle: "long", outfit: "#8f4f85", accessory: "glasses" },
    greeting: "Aslema! N7eb ktab ch3er mizyén.",
    wrapLine: "Tnajjem tghalflihouli b ribbon?",
    payLine: "Tafadhel, houni el flous!",
    exactLine: "Ya3tik essaha, service parfait!",
    closeLine: "Hhh machi mouchkel, merci!",
    prefs: ["poetry", "pen", "bookmark"],
  },
  {
    id: "youssef",
    name: "Youssef",
    appearance: { skin: "#e8b48c", hair: "#2c2220", hairStyle: "curly", outfit: "#4f7d64", accessory: "scarf" },
    greeting: "Slm Maram! Nlawej 3la cadeau l o5ti.",
    wrapLine: "Billehi ghalflouh b love!",
    payLine: "Qaddech el 7seb, Iheb?",
    exactLine: "Top! Tfarra7 barcha b hedha.",
    closeLine: "Mch barcha far9, sa7it!",
    prefs: ["novel", "washi", "journal"],
  },
  {
    id: "salma",
    name: "Salma",
    appearance: { skin: "#f5cfb0", hair: "#4a2722", hairStyle: "bun", outfit: "#cc6c58", accessory: "jasmine" },
    greeting: "Marhbe! Ri7et el ktob t3ajjebni.",
    wrapLine: "N7ebha mghallfa kif el kado!",
    payLine: "Houni el warqa, chouf el sarf.",
    exactLine: "Barcha merci! A7la maktba.",
    closeLine: "Normal, ya3tikom essaha!",
    prefs: ["journal", "washi", "bookmark"],
  },
  {
    id: "karam",
    name: "Karam",
    appearance: { skin: "#dfa880", hair: "#262028", hairStyle: "short", outfit: "#3a5c8a", accessory: "glasses" },
    greeting: "Sbe7 el kheir! Fama rewaya jdida?",
    wrapLine: "Sakkrouha b chwaya papier kraft.",
    payLine: "Khoudh men houni, khouya Iheb.",
    exactLine: "El sarf b dhabt! Bravo!",
    closeLine: "Ey ma yhemmech, choukran!",
    prefs: ["novel", "pen"],
  },
  {
    id: "nour",
    name: "Nour",
    appearance: { skin: "#f3c9a4", hair: "#5a3428", hairStyle: "long", outfit: "#6c9c78", accessory: "none" },
    greeting: "Ahla! N7eb 7aja lel lil w el mtar.",
    wrapLine: "Zidni bow sghir men fadhlak!",
    payLine: "Hedhi floussi, m3a barcha merci.",
    exactLine: "Wallah 7ob! Dima njikom.",
    closeLine: "Ya3tik essaha 3al mou3amla!",
    prefs: ["poetry", "bookmark", "novel"],
  },
  {
    id: "sami",
    name: "Sami",
    appearance: { skin: "#e5b08a", hair: "#3d261d", hairStyle: "curly", outfit: "#d48c42", accessory: "none" },
    greeting: "Slm... n7eb wara9 l risala sghira.",
    wrapLine: "A3mlouli fiha ribbon wardi!",
    payLine: "Tafadhel el warqa, 5alli el be9i.",
    exactLine: "Merci barcha! Radditouni far7an.",
    closeLine: "Hhh merci ya rabi ybarek!",
    prefs: ["washi", "pen", "journal"],
  },
  {
    id: "lina",
    name: "Lina",
    appearance: { skin: "#f6d4b6", hair: "#6b382f", hairStyle: "bun", outfit: "#d67794", accessory: "scarf" },
    greeting: "Coucou! Jinakom marra o5ra!",
    wrapLine: "Taghlif mte3kom dima yefra7!",
    payLine: "Houni el flous ya m3allem!",
    exactLine: "Parfait! El pourboire lkom zouz.",
    closeLine: "Bara rabby y3inkom!",
    prefs: ["journal", "poetry", "bookmark"],
  },
  {
    id: "aziz",
    name: "Aziz",
    appearance: { skin: "#e3af88", hair: "#2a2024", hairStyle: "short", outfit: "#3f86b8", accessory: "none" },
    greeting: "Slm! N7eb mufakkira lel b7ar.",
    wrapLine: "Ken tnajmou ghalflouhali!",
    payLine: "Mafammech mochkla, hedhi el warqa.",
    exactLine: "Mreigla! Nchalah dima nej7in!",
    closeLine: "Hhh sa7it ya khouya!",
    prefs: ["journal", "pen", "washi"],
  },
] as const;

export const CUSTOMER_BY_ID: Record<string, CustomerDef> = Object.fromEntries(CUSTOMERS.map((c) => [c.id, c]));

export type RoutePoint = Point & { at: number };

export type CustomerState = {
  id: string; // unique visit instance id (e.g. "c-1")
  defId: string; // id in CUSTOMERS
  items: ItemId[];
  wantWrap: boolean;
  wrapped: boolean;
  bow: BowColor;
  welcomed: boolean;
  phase: CustomerPhase;
  slot: number; // wait or register queue slot
  total: number; // integer millimes (items + wrap fee if requested)
  paid: number; // integer millimes handed to Iheb
  phaseAt: number;
  path: RoutePoint[]; // timed walk segments from start to end
  patienceStart: number;
  tipBonus: number; // boosted by welcoming, petting cat, upgrades
  lastLine: string | null;
  lastLineAt: number;
};

export type CarriedBundle = {
  items: ItemId[];
  wrapped: boolean;
  bow: BowColor;
};

export type CounterParcel = {
  customerId: string;
  items: ItemId[];
  wrapped: boolean;
  bow: BowColor;
  placedAt: number;
  placedBy: Role;
};

export type ShopToast = {
  seq: number;
  kind: "welcome" | "pick" | "wrap" | "drop" | "cash" | "upgrade" | "cat" | "level" | "open" | "note";
  by: Role;
  text: string;
  amount?: number;
  at: number;
  customerId?: string;
  item?: ItemId;
};

export type BookshopState = {
  rev: number;
  open: boolean;
  cash: number; // treasury in millimes
  earned: number; // lifetime revenue in millimes
  served: number;
  exactStreak: number;
  bestStreak: number;
  bestTip: number;
  upgrades: UpgradeId[];
  customers: CustomerState[];
  hands: Record<Role, CarriedBundle | null>;
  parcels: CounterParcel[]; // prepared orders waiting on the marble drop-off pad
  nextCustomerSeq: number;
  nextSpawnAt: number;
  catPettedAt: number;
  noteOpened: boolean;
  lastEvent: ShopToast | null;
  eventSeq: number;
  /** Recently applied command ids, so a re-delivered request never applies twice. */
  seen?: string[];
};

export const LEVEL_THRESHOLDS = [0, 3, 7, 13, 22] as const;
export const LEVEL_TITLES = [
  "Sghira & Dafya",
  "Maktbet el 7ouma",
  "Darna el 2",
  "Maktbet el Fwenes",
  "9asr el Ktob",
] as const;

export function shopLevel(served: number): number {
  let lv = 1;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i++) if (served >= LEVEL_THRESHOLDS[i]) lv = i + 1;
  return lv;
}

export function nextLevelAt(served: number): number | null {
  const lv = shopLevel(served);
  return lv >= LEVEL_THRESHOLDS.length ? null : LEVEL_THRESHOLDS[lv];
}

export function tipMultiplier(upgrades: readonly UpgradeId[]): number {
  let pct = 0;
  for (const id of upgrades) pct += UPGRADE_BY_ID[id]?.tipPct ?? 0;
  return 1 + pct / 100;
}

export function maxCustomers(served: number): number {
  const lv = shopLevel(served);
  return lv >= 4 ? 3 : 2;
}

export function customerPayment(total: number, seed: number): number {
  // Always a clean, realistic Tunisian cash bill/note combination >= total.
  const roundedUp1000 = Math.ceil(total / 1000) * 1000;
  if (total <= 5000) return seed % 3 === 0 ? 5000 : 10000;
  if (total <= 10000) return seed % 3 === 0 ? 10000 : 20000;
  if (total <= 15000) return seed % 2 === 0 ? 20000 : roundedUp1000 + 2000;
  if (total <= 20000) return seed % 3 === 0 ? 20000 : 30000;
  if (total <= 30000) return seed % 2 === 0 ? 30000 : 50000;
  return Math.ceil(total / 10000) * 10000;
}

export function calcOrderTotal(items: readonly ItemId[], wantWrap: boolean): number {
  let sum = 0;
  for (const id of items) sum += ITEM_BY_ID[id]?.price ?? 0;
  return sum + (wantWrap ? WRAP_PRICE : 0);
}

/** Builds a smooth timed waypoint path from a list of points at cozy walking speed. */
const NPC_SPEED = 42; // native px / sec
/** Route around the inflated furniture corners rather than cutting through shelves. */
function clearSegment(a: Point, b: Point): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
  for (let i = 0; i <= n; i++) {
    if (galleryCollides({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n })) return false;
  }
  return true;
}

function shopRoute(a: Point, b: Point): Point[] {
  if (clearSegment(a, b)) return [b];
  const nodes: Point[] = [a, b];
  for (const [l, t, r, bot] of GALLERY_SOLIDS) {
    for (const x of [l - 6, r + 6]) for (const y of [t - 6, bot + 6]) {
      const p = { x: GALLERY.x + x, y: y };
      if (!galleryCollides(p)) nodes.push(p);
    }
  }
  // Add an unobstructed perimeter and short aisle grid, so corners next to walls
  // or furniture still have a valid route through the room.
  for (let y = 68; y <= GALLERY.h - 20; y += 12) {
    for (let x = 20; x <= GALLERY.w - 20; x += 12) {
      const p = { x: GALLERY.x + x, y };
      if (!galleryCollides(p)) nodes.push(p);
    }
  }
  const d = nodes.map(() => Infinity), parent = nodes.map(() => -1), done = new Set<number>();
  d[0] = 0;
  // A* over visibility edges; short visible edges first, no diagonal wall clipping.
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (done.has(i)) continue;
      const score = d[i] + Math.hypot(nodes[i].x - b.x, nodes[i].y - b.y);
      if (score < best) { best = score; u = i; }
    }
    if (u < 0) return []; // remain where we are rather than cross furniture
    if (u === 1) break;
    done.add(u);
    for (let v = 1; v < nodes.length; v++) {
      if (done.has(v) || v === u) continue;
      const len = Math.hypot(nodes[v].x - nodes[u].x, nodes[v].y - nodes[u].y);
      if (d[u] + len >= d[v] || (v !== 1 && len > 45) || !clearSegment(nodes[u], nodes[v])) continue;
      d[v] = d[u] + len; parent[v] = u;
    }
  }
  const out: Point[] = [];
  for (let v = 1; v !== 0 && v >= 0; v = parent[v]) out.unshift(nodes[v]);
  return out;
}
export function buildPath(pts: readonly Point[], startAt: number, speed = NPC_SPEED): RoutePoint[] {
  if (!pts.length) return [];
  const out: RoutePoint[] = [{ x: pts[0].x, y: pts[0].y, at: startAt }];
  let t = startAt;
  for (let i = 1; i < pts.length; i++) {
    const route = shopRoute(out[out.length - 1], pts[i]);
    for (const cur of route) {
      const prev = out[out.length - 1], d = Math.hypot(cur.x - prev.x, cur.y - prev.y);
      if (d < 0.5) continue;
      t += Math.round((d / speed) * 1000);
      out.push({ ...cur, at: t });
    }
  }
  return out;
}

/** Deterministic interpolator: client renders every customer smoothly along their route. */
export function npcVisual(c: CustomerState, now: number): { x: number; y: number; dir: Dir; moving: boolean; done: boolean } {
  const path = c.path;
  if (!path.length) return { ...SHOP_WAYPOINTS.door, dir: "up", moving: false, done: true };
  if (now <= path[0].at) return { x: path[0].x, y: path[0].y, dir: "up", moving: false, done: false };
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (now <= b.at) {
      const span = Math.max(1, b.at - a.at);
      const k = Math.max(0, Math.min(1, (now - a.at) / span));
      const dx = b.x - a.x, dy = b.y - a.y;
      const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      return { x: a.x + dx * k, y: a.y + dy * k, dir, moving: true, done: false };
    }
  }
  const end = path[path.length - 1];
  const prev = path.length > 1 ? path[path.length - 2] : end;
  const dx = end.x - prev.x, dy = end.y - prev.y;
  const fallbackDir: Dir = c.phase === "at_register" ? "up" : c.phase === "browsing" ? "left" : c.phase === "happy_leaving" ? "down" : "down";
  const dir: Dir = c.phase === "at_register" ? "up" : c.phase === "browsing" ? (Math.abs(dx) > Math.abs(dy) && dx < 0 ? "left" : "up") : Math.hypot(dx, dy) > 2 ? (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up") : fallbackDir;
  return { x: end.x, y: end.y, dir, moving: false, done: true };
}

function pickFreeSlot(customers: readonly CustomerState[], phase: "waiting" | "at_register"): number {
  const taken = new Set(customers.filter((c) => c.phase === phase).map((c) => c.slot));
  const limit = phase === "waiting" ? SHOP_WAYPOINTS.wait.length : SHOP_WAYPOINTS.register.length;
  for (let i = 0; i < limit; i++) if (!taken.has(i)) return i;
  return 0;
}

/** Deterministic PRNG helper for repeatable orders. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

export function spawnCustomer(state: BookshopState, now: number): CustomerState {
  const seq = state.nextCustomerSeq;
  const activeDefs = new Set(state.customers.map((c) => c.defId));
  const available = CUSTOMERS.filter((d) => !activeDefs.has(d.id));
  const pool = available.length ? available : CUSTOMERS;
  const def = pool[Math.floor(hash(seq * 13 + 7) * pool.length) % pool.length];

  const lv = shopLevel(state.served);
  const twoItems = lv >= 2 && hash(seq * 29 + 3) > (lv >= 4 ? 0.35 : 0.62);
  const firstItem = def.prefs[Math.floor(hash(seq * 17 + 5) * def.prefs.length) % def.prefs.length];
  const items: ItemId[] = [firstItem];
  if (twoItems) {
    const others = ITEMS.map((i) => i.id).filter((id) => id !== firstItem);
    const second = others[Math.floor(hash(seq * 31 + 11) * others.length) % others.length];
    items.push(second);
  }
  const wantWrap = seq === 1 ? true : hash(seq * 19 + 2) > 0.35;
  const total = calcOrderTotal(items, wantWrap);
  const paid = customerPayment(total, seq);
  const browseSpot = ITEM_BY_ID[firstItem].source;
  const browsePt = SHOP_WAYPOINTS.browse[browseSpot];
  const path = buildPath([SHOP_WAYPOINTS.door, SHOP_WAYPOINTS.entry, browsePt], now);

  state.nextCustomerSeq++;
  return {
    id: `c-${seq}`,
    defId: def.id,
    items,
    wantWrap,
    wrapped: false,
    bow: "rose",
    welcomed: false,
    phase: "entering",
    slot: pickFreeSlot(state.customers, "waiting"),
    total,
    paid,
    phaseAt: now,
    path,
    patienceStart: now,
    tipBonus: 0,
    lastLine: def.greeting,
    lastLineAt: now,
  };
}

export function emptyBookshop(now = 0): BookshopState {
  const s: BookshopState = {
    rev: 1,
    open: true,
    cash: 6000, // 6.000 DT starter till — after 1–2 orders you can already buy Fairy String Lights!
    earned: 0,
    served: 0,
    exactStreak: 0,
    bestStreak: 0,
    bestTip: 0,
    upgrades: [],
    customers: [],
    hands: { host: null, guest: null },
    parcels: [],
    nextCustomerSeq: 1,
    nextSpawnAt: now + 4500,
    catPettedAt: 0,
    noteOpened: false,
    lastEvent: null,
    eventSeq: 0,
  };
  if (now > 0) {
    // Frame 1 feels immediately alive: Amira is already entering the bookshop!
    const first = spawnCustomer(s, now - 1600);
    s.customers.push(first);
    s.nextSpawnAt = now + 11000;
  }
  return s;
}

export function readBookshop(raw: unknown, now = Date.now()): BookshopState {
  if (!raw || typeof raw !== "object") return emptyBookshop(now);
  const r = raw as Partial<BookshopState>;
  const base = emptyBookshop(0);
  return {
    ...base,
    ...r,
    upgrades: Array.isArray(r.upgrades) ? r.upgrades.filter((u): u is UpgradeId => u in UPGRADE_BY_ID) : [],
    customers: Array.isArray(r.customers) ? r.customers : [],
    seen: Array.isArray(r.seen) ? r.seen : [],
    parcels: Array.isArray(r.parcels) ? r.parcels : [],
    hands: {
      host: r.hands?.host ?? null,
      guest: r.hands?.guest ?? null,
    },
  };
}

function emit(state: BookshopState, ev: Omit<ShopToast, "seq" | "at">, now: number) {
  state.eventSeq++;
  state.lastEvent = { ...ev, seq: state.eventSeq, at: now };
}

/** Re-aligns register queue spots so the next paying customer steps up neatly to Iheb. */
function compactRegisterQueue(state: BookshopState, now: number) {
  const paying = state.customers
    .filter((c) => c.phase === "at_register")
    .sort((a, b) => a.slot - b.slot || a.phaseAt - b.phaseAt);
  paying.forEach((c, idx) => {
    if (c.slot !== idx) {
      c.slot = idx;
      const target = SHOP_WAYPOINTS.register[Math.min(idx, SHOP_WAYPOINTS.register.length - 1)];
      c.path = buildPath([npcVisual(c, now), target], now);
    }
  });
}

/** Advances customer walk/browse/leave timers deterministically. Returns true if state changed. */
export function tickBookshop(state: BookshopState, now: number): boolean {
  let changed = false;

  // Remove customers who finished walking out the door
  const beforeLen = state.customers.length;
  state.customers = state.customers.filter((c) => {
    if (c.phase !== "happy_leaving") return true;
    const endAt = c.path.length ? c.path[c.path.length - 1].at : c.phaseAt;
    return now < endAt + 1200;
  });
  if (state.customers.length !== beforeLen) changed = true;

  for (const c of state.customers) {
    const endAt = c.path.length ? c.path[c.path.length - 1].at : c.phaseAt;
    if (c.phase === "entering" && now >= endAt) {
      c.phase = "browsing";
      c.phaseAt = endAt;
      changed = true;
    }
    if (c.phase === "browsing" && now >= c.phaseAt + 2400) {
      c.phase = "waiting";
      c.phaseAt = now;
      c.slot = pickFreeSlot(state.customers.filter((o) => o.id !== c.id), "waiting");
      const target = SHOP_WAYPOINTS.wait[Math.min(c.slot, SHOP_WAYPOINTS.wait.length - 1)];
      c.path = buildPath([npcVisual(c, now), target], now);
      const def = CUSTOMER_BY_ID[c.defId];
      if (def) {
        c.lastLine = def.greeting;
        c.lastLineAt = now;
      }
      changed = true;
    }
  }

  // Spawn a cozy steady stream when shop is open
  const activeCount = state.customers.filter((c) => c.phase !== "happy_leaving").length;
  if (state.open && activeCount < maxCustomers(state.served) && now >= state.nextSpawnAt) {
    state.customers.push(spawnCustomer(state, now));
    const lv = shopLevel(state.served);
    state.nextSpawnAt = now + Math.max(8500, 14000 - lv * 1200);
    changed = true;
  }

  if (changed) state.rev++;
  return changed;
}

export type BookshopCmd =
  | { type: "toggle_open" }
  | { type: "welcome"; customerId: string }
  | { type: "pick"; item: ItemId }
  | { type: "drop_hand" }
  | { type: "wrap"; bow: BowColor }
  | { type: "serve"; customerId?: string }
  | { type: "checkout"; customerId: string; given: number }
  | { type: "buy_upgrade"; id: UpgradeId }
  | { type: "pet_cat" }
  | { type: "open_note" }
  | { type: "spawn_now" };

export type BookshopCtx = { role: Role; now: number };
export type BookshopOutcome = { ok: true; event: string } | { ok: false; error: string };

/** Matches carried items against a customer's order regardless of order. */
export function bundleMatches(carried: readonly ItemId[], needed: readonly ItemId[]): boolean {
  if (carried.length !== needed.length) return false;
  const a = [...carried].sort();
  const b = [...needed].sort();
  return a.every((v, i) => v === b[i]);
}

/** Finds the best waiting/browsing customer whose order matches what's in the player's hands. */
export function findMatchingCustomer(state: BookshopState, hand: CarriedBundle | null): CustomerState | null {
  if (!hand || !hand.items.length) return null;
  return (
    state.customers.find(
      (c) =>
        (c.phase === "waiting" || c.phase === "browsing" || c.phase === "entering") &&
        bundleMatches(hand.items, c.items),
    ) ?? null
  );
}

export function applyBookshop(state: BookshopState, cmd: BookshopCmd, ctx: BookshopCtx): BookshopOutcome {
  tickBookshop(state, ctx.now);
  const { role, now } = ctx;

  switch (cmd.type) {
    case "toggle_open": {
      state.open = !state.open;
      if (state.open) state.nextSpawnAt = Math.min(state.nextSpawnAt, now + 1500);
      emit(state, { kind: "open", by: role, text: state.open ? "OPEN" : "REST" }, now);
      state.rev++;
      return { ok: true, event: "open" };
    }

    case "spawn_now": {
      const active = state.customers.filter((c) => c.phase !== "happy_leaving").length;
      if (active >= 4) return { ok: false, error: "full" };
      state.open = true;
      const c = spawnCustomer(state, now);
      state.customers.push(c);
      state.nextSpawnAt = now + 12000;
      emit(state, { kind: "welcome", by: role, text: CUSTOMER_BY_ID[c.defId]?.name ?? "", customerId: c.id }, now);
      state.rev++;
      return { ok: true, event: "spawn" };
    }

    case "welcome": {
      const c = state.customers.find((x) => x.id === cmd.customerId);
      if (!c || c.phase === "happy_leaving") return { ok: false, error: "missing" };
      if (!c.welcomed) {
        c.welcomed = true;
        c.tipBonus += 1000;
      }
      const def = CUSTOMER_BY_ID[c.defId];
      c.lastLine = c.wantWrap && def ? def.wrapLine : def?.greeting ?? null;
      c.lastLineAt = now;
      emit(state, { kind: "welcome", by: role, text: def?.name ?? "", customerId: c.id }, now);
      state.rev++;
      return { ok: true, event: "welcome" };
    }

    case "pick": {
      if (!(cmd.item in ITEM_BY_ID)) return { ok: false, error: "invalid" };
      const hand = state.hands[role];
      if (hand && hand.items.length >= 2) return { ok: false, error: "hands_full" };
      if (hand?.wrapped) return { ok: false, error: "already_wrapped" };
      state.hands[role] = {
        items: [...(hand?.items ?? []), cmd.item],
        wrapped: false,
        bow: hand?.bow ?? "rose",
      };
      emit(state, { kind: "pick", by: role, text: ITEM_BY_ID[cmd.item].tn, item: cmd.item }, now);
      state.rev++;
      return { ok: true, event: "pick" };
    }

    case "drop_hand": {
      state.hands[role] = null;
      state.rev++;
      return { ok: true, event: "drop_hand" };
    }

    case "wrap": {
      const hand = state.hands[role];
      if (!hand || !hand.items.length) return { ok: false, error: "empty_hand" };
      const bow: BowColor = cmd.bow === "gold" || cmd.bow === "blue" ? cmd.bow : "rose";
      state.hands[role] = { ...hand, wrapped: true, bow };
      emit(state, { kind: "wrap", by: role, text: bow }, now);
      state.rev++;
      return { ok: true, event: "wrap" };
    }

    case "serve": {
      const hand = state.hands[role];
      if (!hand || !hand.items.length) return { ok: false, error: "empty_hand" };
      const target = cmd.customerId
        ? state.customers.find((c) => c.id === cmd.customerId && c.phase !== "at_register" && c.phase !== "happy_leaving")
        : findMatchingCustomer(state, hand);
      if (!target || !bundleMatches(hand.items, target.items)) return { ok: false, error: "mismatch" };

      target.wrapped = hand.wrapped;
      target.bow = hand.bow;
      target.welcomed = true;
      target.phase = "at_register";
      target.phaseAt = now;
      target.slot = pickFreeSlot(state.customers.filter((o) => o.id !== target.id), "at_register");
      const regSpot = SHOP_WAYPOINTS.register[Math.min(target.slot, SHOP_WAYPOINTS.register.length - 1)];
      target.path = buildPath([npcVisual(target, now), regSpot], now);
      const def = CUSTOMER_BY_ID[target.defId];
      if (def) {
        target.lastLine = def.payLine;
        target.lastLineAt = now;
      }
      if (hand.wrapped) target.tipBonus += WRAP_BONUS_TIP;

      // Place visual parcel right onto the marble counter drop-off pad for Iheb!
      state.parcels.push({
        customerId: target.id,
        items: [...hand.items],
        wrapped: hand.wrapped,
        bow: hand.bow,
        placedAt: now,
        placedBy: role,
      });
      state.hands[role] = null;
      emit(state, { kind: "drop", by: role, text: def?.name ?? "", customerId: target.id }, now);
      state.rev++;
      return { ok: true, event: "drop" };
    }

    case "checkout": {
      const c = state.customers.find((x) => x.id === cmd.customerId && x.phase === "at_register");
      if (!c) return { ok: false, error: "missing" };
      if (!atCounter(c, now)) return { ok: false, error: "walking" };
      const given = Math.round(Number(cmd.given) || 0);
      const expected = Math.max(0, c.paid - c.total);
      const diff = Math.abs(given - expected);
      const exact = diff === 0;
      const close = diff <= 1000;

      const prevLevel = shopLevel(state.served);
      const baseTip = exact ? 2000 : close ? 500 : 0;
      const catBoost = now - state.catPettedAt < 90_000 ? 500 : 0;
      const mult = tipMultiplier(state.upgrades);
      const tip = Math.round(((baseTip + c.tipBonus + catBoost) * mult) / 100) * 100;
      const totalEarned = c.total + tip;

      state.cash += totalEarned;
      state.earned += totalEarned;
      state.served += 1;
      if (exact) {
        state.exactStreak += 1;
        state.bestStreak = Math.max(state.bestStreak, state.exactStreak);
      } else {
        state.exactStreak = 0;
      }
      state.bestTip = Math.max(state.bestTip, tip);

      // Remove parcel from counter drop-off pad
      state.parcels = state.parcels.filter((p) => p.customerId !== c.id);

      // Customer walks out happily with their wrapped parcel!
      const def = CUSTOMER_BY_ID[c.defId];
      c.phase = "happy_leaving";
      c.phaseAt = now;
      c.lastLine = def ? (exact ? def.exactLine : def.closeLine) : null;
      c.lastLineAt = now;
      c.path = buildPath([npcVisual(c, now), SHOP_WAYPOINTS.entry, SHOP_WAYPOINTS.door], now);

      compactRegisterQueue(state, now);

      const newLevel = shopLevel(state.served);
      emit(
        state,
        {
          kind: newLevel > prevLevel ? "level" : "cash",
          by: role,
          text: exact ? "exact" : close ? "close" : "done",
          amount: totalEarned,
          customerId: c.id,
        },
        now,
      );
      if (state.open && state.customers.filter((x) => x.phase !== "happy_leaving").length < maxCustomers(state.served)) {
        state.nextSpawnAt = Math.min(state.nextSpawnAt, now + 3800);
      }
      state.rev++;
      return { ok: true, event: exact ? "exact" : "done" };
    }

    case "buy_upgrade": {
      const def = UPGRADE_BY_ID[cmd.id];
      if (!def) return { ok: false, error: "invalid" };
      if (state.upgrades.includes(cmd.id)) return { ok: true, event: "owned" };
      if (state.cash < def.cost) return { ok: false, error: "funds" };
      state.cash -= def.cost;
      state.upgrades.push(cmd.id);
      emit(state, { kind: "upgrade", by: role, text: def.name, amount: def.cost }, now);
      state.rev++;
      return { ok: true, event: "upgrade" };
    }

    case "pet_cat": {
      state.catPettedAt = now;
      emit(state, { kind: "cat", by: role, text: "Biscuit" }, now);
      state.rev++;
      return { ok: true, event: "cat" };
    }

    case "open_note": {
      state.noteOpened = true;
      emit(state, { kind: "note", by: role, text: "Maram" }, now);
      state.rev++;
      return { ok: true, event: "note" };
    }
  }
}

export type BookshopView = BookshopState;

const SEEN_MAX = 40;
/**
 * One press, one effect. The client gives every press its own id and reuses it when it retries,
 * so two intentional picks are two ids, while a re-delivered request is recognised and ignored.
 */
export function applyBookshopOnce(state: BookshopState, cmd: BookshopCmd, cmdId: string | null, ctx: BookshopCtx): BookshopOutcome {
  const key = cmdId ? `${ctx.role}:${cmdId}` : null;
  if (key && state.seen?.includes(key)) return { ok: true, event: "duplicate" };
  const out = applyBookshop(state, cmd, ctx);
  if (out.ok && key) state.seen = [...(state.seen ?? []), key].slice(-SEEN_MAX);
  return out;
}

/** The station a command has to be sent from. Commands not listed work anywhere in the shop. */
export function stationFor(cmd: BookshopCmd): BookshopSpotId | null {
  switch (cmd.type) {
    case "pick": return ITEM_BY_ID[cmd.item]?.source ?? null;
    case "wrap": return "wrap-desk";
    case "serve": return "register-drop";
    case "checkout": return "register";
    case "buy_upgrade": return "upgrades";
    case "pet_cat": return "shop-cat";
    default: return null;
  }
}
/** Generous on purpose: a step of network lag must never refuse somebody standing at the counter. */
export function atStation(cmd: BookshopCmd, at: Point): boolean {
  const id = stationFor(cmd);
  if (!id) return true;
  const spot = SHOP_SPOTS.find((s) => s.id === id);
  return !spot || Math.hypot(at.x - spot.x, at.y - spot.y) <= spot.r + 28;
}

export function viewBookshop(state: BookshopState): BookshopView {
  const { seen: _seen, ...rest } = state;
  return {
    ...rest,
    upgrades: [...state.upgrades],
    customers: state.customers.map((c) => ({ ...c, items: [...c.items], path: [...c.path] })),
    parcels: state.parcels.map((p) => ({ ...p, items: [...p.items] })),
    hands: {
      host: state.hands.host ? { ...state.hands.host, items: [...state.hands.host.items] } : null,
      guest: state.hands.guest ? { ...state.hands.guest, items: [...state.hands.guest.items] } : null,
    },
  };
}

/**
 * Cozy AI partner goal planner for solo demo mode (never used in two-player Duo or real multiplayer!).
 * Gives both Maram and Iheb authentic, visible in-world shopkeeper behavior.
 */
export function aiBookshopGoal(
  state: BookshopState,
  role: Role,
  now: number,
): { target: Point; dir: Dir; action?: BookshopCmd } | null {
  const hand = state.hands[role];

  if (role === "host") {
    // AI Iheb: walks behind the brass register and rings up paying customers with exact change!
    const paying = state.customers
      .filter((c) => c.phase === "at_register")
      .sort((a, b) => a.slot - b.slot || a.phaseAt - b.phaseAt)[0];
    const regSpot = { x: SHOP_WAYPOINTS.register[0].x, y: 80 };
    if (paying) {
      const waitLongEnough = now - paying.phaseAt > 3600;
      const expected = Math.max(0, paying.paid - paying.total);
      return {
        target: regSpot,
        dir: "down",
        action: waitLongEnough ? { type: "checkout", customerId: paying.id, given: expected } : undefined,
      };
    }
    // Gentle idle patrol behind the register
    return { target: regSpot, dir: "down" };
  }

  // AI Maram (when player plays as Iheb): welcomes, fetches items from shelves, wraps at desk, drops parcel!
  if (hand && hand.items.length) {
    const match = findMatchingCustomer(state, hand);
    if (match) {
      if (hand.items.length < match.items.length) {
        const missing = match.items.find((id) => !hand.items.includes(id)) ?? match.items[0];
        const pt = SHOP_WAYPOINTS.browse[ITEM_BY_ID[missing].source];
        return { target: pt, dir: "left", action: { type: "pick", item: missing } };
      }
      if (match.wantWrap && !hand.wrapped) {
        return { target: { x: SHOP_WAYPOINTS.browse.stationery.x + 42, y: 150 }, dir: "up", action: { type: "wrap", bow: "rose" } };
      }
      return { target: { x: SHOP_WAYPOINTS.register[0].x - 42, y: 130 }, dir: "up", action: { type: "serve", customerId: match.id } };
    }
    // Find first customer needing any item
    const nextNeed = state.customers.find((c) => c.phase === "waiting" || c.phase === "browsing");
    if (nextNeed) {
      const missing = nextNeed.items.find((id) => !hand.items.includes(id));
      if (missing && hand.items.length < nextNeed.items.length) {
        return { target: SHOP_WAYPOINTS.browse[ITEM_BY_ID[missing].source], dir: "left", action: { type: "pick", item: missing } };
      }
      if (nextNeed.items.every((id) => hand.items.includes(id)) && hand.items.length === nextNeed.items.length) {
        if (nextNeed.wantWrap && !hand.wrapped) {
          return { target: { x: SHOP_WAYPOINTS.browse.stationery.x + 42, y: 150 }, dir: "up", action: { type: "wrap", bow: "rose" } };
        }
        return { target: { x: SHOP_WAYPOINTS.register[0].x - 42, y: 130 }, dir: "up", action: { type: "serve", customerId: nextNeed.id } };
      }
    }
    return { target: { x: SHOP_WAYPOINTS.wait[0].x, y: SHOP_WAYPOINTS.wait[0].y - 10 }, dir: "up", action: { type: "drop_hand" } };
  }

  // Empty hands: greet a waiting customer, then start fetching their order
  const waiting = state.customers.find((c) => c.phase === "waiting" && !c.welcomed);
  if (waiting) {
    const p = SHOP_WAYPOINTS.wait[Math.min(waiting.slot, SHOP_WAYPOINTS.wait.length - 1)];
    return { target: { x: p.x - 16, y: p.y }, dir: "right", action: { type: "welcome", customerId: waiting.id } };
  }
  const order = state.customers.find((c) => c.phase === "waiting");
  if (order) {
    const first = order.items[0];
    return { target: SHOP_WAYPOINTS.browse[ITEM_BY_ID[first].source], dir: "left", action: { type: "pick", item: first } };
  }
  return { target: { x: SHOP_WAYPOINTS.wait[0].x - 24, y: 156 }, dir: "down" };
}
