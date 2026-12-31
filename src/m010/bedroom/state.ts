/**
 * M010 bedroom rules as a pure reducer, shared by the server, the preview and the tests.
 * No engine, database or browser imports. No unlock dates: the bedroom is open from day one.
 */
export type Role = "host" | "guest";
export const otherRole = (r: Role): Role => (r === "host" ? "guest" : "host");

/** `floor`: standing by the bed. `bed`: lying down. `sit`: sitting up against the headboard. */
export type Place = "out" | "floor" | "bed" | "sit";
export type ActKind =
  | "cuddle" | "hug" | "kiss" | "forehead" | "hands" | "goodnight" | "morning"
  | "pillowfight" | "pillowtalk" | "hair" | "private" | "breakfast" | "wake";
export type Item = "coffee" | "breakfast";

export type Person = { place: Place; asleep: boolean; seen: number; since: number };
export type Ask = { id: string; kind: ActKind; by: Role; at: number };
export type Act = { id: string; kind: ActKind; by: Role; at: number; until: number };
export type Tray = { by: Role; item: Item; at: number };
export type Note = { key: NoteKey; by: Role; at: number };
export type NoteKey = "no" | "lights" | "lightsOff" | "rain" | "brewing" | "asleep" | "awake";

export type BedroomState = {
  v: 1;
  rev: number;
  p: Record<Role, Person>;
  /** 0 warm, 1 dim, 2 off. */
  lights: 0 | 1 | 2;
  rain: boolean;
  curtains: boolean;
  ask: Ask | null;
  act: Act | null;
  tray: Tray | null;
  note: Note | null;
  /** Recently applied command ids, so a retried request never happens twice. */
  ops: string[];
};

export type Command =
  | { op: string; type: "join" | "leave" | "ping" | "lie" | "sit" | "getUp" | "sleep" | "wakeUp" | "lights" | "rain" | "curtains" | "stop" }
  | { op: string; type: "ask"; kind: ActKind }
  | { op: string; type: "accept" | "decline" | "cancel"; id: string }
  | { op: string; type: "brew"; item: Item };

export type Refusal = "not-here" | "alone" | "busy" | "gone" | "no-tray" | "brewing" | "answer-first" | "not-asleep";
export type Result = { state: BedroomState; changed: boolean; error?: Refusal };

export const SEEN_TIMEOUT_MS = 15_000;
export const HEARTBEAT_MS = 6_000;
export const ASK_TTL_MS = 25_000;
export const BREW_MS = 4_000;
/** Longer than one ping, so both screens see a shared action from its first frame. */
export const LEAD_MS = 1_400;

export const DURATION: Record<ActKind, number> = {
  cuddle: 600_000, hands: 600_000, hug: 9_000, kiss: 5_000, forehead: 5_500, goodnight: 9_000,
  morning: 8_000, pillowfight: 11_000, pillowtalk: 45_000, hair: 30_000, private: 14_000, breakfast: 16_000, wake: 5_000,
};

export const KINDS = Object.keys(DURATION) as ActKind[];

const nobody = (): Person => ({ place: "out", asleep: false, seen: 0, since: 0 });
export const emptyBedroom = (): BedroomState => ({
  v: 1, rev: 0, p: { host: nobody(), guest: nobody() }, lights: 0, rain: false, curtains: true,
  ask: null, act: null, tray: null, note: null, ops: [],
});

export function readBedroom(value: unknown): BedroomState {
  const s = value as BedroomState | undefined;
  return s && s.v === 1 && s.p?.host && s.p?.guest ? s : emptyBedroom();
}

export const isHere = (s: BedroomState, r: Role, now: number) => s.p[r].place !== "out" && now - s.p[r].seen < SEEN_TIMEOUT_MS;
export const trayReady = (t: Tray, now: number) => now - t.at >= BREW_MS;

