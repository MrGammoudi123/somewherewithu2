import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import { BOOKSHOP_KEY, emptyBookshop, readBookshop, tickBookshop, type BookshopState } from "./bookshop";

/**
 * The shared shop as it is right now. The first visit creates the row, and whenever a timer has
 * moved something on, the result is stored under the shop lock and THAT stored state is returned.
 */
export async function tendBookshop(now: number): Promise<BookshopState> {
  const [row] = await db.select().from(worldState).where(eq(worldState.key, BOOKSHOP_KEY)).limit(1);
  if (row) {
    const state = readBookshop(row.value, now);
    if (!tickBookshop(state, now)) return state; // nothing moved: no lock, no write
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(735920, 5)`);
    const [locked] = await tx.select().from(worldState).where(eq(worldState.key, BOOKSHOP_KEY)).limit(1);
    const fresh = locked ? readBookshop(locked.value, now) : emptyBookshop(now);
    if (tickBookshop(fresh, now) || !locked) {
      const set = { value: fresh, updatedAt: new Date(now) };
      await tx.insert(worldState).values({ key: BOOKSHOP_KEY, ...set }).onConflictDoUpdate({ target: worldState.key, set });
    }
    return fresh;
  });
}
