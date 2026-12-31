/**
 * M018 shared state: picnic, constellations and the postcard. Pure (no database, no DOM) so the
 * server applies exactly what the unit tests exercise. One small JSON row in world_state.
 */
export type Role = "host" | "guest";
/** Tiny marker `{rev}` read by every sync; the document itself is read only when it has changed. */
export const M018_KEY = "m018";
export const M018_DOC = "m018:doc";

export const FOODS = ["mint-tea", "strawberries", "bambalouni", "lemonade", "dates", "cake"] as const;
export type Food = (typeof FOODS)[number];
export const FOOD_NAMES: Record<Food, string> = { "mint-tea": "Mint tea", strawberries: "Strawberries", bambalouni: "Bambalouni", lemonade: "Lemonade", dates: "Dates", cake: "Little cake" };

export type Constellation = { id: string; name: string; hint: string; stars: readonly (readonly [number, number])[] };
/** Coordinates are percentages of the sky. Stars are traced in order. */
export const CONSTELLATIONS: readonly Constellation[] = [
  { id: "jasmine", name: "The Jasmine", hint: "Five small petals", stars: [[50, 14], [62, 40], [86, 44], [64, 58], [70, 82], [50, 66], [30, 82], [36, 58], [14, 44], [38, 40]] },
  { id: "lantern", name: "The Lantern", hint: "It lights the way home", stars: [[50, 10], [50, 24], [68, 34], [72, 62], [60, 80], [40, 80], [28, 62], [32, 34]] },
  { id: "cat", name: "The Sleepy Cat", hint: "Curled up above the pier", stars: [[22, 34], [28, 14], [40, 30], [56, 30], [66, 14], [74, 36], [68, 60], [86, 78], [52, 80], [30, 62]] },
  { id: "two", name: "Two Side by Side", hint: "Neither one finishes it alone", stars: [[30, 24], [20, 38], [30, 52], [42, 38], [30, 52], [30, 82], [50, 62], [70, 82], [70, 52], [58, 38], [70, 24], [80, 38]] },
];

export const CARD_W = 24, CARD_H = 16, CARD_CELLS = CARD_W * CARD_H;
export const PALETTE = ["#2a2140", "#fff6e8", "#e8607a", "#ffb0c4", "#ffd36b", "#62b86a", "#4f8fd6", "#8a5a3a"] as const;
export const WALL_MAX = 4;
export const PICNIC_REACH = 56;

export type Picnic = { id: string; x: number; y: number; by: Role; at: number; food: Partial<Record<Role, Food>>; shared: number | null };
export type Card = { cells: string; owners: string; signed: Partial<Record<Role, boolean>> };
export type State = {
  v: 1; rev: number;
  picnic: Picnic | null; picnics: number;
  sky: { index: number; lit: number; last: Role | null; done: string[] };
  card: Card; wall: { cells: string; at: number }[];
  seen: string[];
};

export type Cmd =
  | { type: "picnic.place"; id: string }
  | { type: "picnic.food"; id: string; food: Food }
  | { type: "picnic.pack"; id: string }
  | { type: "sky.star"; id: string; star: number; index: number }
  | { type: "card.paint"; id: string; cells: [number, number][] }
  | { type: "card.erase"; id: string }
  | { type: "card.sign"; id: string };

export type Place = { online: boolean; zone: string; x: number; y: number };
export type Ctx = { now: number; me: Place; partner: Place; walkable: (x: number, y: number) => boolean };
export type ErrorCode = "bad" | "far" | "place" | "turn" | "taken" | "none" | "empty";

const blank = () => ".".repeat(CARD_CELLS);
export const emptyCard = (): Card => ({ cells: blank(), owners: blank(), signed: {} });
export const emptyState = (): State => ({ v: 1, rev: 0, picnic: null, picnics: 0, sky: { index: 0, lit: 0, last: null, done: [] }, card: emptyCard(), wall: [], seen: [] });

/** Stored JSON is never trusted: anything malformed falls back to an empty part. */
export function readState(raw: unknown): State {
  const v = raw as Partial<State> | null;
  if (!v || v.v !== 1) return emptyState();
  const base = emptyState();
  const ok = (s: unknown): s is string => typeof s === "string" && s.length === CARD_CELLS;
  return {
    v: 1, rev: Number(v.rev) || 0,
    picnic: v.picnic && Number.isFinite(v.picnic.x) && Number.isFinite(v.picnic.y) ? { ...v.picnic, food: v.picnic.food ?? {} } : null,
    picnics: Number(v.picnics) || 0,
    sky: v.sky && Array.isArray(v.sky.done) ? v.sky : base.sky,
    card: v.card && ok(v.card.cells) && ok(v.card.owners) ? { ...v.card, signed: v.card.signed ?? {} } : base.card,
    wall: Array.isArray(v.wall) ? v.wall.filter((w) => ok(w?.cells)).slice(-WALL_MAX) : [],
    seen: Array.isArray(v.seen) ? v.seen.slice(-24) : [],
  };
}

