/**
 * Server side of M018. Uses the existing world_state table (no migration). Writes happen only when
 * somebody does something, under a row lock, so retries and simultaneous taps apply once.
 *
 * Two rows: a tiny `{rev}` marker that rides along with every sync, and the document (postcards are
 * a few kilobytes), read only when a screen is behind. This keeps idle database traffic flat.
 */
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import { emptyState, M018_DOC, M018_KEY, readState, type State } from "./state";
import { releasedAt } from "@/manual/release";
import { quietWindow } from "./weather";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function locked<T>(run: (state: State, save: (next: State) => Promise<void>) => Promise<T>): Promise<T> {
  return db.transaction(async (tx: Tx) => {
    await tx.insert(worldState).values({ key: M018_DOC, value: emptyState(), updatedAt: new Date() }).onConflictDoNothing();
    const rows = await tx.execute(sql`select value from world_state where key = ${M018_DOC} for update`);
    return run(readState((rows.rows[0] as { value?: unknown } | undefined)?.value), async (next) => {
      const updatedAt = new Date(), marker = { value: { rev: next.rev }, updatedAt };
      await tx.update(worldState).set({ value: next, updatedAt }).where(eq(worldState.key, M018_DOC));
      await tx.insert(worldState).values({ key: M018_KEY, ...marker }).onConflictDoUpdate({ target: worldState.key, set: marker });
    });
  });
}

/** Never writes and never throws: M018 must not be able to stop presence or chat. */
export async function m018Sync(rows: { key: string; value: unknown }[], has: unknown): Promise<{ m018?: State }> {
  if (quietWindow(Date.now(), releasedAt(rows))) return {};
  const rev = (rows.find((r) => r.key === M018_KEY)?.value as { rev?: number } | undefined)?.rev;
  // A tab loaded before M018 sends no revision and has nothing to show it with.
  if (rev === undefined || typeof has !== "number" || has === rev) return {};
  try {
    const [doc] = await db.select().from(worldState).where(eq(worldState.key, M018_DOC)).limit(1);
    return doc ? { m018: { ...readState(doc.value), seen: [] } } : {};
  } catch (e) {
    console.error("[m018] sync skipped", e instanceof Error ? e.name : "");
    return {};
  }
}