/** Where each of them ends up when something shared begins. */
function arrange(s: BedroomState, kind: ActKind, by: Role, now: number) {
  const put = (r: Role, place: Place) => {
    if (s.p[r].place !== place) s.p[r] = { ...s.p[r], place, since: now };
  };
  const them = otherRole(by);
  if (kind === "wake") {
    // The sleeper stays where they are; the other one sits up beside them.
    if (s.p[by].place === "floor") put(by, "sit");
    return;
  }
  for (const r of ["host", "guest"] as const) s.p[r] = { ...s.p[r], asleep: false };
  if (kind === "hug" || kind === "pillowfight") { put(by, "sit"); put(them, "sit"); }
  else if (kind === "hair" || kind === "forehead") { put(by, "sit"); put(them, "bed"); }
  else if (kind === "breakfast") { put(them, "sit"); put(by, "sit"); }
  else { put(by, "bed"); put(them, "bed"); }
}

/** What a finished (or stopped) action leaves behind. */
function finish(s: BedroomState, natural: boolean, now: number) {
  const a = s.act;
  if (!a) return;
  s.act = null;
  if (a.kind === "breakfast") s.tray = null;
  if (!natural) return;
  if (a.kind === "goodnight") {
    s.lights = 2;
    for (const r of ["host", "guest"] as const) s.p[r] = { ...s.p[r], asleep: true, place: "bed", since: now };
  }
  if (a.kind === "wake") {
    const them = otherRole(a.by);
    s.p[them] = { ...s.p[them], asleep: false };
  }
  if (a.kind === "morning") { s.lights = 0; s.curtains = true; }
}

/** Expiry and disconnects. Safe to run on every read. */
export function tick(input: BedroomState, now: number): Result {
  const s = structuredClone(input);
  let changed = false;
  for (const r of ["host", "guest"] as const) {
    if (s.p[r].place !== "out" && now - s.p[r].seen >= SEEN_TIMEOUT_MS) {
      s.p[r] = { ...nobody(), seen: s.p[r].seen };
      if (s.ask) s.ask = null;
      if (s.act) finish(s, false, now);
      changed = true;
    }
  }
  if (s.ask && now - s.ask.at >= ASK_TTL_MS) { s.ask = null; changed = true; }
  if (s.act && now >= s.act.until) { finish(s, true, now); changed = true; }
  if (changed) s.rev++;
  return { state: s, changed };
}

