/**
 * Shared reactions — the server-authoritative rules.
 *
 * Pure: no database, no wall clock, no DOM. The API route runs it inside a locked transaction, the
 * review preview runs it in memory, Vitest runs it directly. Clients only send intentions.
 *
 * One row holds at most one invitation (`ask`) and one running reaction (`duet`). A duet carries its
 * server start time and a complete plan, so a screen that arrives late joins at the right moment.
 */
import { KINDS, lengthOf, MOVES, type Kind } from "@/game/choreography";
import { planReaction, type Stage } from "@/game/reaction-plan";
import { roomAt, type Point } from "@/game/rooms";
import type { ErrKey } from "@/i18n/tn";
import { other, type Role } from "./activities";
import { INTERACT_RANGE, INTERACT_TTL_MS } from "./world";

export const REACTION_KEY = "m0074:reaction"; // one additive row in world_state; no migration

export const LEAD_MS = 450; // a reaction starts this far ahead, so both screens begin together
export const BLOOM_MS = 10 * 60_000; // how long a given rose stays in somebody's hair
const TUCKED_MS = 5100; // when it gets there
const RECENT_MAX = 24;

export type { Kind };
export type Invite = { id: number; kind: Kind; by: Role; at: number };
export type Duet = {
  id: number;
  kind: Kind;
  by: Role; // who asked
  lead: Role; // who walks in front while holding hands
  startAt: number; // server time they start walking towards each other
  endAt: number | null; // null: until somebody lets go
  stage: Stage;
};
export type Outcome = "done" | "stopped" | "declined" | "cancelled" | "expired" | "lost";
export type Ending = { id: number; kind: Kind; by: Role; outcome: Outcome; who: Role | null; at: number };
export type ReactionState = {
  v: 1;
  /** Identity of the stored row; revisions are only comparable within it. */
  id: string;
  rev: number;
  seq: number;
  ask: Invite | null;
  duet: Duet | null;
  last: Ending | null;
  bloom: { on: Role; at: number } | null;
  recent: string[]; // command ids already applied
};
export type ReactionView = Omit<ReactionState, "recent">;

export const emptyReaction = (): ReactionState => ({ v: 1, id: "", rev: 0, seq: 0, ask: null, duet: null, last: null, bloom: null, recent: [] });
export function readReaction(value: unknown): ReactionState {
  const v = value as Partial<ReactionState> | null | undefined;
  return v && typeof v === "object" && v.v === 1 && typeof v.rev === "number" ? { ...emptyReaction(), ...v } : emptyReaction();
}
export function viewReaction(s: ReactionState): ReactionView {
  const view: Partial<ReactionState> = { ...s };
  delete view.recent;
  return view as ReactionView;
}

/* ------------------------------------------------------------------- facts */

/** Who plays the first part of the choreography. */
export const firstPart = (d: Pick<Duet, "kind" | "by">): Role => (MOVES[d.kind].p === "host" ? "host" : d.by);
export const partOf = (d: Pick<Duet, "kind" | "by">, role: Role): "p" | "q" => (firstPart(d) === role ? "p" : "q");
/** Milliseconds into the choreography; negative while they are still walking to each other. */
export const duetTime = (d: Duet, now: number) => now - d.startAt - d.stage.walk;
export const isLive = (d: Duet | null | undefined, now: number): d is Duet => !!d && (d.endAt === null || now < d.endAt);
/** While a plan moves somebody, the server trusts it instead of correcting positions. */
export const isStaged = (s: Pick<ReactionState, "duet">, now: number) => !!s.duet && (s.duet.endAt === null || now < s.duet.endAt + 1500);
export const wearsBloom = (s: Pick<ReactionState, "bloom"> | null, role: Role, now: number) => !!s?.bloom && s.bloom.on === role && now >= s.bloom.at && now < s.bloom.at + BLOOM_MS;

/* ---------------------------------------------------------------- commands */

