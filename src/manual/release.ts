import { eq } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";

export const RELEASE = "m007:2027:manual-start";
type Row = { key: string; value?: unknown };

export function releasedAt(rows: readonly Row[]) {
  const value = rows.find((row) => row.key === RELEASE)?.value;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

export async function releaseRows() {
  return db
    .select({ key: worldState.key, value: worldState.value })
    .from(worldState)
    .where(eq(worldState.key, RELEASE))
    .limit(1);
}
