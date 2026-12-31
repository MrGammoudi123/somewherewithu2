import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { presence, worldState } from "@/db/schema";
import { nearSpot } from "@/game/rooms";
import { errText, T } from "@/i18n/tn";
import { applyAct, KEYS, readWorld, viewFor, type Act, type Role } from "@/lib/activities";
import { getMe } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Café, question cards, garden and home. The client sends an intention; the server owns the result. */
export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const act = (await req.json().catch(() => null)) as Act | null;
  if (!act || typeof act.type !== "string") return json({ error: T.err.generic }, 400);
  const role = me.role as Role;
  const [pos] = await db.select().from(presence).where(eq(presence.playerId, me.id)).limit(1);
  if (!pos) return json({ error: T.err.far }, 409);

  return db.transaction(async (tx) => {
    // Two people act at the same moment here by design: serialize read-modify-write.
    await tx.execute(sql`select pg_advisory_xact_lock(735920, 2)`);
    const world = readWorld(await tx.select().from(worldState).where(sql`${worldState.key} like 'm0072:%' and ${worldState.key} not like 'm0072:memory:%'`));
    const before = JSON.stringify(world);
    const out = applyAct(world, act, { role, now: Date.now(), near: (s) => nearSpot(pos, s), deckSize: T.deck.length });
    if (!out.ok) return json({ error: errText(out.error), code: out.error, world: viewFor(world, role) }, 409);
    if (JSON.stringify(world) !== before) {
      const row = { value: world[out.key], updatedAt: new Date() };
      await tx.insert(worldState).values({ key: KEYS[out.key], ...row }).onConflictDoUpdate({ target: worldState.key, set: row });
    }
    return json({ ok: true, event: out.event, world: viewFor(world, role) });
  });
}
