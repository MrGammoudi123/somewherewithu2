import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import type { Role } from "./activities";
import { applyCinema, CINEMA_KEY, idlePause, readCinema, SEEN_EVERY_MS, type CinemaState, type Envelope } from "./cinema";

/** Runs one command against the latest row. Both may press at the same instant: one at a time. */
export function runCinema(env: Envelope, role: Role) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(735920, 3)`);
    const [row] = await tx.select().from(worldState).where(eq(worldState.key, CINEMA_KEY)).for("update");
    const now = Date.now();
    const out = applyCinema(readCinema(row?.value), env, { role, now });
    if (out.ok && out.changed) {
      const set = { value: out.state, updatedAt: new Date(now) };
      await tx.insert(worldState).values({ key: CINEMA_KEY, ...set }).onConflictDoUpdate({ target: worldState.key, set });
    }
    return out;
  });
}

/**
 * Rides on the ordinary sync request. While somebody watches, it notes so at most every ten
 * seconds; if the room has been empty for a while, it pauses the film once. Both writes are
 * conditional on the revision, so they can never overwrite a command.
 */
export async function tendCinema(state: CinemaState, watching: boolean, now: number): Promise<CinemaState> {
  if (!state.show || !state.playing) return state;
  const unchanged = and(eq(worldState.key, CINEMA_KEY), sql`(${worldState.value}->>'rev')::int = ${state.rev}`);
  if (watching) {
    if (now - state.seenAt > SEEN_EVERY_MS)
      await db.update(worldState).set({ value: sql`jsonb_set(${worldState.value}, '{seenAt}', to_jsonb(${now}::bigint))` }).where(unchanged);
    return state;
  }
  const paused = idlePause(state, now);
  if (!paused) return state;
  const done = await db.update(worldState).set({ value: paused, updatedAt: new Date(now) }).where(unchanged).returning({ key: worldState.key });
  return done.length ? paused : state;
}
