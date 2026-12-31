/**
 * M012 rules. Pure: no database, no DOM, no clock of its own. The server applies these inside a
 * row lock; tests apply them directly. One small shared document, never private note text or photos.
 */
export type Role = "host" | "guest";
export const mate = (r: Role): Role => (r === "host" ? "guest" : "host");

export const LIVE_KEY = "m012:live";
export const NOTE_PREFIX = "m012:note:";
export const PHOTO_PREFIX = "m012:photo:";

/** Where things are, in world pixels. Shared by the server's proximity check and the scene. */
export const FLOWER = { x: 128, y: 200 } as const;
export const FLOWER_NEAR = 46;
export const HOME_TABLE = { x: 3200 + 218, y: 140, standX: 3200 + 218, standY: 166 } as const;
export const DESK = { x: 1024 + 328, y: 184 } as const;

export type GiftKind = "coffee" | "pizza" | "note";
export type Gift = {
  id: string; from: Role; kind: GiftKind; at: number; noted: boolean;
  /** Both were standing in the same room when it was served. */
  together: boolean;
  collected: number | null; thanked: number | null;
};
export type Study = { at: number; minutes: number; kind: "focus" | "break"; id?: string };
/** One invitation, one authoritative start, one automatic break; no timer tick writes. */
export type SharedStudy = {
  id: string; by: Role; invitedAt: number; minutes: 25 | 45;
  start: number | null; cancelled: boolean;
};
export const STUDY_BREAK_MIN = 5;
export const sharedStudyPending = (s: SharedStudy | null | undefined, now: number) =>
  !!s && !s.cancelled && s.start === null && now - s.invitedAt < READY_TTL;
export function sharedStudyPhase(s: SharedStudy | null | undefined, now: number) {
  if (!s || s.cancelled || s.start === null) return null;
  const focusEnd = s.start + s.minutes * 60_000;
  const end = focusEnd + STUDY_BREAK_MIN * 60_000;
  if (now < focusEnd) return { kind: "focus" as const, end: focusEnd, duration: s.minutes * 60_000 };
  if (now < end) return { kind: "break" as const, end, duration: STUDY_BREAK_MIN * 60_000 };
  return null;
}
export const MEMORY_IDS = [
  "lanterns", "tree", "new-year", "castle", "shop-sale", "coffee", "pizza", "dance", "film",
  "photo", "flower", "sunrise", "sunrise-solo", "care", "study",
] as const;
export type MemoryId = (typeof MEMORY_IDS)[number];
/** `shared`: both people actually took part. `backfill`: dated from evidence older than M012. */
export type Memory = { id: MemoryId; at: number; shared: boolean; backfill?: boolean; by?: Role };

export type Live = {
  v: 1; rev: number;
  /** When M012 first ran here: "first" events are only counted from this moment. */
  since: number;
  flower: { id: number; at: number; by: Role } | null;
  sunrise: { ready: Partial<Record<Role, number>>; start: number | null };
  gifts: Gift[];
  study: Record<Role, Study | null>;
  sharedStudy: SharedStudy | null;
  memories: Memory[];
  seen: Partial<Record<Role, number>>;
  arrived: Partial<Record<Role, number>>;
};

export const emptyLive = (now: number): Live => ({
  v: 1, rev: 0, since: now, flower: null, sunrise: { ready: {}, start: null }, gifts: [],
  study: { host: null, guest: null }, sharedStudy: null, memories: [], seen: {}, arrived: {},
});
export function readLive(value: unknown, now: number): Live {
  const v = value as Partial<Live> | null | undefined;
  return v && typeof v === "object" && v.v === 1 ? { ...emptyLive(now), ...v } : emptyLive(now);
}

export const MAX_WAITING = 3;
export const MAX_GIFTS = 12;
export const NOTE_MAX = 160;
export const FLOWER_MS = 16_000;
export const FLOWER_COOLDOWN = 30_000;
export const SUNRISE_MS = 42_000;
export const READY_TTL = 90_000;
export const AWAY_MS = 4 * 60 * 60_000;

