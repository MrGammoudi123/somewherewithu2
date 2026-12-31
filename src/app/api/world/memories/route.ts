import { like, sql } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import { GALLERY_FRAMES } from "@/game/gallery";
import { T } from "@/i18n/tn";
import { releaseRows } from "@/manual/release";
import { getMe } from "@/lib/auth";
import { galleryUnlocked } from "@/lib/midnight-server";
import { crossSite, refused } from "@/lib/guard";
import { readLetter } from "@/m011/letter-server";

export const dynamic = "force-dynamic";
const PREFIX = "m0072:memory:";
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const PHOTO_MAX = 420_000; // ~310 kB image after in-browser resizing
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
type Memory = { caption?: string; photo?: string | null; message?: string };

/**
 * Private captions, photos and the midnight letter. They live only in the couple's database.
 * Before midnight the host may prepare them; the guest gets nothing, not even a hint.
 */
export async function GET(req: Request) {
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const unlocked = galleryUnlocked(req, await releaseRows());
  if (!unlocked && me.role !== "host") return json({ error: T.err.locked }, 403);
  // Same session and release checks as above; the finale does not need three photographs.
  if (req.headers.get("x-swy-part") === "letter") return json({ unlocked, message: await readLetter() });
  const rows = await db.select().from(worldState).where(like(worldState.key, PREFIX + "%"));
  const read = (id: string) => (rows.find((r) => r.key === PREFIX + id)?.value ?? {}) as Memory;
  return json({
    unlocked,
    message: read("finale").message ?? "",
    frames: Object.fromEntries(GALLERY_FRAMES.map((f) => [f.id, { caption: read(f.id).caption ?? "", photo: read(f.id).photo ?? null }])),
  });
}

export async function PUT(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  if (!galleryUnlocked(req, await releaseRows()) && me.role !== "host") return json({ error: T.err.locked }, 403);
  const b = (await req.json().catch(() => null)) as { id?: string; caption?: unknown; photo?: unknown; message?: unknown } | null;
  const isFrame = GALLERY_FRAMES.some((f) => f.id === b?.id);
  if (!b || (!isFrame && b.id !== "finale")) return json({ error: T.err.generic }, 400);
  if (b.id === "finale" && me.role !== "host") return json({ error: T.err.host }, 403);
  const key = PREFIX + b.id;
  // Only the fields being changed are written, merged inside the database: a caption saved on one
  // phone can no longer erase a photo saved at the same moment on the other.
  const next: Memory = {};
  if (b.id === "finale") next.message = String(b.message ?? "").trim().slice(0, 1200);
  else {
    if (typeof b.caption === "string") next.caption = b.caption.trim().slice(0, 300);
    if (b.photo === null) next.photo = null;
    else if (b.photo !== undefined) {
      if (typeof b.photo !== "string" || b.photo.length > PHOTO_MAX || !PHOTO.test(b.photo)) return json({ error: T.err.photo }, 400);
      next.photo = b.photo;
    }
  }
  await db.insert(worldState).values({ key, value: next, updatedAt: new Date() }).onConflictDoUpdate({
    target: worldState.key,
    set: { value: sql`${worldState.value} || ${JSON.stringify(next)}::jsonb`, updatedAt: new Date() },
  });
  return json({ ok: true });
}