export type ReactionCommand =
  | { type: "invite"; kind: Kind }
  | { type: "answer"; id: number; accept: boolean }
  | { type: "cancel"; id: number }
  | { type: "stop"; id: number }
  | { type: "lead"; id: number };
/** `cmdId` makes a retry harmless. `at` is where the sender stands right now. */
export type ReactionEnvelope = { cmd: ReactionCommand; cmdId: string; at: Point | null };

const CMD_ID = /^[A-Za-z0-9-]{8,64}$/;
/** Strict parsing. `request` and `respond` keep the shape this endpoint has always had. */
export function parseReaction(body: unknown, freshId: () => string): ReactionEnvelope | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (b.cmdId !== undefined && (typeof b.cmdId !== "string" || !CMD_ID.test(b.cmdId))) return null;
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const at = num(b.x) && num(b.y) ? { x: b.x, y: b.y } : null;
  const id = Number.isSafeInteger(b.id) ? (b.id as number) : null;
  const wrap = (cmd: ReactionCommand): ReactionEnvelope => ({ cmd, cmdId: (b.cmdId as string) ?? freshId(), at });
  switch (b.action) {
    case "request": { const kind = KINDS.find((k) => k === b.kind); return kind ? wrap({ type: "invite", kind }) : null; }
    case "respond": return id === null || typeof b.accept !== "boolean" ? null : wrap({ type: "answer", id, accept: b.accept });
    case "cancel": case "stop": case "lead": return id === null ? null : wrap({ type: b.action, id });
    default: return null;
  }
}

/** `sitting`: in a seat or on the ground. */
export type Body = Point & { sitting: boolean; online: boolean };
export type ReactionCtx = { role: Role; now: number; bodies: Record<Role, Body | null> };
/** One line per answered invitation, for the existing `interactions` table. */
export type LedgerRow = { kind: Kind; by: Role; status: "accepted" | "declined" | "cancelled" | "expired"; at: number; stage?: Stage };
export type ReactionOutcome =
  | { ok: true; state: ReactionState; changed: boolean; ledger: LedgerRow[] }
  | { ok: false; error: ErrKey; state: ReactionState };

const close = (a: Point, b: Point) => (roomAt(a)?.id ?? null) === (roomAt(b)?.id ?? null) && Math.hypot(a.x - b.x, a.y - b.y) <= INTERACT_RANGE;

/**
 * Applies one intention to the latest state. Commands are serialized by the caller, so two people
 * pressing at the same instant always resolve the same way on both screens.
 */
