import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import { KEYS, WORLD_KEYS } from "./activities";
import { CINEMA_KEY } from "./cinema";
import { LIVE_KEY } from "@/m012/state";
import { M018_KEY } from "@/m018/state";
import { RELEASE } from "@/manual/release";
import { LANTERN_KEYS } from "./midnight-server";
import { REACTION_KEY } from "./reactions";
import { OWNER_KEYS } from "./world";

export const SYNC_KEYS = [...WORLD_KEYS.map((k) => KEYS[k]), LANTERN_KEYS.host, LANTERN_KEYS.guest, CINEMA_KEY, REACTION_KEY, OWNER_KEYS.host, OWNER_KEYS.guest, LIVE_KEY];
SYNC_KEYS.push(M018_KEY);
SYNC_KEYS.push(RELEASE);
export type StateRow = { key: string; value: unknown; updatedAt: Date };

/** The handful of small rows both clients follow. Private photos and letters are never part of it. */
export const syncRows = (): Promise<StateRow[]> => db.select().from(worldState).where(inArray(worldState.key, SYNC_KEYS));

/** Changes whenever any row is added or updated, so an unchanged world costs no bandwidth.
 *  The cinema and the reactions have their own revisions and are left out. */
export const revision = (rows: StateRow[]) => {
  const shared = rows.filter((r) => r.key !== CINEMA_KEY && r.key !== REACTION_KEY && r.key !== LIVE_KEY && r.key !== M018_KEY && r.key !== OWNER_KEYS.host && r.key !== OWNER_KEYS.guest);
  return shared.reduce((n, r) => n + r.updatedAt.getTime(), shared.length);
};

/** At most one write per minute, no matter how many requests or tabs race for it. */
export async function countSharedMinute(rows: StateRow[], now: Date) {
  const row = rows.find((r) => r.key === KEYS.together);
  const due = new Date(now.getTime() - 60_000);
  if (row && row.updatedAt > due) return;
  await db.insert(worldState).values({ key: KEYS.together, value: { minutes: 0 }, updatedAt: now }).onConflictDoUpdate({
    target: worldState.key,
    set: { value: sql`jsonb_build_object('minutes', coalesce((${worldState.value}->>'minutes')::int, 0) + 1)`, updatedAt: now },
    setWhere: and(eq(worldState.key, KEYS.together), lte(worldState.updatedAt, due)),
  });
}

export async function countFlower() {
  const now = new Date();
  await db.insert(worldState).values({ key: KEYS.flowers, value: { n: 1 }, updatedAt: now }).onConflictDoUpdate({
    target: worldState.key,
    set: { value: sql`jsonb_build_object('n', coalesce((${worldState.value}->>'n')::int, 0) + 1)`, updatedAt: now },
  });
}
