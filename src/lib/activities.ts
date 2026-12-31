/**
 * Cooperative activity rules. Pure reducers: no DB, no clock, no DOM.
 * The server runs them inside a transaction; clients only ever send intentions.
 */
import type { ErrKey } from "@/i18n/tn";
import type { SpotId } from "@/game/rooms";

export type Role = "host" | "guest";
export const other = (r: Role): Role => (r === "host" ? "guest" : "host");

export type Recipe = "coffee" | "pizza";
export const RECIPES: Recipe[] = ["coffee", "pizza"];
export const TASK_STEPS = 2; // two paired steps, then one "together" press
export const TOGETHER_MS = 6000;

export type CafeState = {
  recipe: Recipe | null;
  step: number;
  a: Role | null; // who completed the left side of this step
  b: Role | null;
  press: { host: number; guest: number };
  served: { recipe: Recipe; at: number } | null;
  made: { coffee: number; pizza: number };
};
export type DeckState = { i: number; round: number; answers: { host?: string; guest?: string }; custom: string[] };
export type GardenState = {
  dug: Role | null;
  plantedAt: number | null;
  points: number;
  day: string; // Africa/Tunis date of the last watering
  today: { host?: boolean; guest?: boolean };
  waterings: number;
};
export type HomeState = { rug: number; wall: number; sofa: number; plant: number; light: number; fire: boolean };
export type World = {
  cafe: CafeState;
  deck: DeckState;
  garden: GardenState;
  home: HomeState;
  together: { minutes: number };
  flowers: { n: number };
};
export type WorldKey = keyof World;

/** Rows in the existing world_state table; every key is namespaced and additive. */
export const KEYS: Record<WorldKey, string> = {
  cafe: "m0072:cafe", deck: "m0072:deck", garden: "m0072:garden",
  home: "m0072:home", together: "m0072:together", flowers: "m0072:flowers",
};
export const WORLD_KEYS = Object.keys(KEYS) as WorldKey[];

export function emptyWorld(): World {
  return {
    cafe: { recipe: null, step: 0, a: null, b: null, press: { host: 0, guest: 0 }, served: null, made: { coffee: 0, pizza: 0 } },
    deck: { i: 0, round: 0, answers: {}, custom: [] },
    garden: { dug: null, plantedAt: null, points: 0, day: "", today: {}, waterings: 0 },
    home: { rug: 0, wall: 0, sofa: 0, plant: 0, light: 0, fire: true },
    together: { minutes: 0 },
    flowers: { n: 0 },
  };
}
export function readWorld(rows: { key: string; value: unknown }[]): World {
  const w = emptyWorld();
  for (const k of WORLD_KEYS) {
    const row = rows.find((r) => r.key === KEYS[k]);
    if (row && row.value && typeof row.value === "object") Object.assign(w[k], row.value);
  }
  return w;
}

/** Growth thresholds. Two people watering daily from 24 December reach full bloom on 31 December. */
export const STAGES = [0, 1, 4, 9, 16, 24];
export function treeStage(g: GardenState): number {
  if (!g.plantedAt) return 0;
  let s = 1;
  for (let i = 2; i < STAGES.length; i++) if (g.points >= STAGES[i]) s = i;
  return s;
}
export const pointsToNext = (g: GardenState) => {
  const s = treeStage(g);
  return s >= STAGES.length - 1 ? 0 : STAGES[s + 1] - g.points;
};
/** One flower per ten shared minutes. */
export const MAX_FLOWERS = 24;
export const gardenFlowers = (minutes: number) => Math.min(MAX_FLOWERS, Math.floor(minutes / 10));

export function tunisDay(now: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}

export const HOME_SLOTS = ["rug", "wall", "sofa", "plant", "light"] as const;
export type HomeSlot = (typeof HOME_SLOTS)[number];
export const HOME_OPTIONS = 3;

export const MAX_CUSTOM = 40, ANSWER_MAX = 200, QUESTION_MAX = 120;

export type Act =
  | { type: "cafe.start"; recipe: Recipe }
  | { type: "cafe.task"; step: number; side: "a" | "b" }
  | { type: "cafe.together" }
  | { type: "cafe.clear" }
  | { type: "deck.answer"; round: number; text: string }
  | { type: "deck.next"; round: number }
  | { type: "deck.add"; text: string }
  | { type: "deck.remove"; text: string }
  | { type: "garden.dig" }
  | { type: "garden.seed" }
  | { type: "garden.water" }
  | { type: "home.set"; slot: HomeSlot; value: number }
  | { type: "home.fire"; on: boolean };

export type Ctx = { role: Role; now: number; near: (s: SpotId) => boolean; deckSize: number };
export type Outcome = { ok: true; key: WorldKey; event: string } | { ok: false; error: ErrKey };

