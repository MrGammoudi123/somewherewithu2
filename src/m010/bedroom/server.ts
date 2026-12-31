import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import { apply, readBedroom, tick, type BedroomState, type Command, type Refusal, type Role } from "./state";

/** One namespaced row in the existing table. No migration; no other row is read or written. */
export const BEDROOM_KEY = "m010:bedroom";

/** Reads are a single SELECT. Expiry is applied in memory and persisted by the next command or heartbeat. */
export async function peekBedroom(): Promise<BedroomState> {
  const [row] = await db.select().from(worldState).where(eq(worldState.key, BEDROOM_KEY));
  return tick(readBedroom(row?.value), Date.now()).state;
}

export async function runBedroom(role: Role, cmd: Command): Promise<{ state: BedroomState; error?: Refusal }> {
  // Most pings change nothing: answer them without a transaction or a write.
  if (cmd.type === "ping") {
    const [row] = await db.select().from(worldState).where(eq(worldState.key, BEDROOM_KEY));
    const out = apply(readBedroom(row?.value), role, cmd, Date.now());
    if (!out.changed) return { state: out.state, error: out.error };
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(735920, 10)`);
    const [row] = await tx.select().from(worldState).where(eq(worldState.key, BEDROOM_KEY)).for("update");
    const now = Date.now();
    const out = apply(readBedroom(row?.value), role, cmd, now);
    if (out.changed) {
      const set = { value: out.state, updatedAt: new Date(now) };
      await tx.insert(worldState).values({ key: BEDROOM_KEY, ...set }).onConflictDoUpdate({ target: worldState.key, set });
    }
    return { state: out.state, error: out.error };
  });
}
