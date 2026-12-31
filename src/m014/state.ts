/**
 * M014 "A Night Made For Maram": pure rules shared by the server route, the in-memory rehearsal and
 * the tests. No database, no DOM. Story text never lives here (see content.ts, server side only).
 * Every command is idempotent: a retry, a second tab or a reconnect can never duplicate anything.
 */
export type Role = "host" | "guest";

export const FLOWER_IDS = ["arrived", "coffee", "pizza", "bookshop", "study", "film", "rose"] as const;
export const STAR_IDS = ["care", "brave", "laugh", "night", "together", "quiet", "next"] as const;
export const GIFT_IDS = ["teddy", "bouquet", "butterfly", "crown", "frame", "letter", "key"] as const;
export const CAPSULE_IDS = ["newyear", "valentine", "anniversary", "birthday", "yearend"] as const;
export type FlowerId = (typeof FLOWER_IDS)[number];
export type StarId = (typeof STAR_IDS)[number];
export type GiftId = (typeof GIFT_IDS)[number];
export type CapsuleId = (typeof CAPSULE_IDS)[number];

/** World pixels. Flowers are in the secret garden; gifts wait at places that already matter. */
export const FLOWER_AT: Record<FlowerId, { x: number; y: number }> = {
  arrived: { x: 184, y: 208 }, coffee: { x: 72, y: 176 }, pizza: { x: 72, y: 136 }, film: { x: 176, y: 96 },
  study: { x: 264, y: 176 }, bookshop: { x: 288, y: 120 }, rose: { x: 200, y: 62 },
};
export const GIFT_AT: Record<GiftId, { x: number; y: number }> = {
  teddy: { x: 424, y: 672 }, bouquet: { x: 264, y: 408 }, butterfly: { x: 680, y: 408 }, crown: { x: 200, y: 504 },
  frame: { x: 728, y: 186 }, letter: { x: 776, y: 512 }, key: { x: 536, y: 136 },
};
export const SUMMIT = { x: 480, y: 56 } as const;
export const BOAT = { x: 792, y: 592 } as const;

export type Progress = {
  letterAt: number | null;
  flowers: Partial<Record<FlowerId, number>>;
  stars: Partial<Record<StarId, number>>;
  gifts: Partial<Record<GiftId, number>>;
  companion: boolean;
  crown: boolean;
  guide: boolean;
  /** Heartbeat while the island view is open; only ever a real visit. */
  island: { at: number; spot: Spot } | null;
  wish: string;
};
export const SPOTS = ["shore", "table", "swing", "dance", "mailbox"] as const;
export type Spot = (typeof SPOTS)[number];
export const ISLAND_FRESH_MS = 25_000;

export type Words = {
  flowers?: Partial<Record<FlowerId, string>>;
  stars?: Partial<Record<StarId, string>>;
  motif?: string;
  letter?: string;
  capsule?: Partial<Record<CapsuleId, string>>;
  /** "MM-DD" in 2027, only ever typed by the owner. */
  dates?: { anniversary?: string; birthday?: string };
};

export const emptyProgress = (): Progress => ({ letterAt: null, flowers: {}, stars: {}, gifts: {}, companion: false, crown: false, guide: true, island: null, wish: "" });
export const readProgress = (v: unknown): Progress => ({ ...emptyProgress(), ...(v && typeof v === "object" ? (v as Partial<Progress>) : {}) });

export const count = (o: object) => Object.keys(o).length;
export const roseReady = (p: Progress) => FLOWER_IDS.every((f) => f === "rose" || p.flowers[f]);
export const keyReady = (p: Progress) => GIFT_IDS.every((g) => g === "key" || p.gifts[g]);
/** The key is hers. Once she has turned it, the boat takes either of them. */
export const islandOpen = (me: Progress, mate: Progress) => !!(me.gifts.key || mate.gifts.key);

export type Cmd =
  | { type: "letter-seen" }
  | { type: "flower"; id: FlowerId }
  | { type: "star"; id: StarId }
  | { type: "gift"; id: GiftId }
  | { type: "toggle"; what: "companion" | "crown" | "guide"; on: boolean }
  | { type: "island"; spot: Spot }
  | { type: "leave-island" }
  | { type: "wish"; text: string };
export type ErrorCode = "locked" | "bad" | "early" | "herOnly";
export type Outcome = { ok: true; state: Progress; changed: boolean } | { ok: false; code: ErrorCode };

const one = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

