import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { interactions, presence, worldState } from "@/db/schema";
import { blocked, isSeat, roomAt } from "@/game/rooms";
import type { Role } from "./activities";
import type { Me } from "./auth";
import { applyReaction, REACTION_KEY, readReaction, tendReaction, type Body, type LedgerRow, type ReactionEnvelope, type ReactionState } from "./reactions";
import { PARTNER_TIMEOUT_MS } from "./world";

type Pair = Record<Role, number>;
const rowsFor = (ledger: LedgerRow[], ids: Pair, now: number) =>
  ledger.map((l) => ({
    kind: l.kind, fromId: ids[l.by], toId: ids[l.by === "host" ? "guest" : "host"], status: l.status,
    anchorX: l.stage?.x ?? null, anchorY: l.stage?.y ?? null, createdAt: new Date(l.at), resolvedAt: new Date(now),
  }));

/** Runs one command against the latest row. Both may press at the same instant: one at a time. */
export function runReaction(env: ReactionEnvelope, me: Me, partner: Me) {
  const role = me.role as Role, ids = { [me.role]: me.id, [partner.role]: partner.id } as Pair;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(735920, 4)`);
    const [row] = await tx.select().from(worldState).where(eq(worldState.key, REACTION_KEY)).for("update");
    const seen = await tx.select().from(presence).where(inArray(presence.playerId, [me.id, partner.id]));
    const now = Date.now();
    const body = (id: number): Body | null => {
      const p = seen.find((x) => x.playerId === id);
      return p ? { x: p.x, y: p.y, sitting: p.pose === "sit", online: now - p.updatedAt.getTime() < PARTNER_TIMEOUT_MS } : null;
    };
    const mine = body(me.id), at = env.at;
    // The last sync may be a few steps old: believe the sender within a short walk, in the same room.
    if (mine && at && !mine.sitting && Math.hypot(at.x - mine.x, at.y - mine.y) < 40 && roomAt(at) === roomAt(mine) && (isSeat(at) || !blocked(at))) Object.assign(mine, { x: at.x, y: at.y });
    const bodies = { [me.role]: mine, [partner.role]: body(partner.id) } as Record<Role, Body | null>;
    const out = applyReaction(readReaction(row?.value), env, { role, now, bodies });
    if (out.ok && out.changed) {
      const set = { value: out.state, updatedAt: new Date(now) };
      await tx.insert(worldState).values({ key: REACTION_KEY, ...set }).onConflictDoUpdate({ target: worldState.key, set });
      if (out.ledger.length) await tx.insert(interactions).values(rowsFor(out.ledger, ids, now));
    }
    return out;
  });
}

/**
 * Rides on the ordinary sync request: closes what has finished, expired or been left behind.
 * The write is conditional on the revision, so it can never overwrite a command.
 */
export async function tendReactionRow(state: ReactionState, online: Record<Role, boolean>, ids: Pair, now: number): Promise<ReactionState> {
  if (!state.ask && !state.duet) return state;
  const out = tendReaction(state, { now, online });
  if (!out.changed) return state;
  const done = await db.update(worldState).set({ value: out.state, updatedAt: new Date(now) })
    .where(and(eq(worldState.key, REACTION_KEY), sql`(${worldState.value}->>'rev')::int = ${state.rev}`)).returning({ key: worldState.key });
  if (!done.length) return state; // somebody was quicker; the next sync brings their version
  if (out.ledger.length) await db.insert(interactions).values(rowsFor(out.ledger, ids, now));
  return out.state;
}
