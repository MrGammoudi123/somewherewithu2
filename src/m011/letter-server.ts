import { eq } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";

/** Reads only the letter row. The caller has already applied the release gate. */
export async function readLetter(): Promise<string> {
  const [row] = await db.select({ value: worldState.value }).from(worldState).where(eq(worldState.key, "m0072:memory:finale")).limit(1);
  return (row?.value as { message?: string } | undefined)?.message ?? "";
}