export function applyReaction(s: ReactionState, env: ReactionEnvelope, ctx: ReactionCtx): ReactionOutcome {
  const { cmd, cmdId } = env, { role, now, bodies } = ctx, mate = other(role);
  const same: ReactionOutcome = { ok: true, state: s, changed: false, ledger: [] };
  const fail = (error: ErrKey): ReactionOutcome => ({ ok: false, error, state: s });
  if (s.recent.includes(cmdId)) return same; // a retry of something already done
  const commit = (patch: Partial<ReactionState>, ledger: LedgerRow[] = []): ReactionOutcome => ({
    ok: true, changed: true, ledger,
    state: { ...s, ...patch, rev: s.rev + 1, id: s.id || now.toString(36), recent: [...s.recent, cmdId].slice(-RECENT_MAX) },
  });
  const ending = (x: Invite | Duet, outcome: Outcome, who: Role | null): Ending => ({ id: x.id, kind: x.kind, by: x.by, outcome, who, at: now });
  const ask = s.ask && now - s.ask.at < INTERACT_TTL_MS ? s.ask : null;

  /** Both said yes: plan the place, set the clock. */
  const begin = (yes: Invite): ReactionOutcome => {
    const me = bodies[role], them = bodies[mate];
    if (!me || !them?.online) return fail("reactAway");
    if (!close(me, them)) return fail("reactFar");
    const p = firstPart(yes), q = other(p), stage = planReaction(yes.kind, bodies[p]!, bodies[q]!);
    if (!stage) return fail("reactRoom");
    const startAt = now + LEAD_MS;
    const duet: Duet = { id: yes.id, kind: yes.kind, by: yes.by, lead: yes.by, startAt, endAt: yes.kind === "hands" ? null : startAt + stage.walk + lengthOf(yes.kind, stage), stage };
    return commit(
      { ask: null, duet, ...(isLive(s.duet, now) ? { last: ending(s.duet, "done", null) } : {}), ...(yes.kind === "flower" ? { bloom: { on: q, at: startAt + stage.walk + TUCKED_MS } } : {}) },
      [{ kind: yes.kind, by: yes.by, status: "accepted", at: yes.at, stage }],
    );
  };

  switch (cmd.type) {
    case "invite": {
      const me = bodies[role], them = bodies[mate];
      if (!me || !them?.online) return fail("reactAway");
      if (!close(me, them)) return fail("reactFar");
      if (cmd.kind === "hands" && s.duet?.kind === "hands") return same; // already hand in hand
      if (ask && ask.by !== role) return ask.kind === cmd.kind ? begin(ask) : fail("reactAnswer"); // the same idea at the same time is a yes
      if (ask?.kind === cmd.kind) return same;
      const id = s.seq + 1;
      return commit({ seq: id, ask: { id, kind: cmd.kind, by: role, at: now } }, ask ? [{ kind: ask.kind, by: ask.by, status: "cancelled", at: ask.at }] : []);
    }
    case "answer": {
      if (!ask || ask.id !== cmd.id || ask.by === role) return fail("reactGone");
      if (cmd.accept) return begin(ask);
      return commit({ ask: null, last: ending(ask, "declined", role) }, [{ kind: ask.kind, by: ask.by, status: "declined", at: ask.at }]);
    }
    case "cancel": {
      if (!s.ask || s.ask.id !== cmd.id || s.ask.by !== role) return same;
      return commit({ ask: null, last: ending(s.ask, "cancelled", role) }, [{ kind: s.ask.kind, by: role, status: "cancelled", at: s.ask.at }]);
    }
    case "stop": {
      if (!s.duet || s.duet.id !== cmd.id) return same;
      // A rose that never reached her hair is not worn afterwards.
      const early = s.duet.kind === "flower" && s.bloom && now < s.bloom.at;
      return commit({ duet: null, last: ending(s.duet, "stopped", role), ...(early ? { bloom: null } : {}) });
    }
    case "lead": {
      if (!s.duet || s.duet.id !== cmd.id || s.duet.kind !== "hands") return fail("reactGone");
      return s.duet.lead === role ? same : commit({ duet: { ...s.duet, lead: role } });
    }
  }
}

/** What time and absence do on their own. Runs with every sync; changes at most once per event. */
export function tendReaction(s: ReactionState, ctx: { now: number; online: Record<Role, boolean> }): { state: ReactionState; changed: boolean; ledger: LedgerRow[] } {
  const { now, online } = ctx, gone: Role | null = !online.host ? "host" : !online.guest ? "guest" : null;
  let { ask, duet, last } = s;
  const ledger: LedgerRow[] = [];
  const end = (x: Invite | Duet, outcome: Outcome, who: Role | null): Ending => ({ id: x.id, kind: x.kind, by: x.by, outcome, who, at: now });
  if (duet && duet.endAt !== null && now >= duet.endAt) { last = end(duet, "done", null); duet = null; }
  else if (duet && gone) { last = end(duet, "lost", gone); duet = null; }
  if (ask && (gone || now - ask.at >= INTERACT_TTL_MS)) {
    ledger.push({ kind: ask.kind, by: ask.by, status: gone ? "cancelled" : "expired", at: ask.at });
    last = end(ask, gone ? "lost" : "expired", gone);
    ask = null;
  }
  if (ask === s.ask && duet === s.duet) return { state: s, changed: false, ledger };
  return { state: { ...s, ask, duet, last, rev: s.rev + 1 }, changed: true, ledger };
}