export const SKY_ZONES = ["hill", "pier", "vista"];
/** Outdoor zone ids (and the open island between them) where a blanket can go. */
export const indoors = (zone: string) => ["cafe-in", "home-in", "cinema-in", "gallery", "vista"].includes(zone);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export type Out = { ok: true; state: State; event: string } | { ok: false; code: ErrorCode };

export function apply(prev: State, cmd: Cmd, me: Role, ctx: Ctx): Out {
  const no = (code: ErrorCode): Out => ({ ok: false, code });
  if (typeof cmd?.id !== "string" || !/^[\w-]{6,40}$/.test(cmd.id)) return no("bad");
  const key = `${me}:${cmd.id}`;
  if (prev.seen.includes(key)) return { ok: true, state: prev, event: "duplicate" };
  const s: State = structuredClone(prev);
  const other: Role = me === "host" ? "guest" : "host";
  const done = (event: string): Out => {
    s.rev = prev.rev + 1;
    s.seen = [...s.seen, key].slice(-24);
    return { ok: true, state: s, event };
  };
  switch (cmd.type) {
    case "picnic.place": {
      if (!ctx.me.online || indoors(ctx.me.zone) || !ctx.walkable(ctx.me.x, ctx.me.y)) return no("place");
      if (s.picnic) return no("taken");
      s.picnic = { id: cmd.id, x: Math.round(ctx.me.x), y: Math.round(ctx.me.y), by: me, at: ctx.now, food: {}, shared: null };
      return done("placed");
    }
    case "picnic.food": {
      const p = s.picnic;
      if (!p) return no("none");
      if (!(FOODS as readonly string[]).includes(cmd.food)) return no("bad");
      if (indoors(ctx.me.zone) || dist(ctx.me, p) > PICNIC_REACH) return no("far");
      p.food[me] = cmd.food;
      // Sharing needs both dishes and both people really there.
      if (!p.shared && p.food[other] && ctx.partner.online && !indoors(ctx.partner.zone) && dist(ctx.partner, p) <= PICNIC_REACH) {
        p.shared = ctx.now; s.picnics++;
        return done("shared");
      }
      return done("food");
    }
    case "picnic.pack":
      if (!s.picnic) return no("none");
      if (indoors(ctx.me.zone) || dist(ctx.me, s.picnic) > PICNIC_REACH) return no("far");
      s.picnic = null;
      return done("packed");
    case "sky.star": {
      if (!SKY_ZONES.includes(ctx.me.zone)) return no("place");
      const c = CONSTELLATIONS[s.sky.index % CONSTELLATIONS.length];
      if (cmd.index !== s.sky.index || cmd.star !== s.sky.lit) return no("turn");
      // Taking turns: the next star waits for the other one, today or next time.
      if (s.sky.last === me) return no("turn");
      s.sky.last = me;
      s.sky.lit++;
      if (s.sky.lit < c.stars.length) return done("star");
      if (!s.sky.done.includes(c.id)) s.sky.done.push(c.id);
      s.sky = { index: s.sky.index + 1, lit: 0, last: me, done: s.sky.done };
      return done("constellation");
    }
    case "card.paint": {
      if (ctx.me.zone !== "home-in") return no("place");
      if (!Array.isArray(cmd.cells) || !cmd.cells.length || cmd.cells.length > CARD_CELLS) return no("bad");
      const cells = s.card.cells.split(""), owners = s.card.owners.split(""), mine = me[0];
      let changed = 0;
      for (const item of cmd.cells) {
        const [i, c] = Array.isArray(item) ? item : [-1, -1];
        if (!Number.isInteger(i) || i < 0 || i >= CARD_CELLS || !Number.isInteger(c) || c < -1 || c >= PALETTE.length) return no("bad");
        // Nobody paints over, or rubs out, what the other one drew.
        if (owners[i] !== "." && owners[i] !== mine) continue;
        cells[i] = c < 0 ? "." : String(c);
        owners[i] = c < 0 ? "." : mine;
        changed++;
      }
      if (!changed) return no("taken");
      s.card = { cells: cells.join(""), owners: owners.join(""), signed: {} };
      return done("painted");
    }
    case "card.erase": {
      if (ctx.me.zone !== "home-in") return no("place");
      const mine = me[0];
      if (!s.card.owners.includes(mine)) return no("empty");
      s.card = {
        cells: [...s.card.cells].map((c, i) => (s.card.owners[i] === mine ? "." : c)).join(""),
        owners: [...s.card.owners].map((o) => (o === mine ? "." : o)).join(""),
        signed: {},
      };
      return done("erased");
    }
    case "card.sign": {
      if (ctx.me.zone !== "home-in") return no("place");
      if (!s.card.owners.includes(me[0])) return no("empty");
      s.card.signed[me] = true;
      if (!s.card.signed[other]) return done("signed");
      s.wall = [...s.wall, { cells: s.card.cells, at: ctx.now }].slice(-WALL_MAX);
      s.card = emptyCard();
      return done("hung");
    }
    default:
      return no("bad");
  }
}