export function apply(p: Progress, raw: unknown, ctx: { role: Role; now: number; eligible: boolean; mate: Progress }): Outcome {
  const cmd = raw as Cmd;
  if (!ctx.eligible) return { ok: false, code: "locked" };
  const done = (state: Progress): Outcome => ({ ok: true, state, changed: state !== p });
  switch (cmd?.type) {
    case "letter-seen":
      return done(p.letterAt ? p : { ...p, letterAt: ctx.now });
    case "flower":
      if (!one(FLOWER_IDS, cmd.id)) break;
      if (p.flowers[cmd.id]) return done(p);
      if (cmd.id === "rose" && !roseReady(p)) return { ok: false, code: "early" };
      return done({ ...p, flowers: { ...p.flowers, [cmd.id]: ctx.now } });
    case "star":
      if (!one(STAR_IDS, cmd.id)) break;
      return done(p.stars[cmd.id] ? p : { ...p, stars: { ...p.stars, [cmd.id]: ctx.now } });
    case "gift":
      if (!one(GIFT_IDS, cmd.id)) break;
      if (ctx.role !== "guest") return { ok: false, code: "herOnly" };
      if (p.gifts[cmd.id]) return done(p);
      if (cmd.id === "key" && !keyReady(p)) return { ok: false, code: "early" };
      return done({ ...p, gifts: { ...p.gifts, [cmd.id]: ctx.now } });
    case "toggle": {
      if (!one(["companion", "crown", "guide"] as const, cmd.what) || typeof cmd.on !== "boolean") break;
      // Nothing is worn or follows before its gift has been opened.
      if (cmd.on && cmd.what === "companion" && !p.gifts.butterfly) return { ok: false, code: "early" };
      if (cmd.on && cmd.what === "crown" && !p.gifts.crown) return { ok: false, code: "early" };
      return done(p[cmd.what] === cmd.on ? p : { ...p, [cmd.what]: cmd.on });
    }
    case "island":
      if (!one(SPOTS, cmd.spot)) break;
      if (!islandOpen(p, ctx.mate)) return { ok: false, code: "early" };
      return done({ ...p, island: { at: ctx.now, spot: cmd.spot } });
    case "leave-island":
      return done(p.island ? { ...p, island: null } : p);
    case "wish": {
      const text = typeof cmd.text === "string" ? cmd.text.trim().slice(0, 300) : "";
      return done(!text || text === p.wish ? p : { ...p, wish: text });
    }
  }
  return { ok: false, code: "bad" };
}

/**
 * The fireworks and the letter come first: nothing new shows in the world until she has closed the
 * letter. Somebody who never goes up the hill is not locked out: a quarter of an hour later it all
 * appears anyway.
 */
export const REVEAL_FALLBACK_MS = 15 * 60_000;
export const revealed = (v: { open: boolean; eventAt: number | null; me: Progress | null } | null, now: number) =>
  !!v?.open && !!v.me && (!!v.me.letterAt || (v.eventAt !== null && now - v.eventAt > REVEAL_FALLBACK_MS));

/** Midnight in Tunis on a day of 2027 (UTC+1 all year). Returns null for anything but a real date. */
export function tunisMidnight(monthDay: string | undefined): number | null {
  if (!monthDay || !/^\d\d-\d\d$/.test(monthDay)) return null;
  const at = Date.parse(`2027-${monthDay}T00:00:00+01:00`);
  if (Number.isNaN(at)) return null;
  return new Date(at + 3_600_000).toISOString().slice(5, 10) === monthDay ? at : null;
}
export const capsuleDates = (w: Words): Record<CapsuleId, number | null> => ({
  newyear: tunisMidnight("01-01"), valentine: tunisMidnight("02-14"),
  anniversary: tunisMidnight(w.dates?.anniversary), birthday: tunisMidnight(w.dates?.birthday),
  yearend: tunisMidnight("12-31"),
});

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
/** Whatever the owner sends, only known fields of bounded length are kept. */
export function cleanWords(raw: unknown): Words {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = <K extends string>(ids: readonly K[], v: unknown, n: number) => {
    const out: Partial<Record<K, string>> = {};
    for (const id of ids) { const t = clip((v as Record<string, unknown> | undefined)?.[id], n); if (t) out[id] = t; }
    return out;
  };
  const dates = (r.dates ?? {}) as Record<string, unknown>;
  const date = (v: unknown) => (tunisMidnight(clip(v, 5)) === null ? undefined : clip(v, 5));
  return {
    flowers: pick(FLOWER_IDS, r.flowers, 200), stars: pick(STAR_IDS, r.stars, 200),
    motif: clip(r.motif, 200), letter: clip(r.letter, 2000), capsule: pick(CAPSULE_IDS, r.capsule, 2000),
    dates: { anniversary: date(dates.anniversary), birthday: date(dates.birthday) },
  };
}
