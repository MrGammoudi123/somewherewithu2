import { createHash } from "node:crypto";
import { and, eq, like, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";

/**
 * Sign-in throttling that every server instance agrees on, because it is kept in the database.
 * Each address gets eight wrong codes in ten minutes. A flood from many addresses only slows
 * answers down: it must never be able to lock the two of them out of their own world.
 */
export const LIMIT = 8;
const WINDOW_MS = 10 * 60_000, FLOOD = 50;
const PREFIX = "m008:throttle:", ALL = PREFIX + "all";
const keyFor = (ip: string) => PREFIX + createHash("sha256").update(ip).digest("hex").slice(0, 24);

/** Trust only the active hosting provider's client address header. */
export const clientIp = (req: Request) => {
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) {
    // Vercel edge overwrites the forwarded address to prevent client spoofing.
    return req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  }
  if (process.env.NETLIFY === "true" || process.env.CONTEXT) {
    return req.headers.get("x-nf-client-connection-ip")?.trim() || "unknown";
  }
  // Local integration harness supplies an explicit simulated client address.
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
};

async function count(key: string): Promise<number> {
  const [row] = await db.select().from(worldState).where(eq(worldState.key, key)).limit(1);
  const v = row?.value as { n?: number; reset?: number } | undefined;
  return v?.reset && v.reset > Date.now() ? v.n ?? 0 : 0;
}

async function bump(key: string) {
  const now = Date.now(), fresh = { n: 1, reset: now + WINDOW_MS };
  await db.insert(worldState).values({ key, value: fresh, updatedAt: new Date(now) }).onConflictDoUpdate({
    target: worldState.key,
    set: {
      value: sql`case when (${worldState.value}->>'reset')::bigint > ${now} then jsonb_build_object('n', (${worldState.value}->>'n')::int + 1, 'reset', (${worldState.value}->>'reset')::bigint) else ${JSON.stringify(fresh)}::jsonb end`,
      updatedAt: new Date(now),
    },
  });
}

export const tooManyAttempts = async (ip: string) => (await count(keyFor(ip))) >= LIMIT;

export async function recordFailure(ip: string) {
  await Promise.all([bump(keyFor(ip)), bump(ALL)]);
  await db.delete(worldState).where(and(like(worldState.key, PREFIX + "%"), lt(worldState.updatedAt, new Date(Date.now() - 86_400_000))));
  if ((await count(ALL)) > FLOOD) await new Promise((r) => setTimeout(r, 2000));
}
