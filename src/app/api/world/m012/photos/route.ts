import { eq, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import { T } from "@/i18n/tn";
import { getMe } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";
import { checkPhoto, PHOTO_LIMIT } from "@/m012/photo-rules";
import { PHOTO_PREFIX } from "@/m012/state";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
type Stored = { image: string; caption: string; by: string; at: number };

/** The album list carries no images; each picture is fetched only when its page is open. */
export async function GET(req: Request) {
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const row = (await db.select().from(worldState).where(eq(worldState.key, PHOTO_PREFIX + id)).limit(1))[0];
    return row ? json(row.value) : json({ code: "missing" }, 404);
  }
  const rows = await db.select({
    key: worldState.key,
    caption: sql<string>`${worldState.value}->>'caption'`,
    by: sql<string>`${worldState.value}->>'by'`,
    at: sql<string>`${worldState.value}->>'at'`,
  }).from(worldState).where(like(worldState.key, PHOTO_PREFIX + "%"));
  return json({ limit: PHOTO_LIMIT, photos: rows.map((r) => ({ id: r.key.slice(PHOTO_PREFIX.length), caption: r.caption, by: r.by, at: Number(r.at) })).sort((a, b) => b.at - a.at) });
}

export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  if (Number(req.headers.get("content-length") ?? 0) > 200_000) return json({ code: "large" }, 413);
  const checked = checkPhoto(await req.json().catch(() => null));
  if (!checked.ok) return json({ code: checked.code }, 400);
  const { id, image, caption } = checked;
  const value: Stored = { image, caption, by: me.role, at: Date.now() };
  return db.transaction(async (tx) => {
    // One album writer at a time, so two phones cannot both take the last place.
    await tx.execute(sql`select pg_advisory_xact_lock(735920, 12)`);
    const keys = await tx.select({ key: worldState.key }).from(worldState).where(like(worldState.key, PHOTO_PREFIX + "%"));
    if (keys.some((k) => k.key === PHOTO_PREFIX + id)) return json({ ok: true, event: "duplicate" });
    if (keys.length >= PHOTO_LIMIT) return json({ code: "full" }, 409);
    await tx.insert(worldState).values({ key: PHOTO_PREFIX + id, value, updatedAt: new Date() });
    return json({ ok: true });
  });
}

export async function DELETE(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[\w-]{8,40}$/.test(id)) return json({ code: "bad" }, 400);
  // Only the person who took a picture can remove it.
  const removed = await db.delete(worldState).where(sql`${worldState.key} = ${PHOTO_PREFIX + id} and ${worldState.value}->>'by' = ${me.role}`).returning({ key: worldState.key });
  return removed.length ? json({ ok: true }) : json({ code: "notyours" }, 403);
}
