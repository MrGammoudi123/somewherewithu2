import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { presence, worldState } from "@/db/schema";
import { getMe } from "@/lib/auth";
import { RELEASE } from "@/manual/release";
import { REHEARSAL_MS, rehearsalAllowed, type MidnightState, type Role } from "@/lib/midnight";

import { LANTERN_KEYS, midnightState, rehearsal } from "@/lib/midnight-server";
import { T } from "@/i18n/tn";
import { PARTNER_TIMEOUT_MS } from "@/lib/world";
import { crossSite, refused } from "@/lib/guard";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
async function state(req: Request): Promise<MidnightState> {
  if (rehearsalAllowed(process.env, req.url)) return midnightState(req, []);
  return midnightState(req, await db.select({ key: worldState.key, value: worldState.value }).from(worldState).where(inArray(worldState.key, [...Object.values(LANTERN_KEYS), RELEASE])));
}
export async function GET(req: Request) {
  if (!await getMe()) return json({ error: T.err.unauthorized }, 401);
  return json(await state(req));
}
export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me || (me.role !== "host" && me.role !== "guest")) return json({ error: T.err.unauthorized }, 401);
  const body = await req.json().catch(() => null) as { action?: unknown } | null;
  const isRehearsal = rehearsalAllowed(process.env, req.url);
  if (body?.action === "start") {
    if (!isRehearsal || me.role !== "host") return json({ error: T.err.rehearsal }, 403);
    const r = rehearsal();
    // One shared target per local server run. Repeated clicks do not reset it.
    r.at ??= Date.now() + REHEARSAL_MS;
    return json(await state(req));
  }
  if (body?.action !== "light") return json({ error: T.err.generic }, 400);
  const eventAt = (await state(req)).eventAt;
  if (eventAt === null || Date.now() >= eventAt) return json({ error: T.err.ceremony }, 409);
  const [pos] = await db.select().from(presence).where(eq(presence.playerId, me.id));
  // Actual last synced coordinates around the central bridge, not a client zone string.
  if (!pos || Date.now() - pos.updatedAt.getTime() > PARTNER_TIMEOUT_MS ||
      pos.x < 28 * 16 || pos.x >= 32 * 16 || pos.y < 35 * 16 || pos.y >= 41 * 16) {
    return json({ error: T.err.bridge }, 409);
  }
  if (Date.now() >= eventAt) return json({ error: T.err.ceremony }, 409);
  if (isRehearsal) rehearsal().lit[me.role] = true;
  else await db.insert(worldState).values({ key: LANTERN_KEYS[me.role], value: true }).onConflictDoNothing();
  return json(await state(req));
}