const fail = (error: ErrKey): Outcome => ({ ok: false, error });
const done = (key: WorldKey, event: string): Outcome => ({ ok: true, key, event });
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Mutates `w` in place when it succeeds. Repeated or stale clicks are harmless. */
export function applyAct(w: World, act: Act, c: Ctx): Outcome {
  switch (act.type) {
    case "cafe.start": {
      if (!RECIPES.includes(act.recipe)) return fail("generic");
      if (!c.near("station-a") && !c.near("station-b")) return fail("far");
      if (w.cafe.recipe) return w.cafe.recipe === act.recipe ? done("cafe", "same") : fail("stale");
      Object.assign(w.cafe, { recipe: act.recipe, step: 0, a: null, b: null, press: { host: 0, guest: 0 }, served: null });
      return done("cafe", "started");
    }
    case "cafe.task": {
      const s = w.cafe;
      if (!s.recipe || s.step >= TASK_STEPS || act.step !== s.step || (act.side !== "a" && act.side !== "b")) return fail("stale");
      if (!c.near(act.side === "a" ? "station-a" : "station-b")) return fail("far");
      const mate = act.side === "a" ? s.b : s.a;
      if (s[act.side] === c.role) return done("cafe", "same");
      if (s[act.side] || mate === c.role) return fail("otherSide"); // two people, two different jobs
      s[act.side] = c.role;
      if (s.a && s.b) Object.assign(s, { step: s.step + 1, a: null, b: null, press: { host: 0, guest: 0 } });
      return done("cafe", "task");
    }
    case "cafe.together": {
      const s = w.cafe;
      if (!s.recipe || s.step !== TASK_STEPS) return fail("stale");
      if (!c.near("station-a") && !c.near("station-b")) return fail("far");
      s.press[c.role] = c.now;
      if (c.now - s.press[other(c.role)] <= TOGETHER_MS) {
        s.made[s.recipe]++;
        Object.assign(s, { served: { recipe: s.recipe, at: c.now }, recipe: null, step: 0, a: null, b: null, press: { host: 0, guest: 0 } });
        return done("cafe", "served");
      }
      return done("cafe", "pressed");
    }
    case "cafe.clear": {
      if (!c.near("station-a") && !c.near("station-b")) return fail("far");
      Object.assign(w.cafe, { recipe: null, step: 0, a: null, b: null, press: { host: 0, guest: 0 }, served: null });
      return done("cafe", "cleared");
    }
    case "deck.answer": {
      const text = clean(act.text, ANSWER_MAX);
      if (!text) return fail("empty");
      if (!c.near("deck")) return fail("far");
      if (act.round !== w.deck.round) return fail("stale");
      if (w.deck.answers.host && w.deck.answers.guest) return fail("stale"); // revealed answers are final
      w.deck.answers[c.role] = text;
      return done("deck", "answered");
    }
    case "deck.next": {
      if (!c.near("deck")) return fail("far");
      if (act.round !== w.deck.round) return done("deck", "same"); // both pressed "next": only one advances
      const size = c.deckSize + w.deck.custom.length;
      Object.assign(w.deck, { i: (w.deck.i + 1) % size, round: w.deck.round + 1, answers: {} });
      return done("deck", "next");
    }
    case "deck.add": {
      const text = clean(act.text, QUESTION_MAX);
      if (!text) return fail("empty");
      if (!c.near("deck")) return fail("far");
      if (w.deck.custom.includes(text)) return done("deck", "same");
      if (w.deck.custom.length >= MAX_CUSTOM) return fail("full");
      w.deck.custom.push(text);
      return done("deck", "added");
    }
    case "deck.remove": {
      if (!c.near("deck")) return fail("far");
      const at = w.deck.custom.indexOf(clean(act.text, QUESTION_MAX));
      if (at < 0) return done("deck", "same");
      const shown = w.deck.i - c.deckSize;
      w.deck.custom.splice(at, 1);
      if (shown === at) Object.assign(w.deck, { i: 0, round: w.deck.round + 1, answers: {} });
      else if (shown > at) w.deck.i--;
      return done("deck", "removed");
    }
    case "garden.dig": {
      if (!c.near("tree")) return fail("far");
      if (w.garden.dug || w.garden.plantedAt) return done("garden", "same");
      w.garden.dug = c.role;
      return done("garden", "dug");
    }
    case "garden.seed": {
      if (!c.near("tree")) return fail("far");
      if (w.garden.plantedAt) return done("garden", "same");
      if (!w.garden.dug) return fail("stale");
      if (w.garden.dug === c.role) return fail("otherSeed");
      w.garden.plantedAt = c.now;
      return done("garden", "planted");
    }
    case "garden.water": {
      const g = w.garden;
      if (!c.near("tree")) return fail("far");
      if (!g.plantedAt) return fail("stale");
      const day = tunisDay(c.now);
      if (g.day !== day) Object.assign(g, { day, today: {} });
      if (g.today[c.role]) return fail("watered");
      g.today[c.role] = true;
      g.waterings++;
      const both = !!g.today[other(c.role)];
      g.points += both ? 2 : 1; // the second person of the day adds a bonus point
      return done("garden", both ? "both" : "watered");
    }
    case "home.set": {
      if (!HOME_SLOTS.includes(act.slot) || !Number.isInteger(act.value) || act.value < 0 || act.value >= HOME_OPTIONS) return fail("generic");
      if (!c.near("decor")) return fail("far");
      w.home[act.slot] = act.value;
      return done("home", "decor");
    }
    case "home.fire": {
      if (!c.near("fire")) return fail("far");
      w.home.fire = !!act.on;
      return done("home", "fire");
    }
    default:
      return fail("generic");
  }
}

export type DeckView = { i: number; round: number; custom: string[]; mine: string | null; theirs: string | null; theirsReady: boolean };
export type WorldView = Omit<World, "deck"> & { deck: DeckView };
/** What one player may see: the partner's answer stays hidden until both have answered. */
export function viewFor(w: World, role: Role): WorldView {
  const mine = w.deck.answers[role] ?? null, theirs = w.deck.answers[other(role)] ?? null;
  return { ...w, deck: { i: w.deck.i, round: w.deck.round, custom: w.deck.custom, mine, theirs: mine && theirs ? theirs : null, theirsReady: !!theirs } };
}