export type Place = { online: boolean; zone: string; x: number; y: number };
export type Ctx = {
  now: number;
  me: Place;
  partner: Place;
  /** Server-confirmed: the New Year has really arrived. */
  eligible: boolean;
};
export type Cmd =
  | { type: "flower" }
  | { type: "sunrise-ready" }
  | { type: "sunrise-cancel" }
  | { type: "sunrise-solo" }
  | { type: "gift"; id: string; kind: GiftKind; noted: boolean }
  | { type: "collect"; id: string }
  | { type: "thank"; id: string }
  | { type: "study"; minutes: number; kind: "focus" | "break"; id?: string }
  | { type: "study-invite"; id: string; minutes: number }
  | { type: "study-join"; id: string }
  | { type: "study-end"; id: string }
  | { type: "study-stop" }
  | { type: "arrive" }
  | { type: "photo-taken" };

export type ErrorCode = "far" | "full" | "locked" | "missing" | "notyours" | "place" | "bad" | "alone" | "busy";
export type Outcome =
  | { ok: true; state: Live; event: "done" | "duplicate" | "waiting" | "started"; removed: string[]; awayMs?: number | null }
  | { ok: false; code: ErrorCode };

export const has = (s: Live, id: MemoryId) => s.memories.some((m) => m.id === id);
/** First time only; asking again is harmless. */
export function remember(s: Live, id: MemoryId, at: number, shared: boolean, extra: Partial<Memory> = {}): boolean {
  if (has(s, id)) return false;
  s.memories.push({ id, at, shared, ...extra });
  return true;
}

const near = (p: Place, at: { x: number; y: number }, r: number) => Math.hypot(p.x - at.x, p.y - at.y) <= r;
const present = (p: Place, zone: string) => p.online && p.zone === zone;

/** Old, thanked or long-collected gifts leave the table. Unopened ones never do. */
export function prune(s: Live, now: number): string[] {
  const gone = s.gifts.filter((g) => (g.thanked !== null && now - g.thanked > 86_400_000) || (g.collected !== null && now - g.collected > 3 * 86_400_000));
  const rest = s.gifts.filter((g) => !gone.includes(g));
  while (rest.length > MAX_GIFTS) {
    const i = rest.findIndex((g) => g.collected !== null);
    if (i < 0) break;
    gone.push(...rest.splice(i, 1));
  }
  s.gifts = rest;
  return gone.map((g) => g.id);
}