export function apply(input: BedroomState, role: Role, cmd: Command, now: number): Result {
  const ticked = tick(input, now);
  const s = ticked.state;
  const same = (error?: Refusal): Result => ({ state: s, changed: ticked.changed, error });
  if (s.ops.includes(cmd.op)) return same();
  const them = otherRole(role);
  const me = s.p[role];
  const done = (): Result => {
    s.ops = [...s.ops.slice(-23), cmd.op];
    s.rev++;
    return { state: s, changed: true };
  };
  const note = (key: NoteKey) => { s.note = { key, by: role, at: now }; };

  if (cmd.type === "join" || cmd.type === "ping") {
    const fresh = now - me.seen >= HEARTBEAT_MS;
    // A refresh keeps your place; only somebody who was gone starts again beside the bed.
    if (me.place === "out") {
      if (cmd.type === "ping") return same("not-here");
      s.p[role] = { place: "floor", asleep: false, seen: now, since: now };
      return done();
    }
    if (!fresh) return same();
    s.p[role] = { ...me, seen: now };
    return { state: s, changed: true }; // a heartbeat: saved, but no new revision
  }
  if (cmd.type === "leave") {
    if (me.place === "out") return same();
    s.p[role] = { ...nobody(), since: now };
    s.ask = null;
    finish(s, false, now);
    return done();
  }
  if (me.place === "out") return same("not-here");
  s.p[role] = { ...me, seen: now };
  const both = isHere(s, them, now);

  switch (cmd.type) {
    case "lie":
    case "sit":
    case "getUp": {
      const place: Place = cmd.type === "lie" ? "bed" : cmd.type === "sit" ? "sit" : "floor";
      // Moving on your own always works and never drags the other one along.
      finish(s, false, now);
      if (s.ask?.by === role) s.ask = null;
      s.p[role] = { ...s.p[role], place, asleep: false, since: now };
      return done();
    }
    case "sleep": {
      finish(s, false, now);
      s.p[role] = { ...s.p[role], place: "bed", asleep: true, since: me.place === "bed" ? me.since : now };
      note("asleep");
      return done();
    }
    case "wakeUp": {
      if (!me.asleep) return same("not-asleep");
      s.p[role] = { ...s.p[role], asleep: false };
      note("awake");
      return done();
    }
    case "lights":
      s.lights = ((s.lights + 1) % 3) as 0 | 1 | 2;
      note(s.lights === 2 ? "lightsOff" : "lights");
      return done();
    case "rain":
      s.rain = !s.rain;
      note("rain");
      return done();
    case "curtains":
      s.curtains = !s.curtains;
      return done();
    case "brew": {
      if (s.tray) return same("busy");
      if (s.act) return same("busy");
      s.tray = { by: role, item: cmd.item, at: now };
      s.p[role] = { ...s.p[role], place: "floor", asleep: false, since: me.place === "floor" ? me.since : now };
      note("brewing");
      return done();
    }
    case "ask": {
      if (!KINDS.includes(cmd.kind)) return same("gone");
      if (!both) return same("alone");
      if (s.act?.kind === cmd.kind) return same("busy");
      if (s.act && !["cuddle", "hands", "pillowtalk", "hair"].includes(s.act.kind)) return same("busy");
      if (cmd.kind === "breakfast") {
        if (!s.tray || s.tray.by !== role) return same("no-tray");
        if (!trayReady(s.tray, now)) return same("brewing");
      }
      if (cmd.kind === "wake" && !s.p[them].asleep) return same("not-asleep");
      if (s.ask) {
        if (s.ask.by === role) return same("busy");
        if (s.ask.kind !== cmd.kind) return same("answer-first");
        // Both wished for the same thing at the same moment: that is a yes.
        return begin(s, s.ask, now, done);
      }
      s.p[role] = { ...s.p[role], asleep: false };
      s.ask = { id: cmd.op, kind: cmd.kind, by: role, at: now };
      return done();
    }
    case "accept": {
      if (!s.ask || s.ask.id !== cmd.id || s.ask.by === role) return same("gone");
      if (!both) return same("alone");
      return begin(s, s.ask, now, done);
    }
    case "decline": {
      if (!s.ask || s.ask.id !== cmd.id || s.ask.by === role) return same("gone");
      s.ask = null;
      note("no");
      return done();
    }
    case "cancel": {
      if (!s.ask || s.ask.id !== cmd.id || s.ask.by !== role) return same("gone");
      s.ask = null;
      return done();
    }
    case "stop": {
      if (!s.act) return same("gone");
      finish(s, false, now);
      return done();
    }
  }
}

function begin(s: BedroomState, ask: Ask, now: number, done: () => Result): Result {
  finish(s, false, now);
  arrange(s, ask.kind, ask.by, now);
  s.act = { id: ask.id, kind: ask.kind, by: ask.by, at: now + LEAD_MS, until: now + LEAD_MS + DURATION[ask.kind] };
  s.ask = null;
  return done();
}

const SIMPLE = ["join", "leave", "ping", "lie", "sit", "getUp", "sleep", "wakeUp", "lights", "rain", "curtains", "stop"];

/** Accepts only exactly the commands above; anything else from the network is refused. */
export function parseCommand(input: unknown): Command | null {
  const c = input as Record<string, unknown> | null;
  if (!c || typeof c.op !== "string" || !/^[\w-]{6,48}$/.test(c.op) || typeof c.type !== "string") return null;
  const op = c.op;
  if (SIMPLE.includes(c.type)) return { op, type: c.type } as Command;
  if (c.type === "ask") return KINDS.includes(c.kind as ActKind) ? { op, type: "ask", kind: c.kind as ActKind } : null;
  if (c.type === "brew") return c.item === "coffee" || c.item === "breakfast" ? { op, type: "brew", item: c.item } : null;
  if (c.type === "accept" || c.type === "decline" || c.type === "cancel") return typeof c.id === "string" && c.id.length <= 48 ? { op, type: c.type, id: c.id } : null;
  return null;
}