export function apply(prev: Live, cmd: Cmd, role: Role, ctx: Ctx): Outcome {
  const s: Live = structuredClone(prev), { now, me, partner } = ctx;
  let removed: string[] = [];
  const done = (event: "done" | "duplicate" | "waiting" | "started" = "done", awayMs?: number | null): Outcome => {
    if (event !== "duplicate") s.rev++;
    return { ok: true, state: event === "duplicate" ? prev : s, event, removed, awayMs };
  };
  const fail = (code: ErrorCode): Outcome => ({ ok: false, code });

  switch (cmd.type) {
    case "flower": {
      if (!near(me, FLOWER, FLOWER_NEAR + 8)) return fail("far");
      if (!partner.online || !near(partner, FLOWER, FLOWER_NEAR + 8)) return fail("alone");
      if (s.flower && now - s.flower.at < FLOWER_COOLDOWN) return done("duplicate");
      s.flower = { id: (s.flower?.id ?? 0) + 1, at: now + 900, by: role };
      remember(s, "flower", now, true);
      return done("started");
    }
    case "sunrise-ready": {
      if (!ctx.eligible) return fail("locked");
      if (!present(me, "vista")) return fail("place");
      if (s.sunrise.start !== null && now < s.sunrise.start + SUNRISE_MS) return done("duplicate");
      const other = s.sunrise.ready[mate(role)];
      if (other !== undefined && now - other < READY_TTL && present(partner, "vista")) {
        s.sunrise = { ready: {}, start: now + 1500 };
        remember(s, "sunrise", now, true);
        return done("started");
      }
      s.sunrise = { ready: { [role]: now }, start: null };
      return done("waiting");
    }
    case "sunrise-cancel": {
      if (s.sunrise.ready[role] === undefined) return done("duplicate");
      delete s.sunrise.ready[role];
      return done();
    }
    case "sunrise-solo": {
      if (!ctx.eligible) return fail("locked");
      if (!present(me, "vista")) return fail("place");
      return remember(s, "sunrise-solo", now, false, { by: role }) ? done() : done("duplicate");
    }
    case "gift": {
      if (!/^[\w-]{8,40}$/.test(cmd.id) || !["coffee", "pizza", "note"].includes(cmd.kind)) return fail("bad");
      if (s.gifts.some((g) => g.id === cmd.id)) return done("duplicate");
      // Food is made in the café; a note can be left at the café, at home, or on the study desk.
      if (cmd.kind === "note" ? !["cafe-in", "home-in", "gallery"].includes(me.zone) : me.zone !== "cafe-in") return fail("place");
      if (cmd.kind === "note" && !cmd.noted) return fail("bad");
      if (s.gifts.filter((g) => g.from === role && g.collected === null).length >= MAX_WAITING) return fail("full");
      const together = partner.online && partner.zone === me.zone;
      s.gifts.push({ id: cmd.id, from: role, kind: cmd.kind, at: now, noted: cmd.noted, together, collected: null, thanked: null });
      removed = prune(s, now);
      return done();
    }
    case "collect": {
      const g = s.gifts.find((x) => x.id === cmd.id);
      if (!g) return fail("missing");
      if (g.from === role) return fail("notyours");
      if (g.collected !== null) return done("duplicate");
      if (me.zone !== "home-in") return fail("place");
      g.collected = now;
      remember(s, "care", now, true);
      return done();
    }
    case "thank": {
      const g = s.gifts.find((x) => x.id === cmd.id);
      if (!g) return fail("missing");
      if (g.from === role || g.collected === null) return fail("notyours");
      if (g.thanked !== null) return done("duplicate");
      g.thanked = now;
      return done();
    }
    case "study-invite": {
      if (!ctx.eligible) return fail("locked");
      if (!present(me, "gallery")) return fail("place");
      if (!present(partner, "gallery")) return fail("alone");
      if (typeof cmd.id !== "string" || !/^[\w-]{8,40}$/.test(cmd.id) || (cmd.minutes !== 25 && cmd.minutes !== 45)) return fail("bad");
      const old = s.sharedStudy;
      if (old?.id === cmd.id) return done("duplicate");
      if (sharedStudyPending(old, now) || sharedStudyPhase(old, now) || studying(s.study.host, now) || studying(s.study.guest, now)) return fail("busy");
      s.sharedStudy = { id: cmd.id, by: role, invitedAt: now, minutes: cmd.minutes, start: null, cancelled: false };
      return done("waiting");
    }
    case "study-join": {
      if (!ctx.eligible) return fail("locked");
      const pending = s.sharedStudy;
      if (!pending || pending.id !== cmd.id || pending.cancelled) return fail("missing");
      if (pending.by === role) return fail("notyours");
      if (pending.start !== null) return done("duplicate");
      if (!sharedStudyPending(pending, now)) return fail("missing");
      if (!present(me, "gallery") || !present(partner, "gallery")) return fail("place");
      if (studying(s.study.host, now) || studying(s.study.guest, now)) return fail("busy");
      pending.start = now;
      remember(s, "study", now, true);
      return done("started");
    }
    case "study-end": {
      const current = s.sharedStudy;
      if (!current || current.id !== cmd.id || current.cancelled) return done("duplicate");
      if (!sharedStudyPending(current, now) && !sharedStudyPhase(current, now)) return done("duplicate");
      current.cancelled = true;
      return done();
    }
    case "study": {
      if (!ctx.eligible) return fail("locked");
      if (!Number.isInteger(cmd.minutes) || cmd.minutes < 1 || cmd.minutes > 90 || (cmd.kind !== "focus" && cmd.kind !== "break")) return fail("bad");
      if (!present(me, "gallery")) return fail("place");
      if (sharedStudyPending(s.sharedStudy, now) || sharedStudyPhase(s.sharedStudy, now)) return fail("busy");
      const own = s.study[role];
      if (own && cmd.id && own.id === cmd.id) return done("duplicate");
      if (studying(own, now) && own?.kind === cmd.kind) return done("duplicate");
      s.study[role] = { at: now, minutes: cmd.minutes, kind: cmd.kind, ...(cmd.id ? { id: cmd.id } : {}) };
      const other = s.study[mate(role)];
      if (cmd.kind === "focus" && other?.kind === "focus" && studying(other, now) && present(partner, "gallery")) remember(s, "study", now, true);
      return done();
    }
    case "study-stop": {
      if (!s.study[role]) return done("duplicate");
      s.study[role] = null;
      return done();
    }
    case "arrive": {
      const last = s.seen[role], awayMs = last === undefined ? null : now - last;
      s.seen[role] = now;
      // A refresh or a short drop is not an arrival.
      if (awayMs !== null && awayMs >= AWAY_MS) s.arrived[role] = now;
      return done("done", awayMs);
    }
    case "photo-taken":
      return remember(s, "photo", now, partner.online && partner.zone === me.zone, { by: role }) ? done() : done("duplicate");
    default:
      return fail("bad");
  }
}

export const studying = (s: Study | null | undefined, now: number) => !!s && now < s.at + s.minutes * 60_000;

/** What the server can verify for itself on an ordinary sync. */
export type Evidence = {
  now: number;
  online: Record<Role, boolean>;
  zone: Record<Role, string>;
  eligible: boolean;
  eventAt: number | null;
  /** When each lantern was lit, from the stored rows. */
  lanterns: Record<Role, number | null>;
  treePlantedAt: number | null;
  served: { recipe: "coffee" | "pizza"; at: number } | null;
  dancingSince: number | null;
  filmSince: number | null;
  saleAt: number | null;
};

/**
 * Returns a new document only when there is something new to keep (normally: nothing, no write).
 * "Together" always means: both online, in the place where it happened.
 */
export function observe(prev: Live, e: Evidence, viewer: Role): Live | null {
  const s: Live = structuredClone(prev), { now } = e;
  let changed = false;
  const keep = (id: MemoryId, at: number, extra: Partial<Memory> = {}) => { if (remember(s, id, at, true, extra)) changed = true; };
  const both = (zone: string) => e.online.host && e.online.guest && e.zone.host === zone && e.zone.guest === zone;
  const fresh = (at: number) => at >= s.since && now - at < 10 * 60_000;

  if (e.lanterns.host !== null && e.lanterns.guest !== null) {
    const at = Math.max(e.lanterns.host, e.lanterns.guest);
    keep("lanterns", at, at < s.since ? { backfill: true } : {});
  }
  if (e.treePlantedAt !== null) keep("tree", e.treePlantedAt, e.treePlantedAt < s.since ? { backfill: true } : {});
  // Only the night itself counts as the celebration; a visit in March is just a visit.
  const night = e.eligible && e.eventAt !== null && now - e.eventAt < 24 * 60 * 60_000;
  if (night && e.online.host && e.online.guest && [e.zone.host, e.zone.guest].every((z) => z === "hill" || z === "vista")) keep("new-year", now);
  if (e.eligible && both("gallery")) keep("castle", now);
  if (e.served && fresh(e.served.at) && both("cafe-in")) keep(e.served.recipe, e.served.at);
  if (e.dancingSince !== null && fresh(e.dancingSince) && now >= e.dancingSince + 8000 && e.online.host && e.online.guest) keep("dance", e.dancingSince);
  // A film counts after a minute in front of it, not for opening the door.
  if (e.filmSince !== null && now - e.filmSince >= 60_000 && e.filmSince >= s.since && both("cinema-in")) keep("film", e.filmSince);
  if (e.saleAt !== null && fresh(e.saleAt) && both("gallery")) keep("shop-sale", e.saleAt);
  if (studying(s.study.host, now) && studying(s.study.guest, now) && s.study.host?.kind === "focus" && s.study.guest?.kind === "focus" && both("gallery")) keep("study", now);
  // "Last here", for the welcome home: rewritten at most every ten minutes.
  if (now - (s.seen[viewer] ?? 0) > 10 * 60_000 && s.seen[viewer] !== undefined) { s.seen[viewer] = now; changed = true; }

  if (!changed) return null;
  s.rev++;
  return s;
}
