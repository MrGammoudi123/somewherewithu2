import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { players, presence, worldState } from "@/db/schema";
import { T } from "@/i18n/tn";
import { releaseRows } from "@/manual/release";
import { getMe } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";
import { galleryUnlocked } from "@/lib/midnight-server";
import { PARTNER_TIMEOUT_MS } from "@/lib/world";
import { locked, privateLines } from "@/m012/server";
import { apply, LIVE_KEY, NOTE_MAX, NOTE_PREFIX, readLive, type Cmd, type Place, type Role } from "@/m012/state";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const readState = async () => readLive((await db.select().from(worldState).where(eq(worldState.key, LIVE_KEY)).limit(1))[0]?.value, Date.now());

export async function GET(req: Request) {
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const url = new URL(req.url), part = url.searchParams.get("part");
  if (part === "lines") {
    // The morning's line stays on the server until the New Year has really arrived.
    const lines = privateLines();
    return json({ lines: { ...lines, sunrise: galleryUnlocked(req, await releaseRows()) ? lines.sunrise : "" } });
  }
  if (part === "note") {
    // A note is read by its writer, or by the other one once it has been picked up.
    const id = url.searchParams.get("id") ?? "";
    const gift = (await readState()).gifts.find((g) => g.id === id);
    if (!gift || (gift.from !== me.role && gift.collected === null)) return json({ error: T.err.locked }, 403);
    const row = (await db.select().from(worldState).where(eq(worldState.key, NOTE_PREFIX + id)).limit(1))[0];
    return json({ note: (row?.value as { text?: string } | undefined)?.text ?? "" });
  }
  return json({ state: await readState() });
}

export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const body = (await req.json().catch(() => null)) as (Cmd & { note?: unknown }) | null;
  if (!body || typeof body.type !== "string") return json({ code: "bad" }, 400);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, NOTE_MAX) : "";
  const cmd = body.type === "gift" ? { type: "gift" as const, id: String(body.id), kind: body.kind, noted: !!note } : body;

  // Where each of them really is comes from stored presence, never from the request.
  const rows = await db.select({ p: players, at: presence }).from(players).leftJoin(presence, eq(presence.playerId, players.id));
  const now = Date.now();
  const place = (mine: boolean): Place => {
    const at = rows.find((r) => (r.p.id === me.id) === mine)?.at;
    return at ? { online: now - at.updatedAt.getTime() < PARTNER_TIMEOUT_MS, zone: at.zone, x: at.x, y: at.y } : { online: false, zone: "", x: -1e6, y: -1e6 };
  };

  const eligible = galleryUnlocked(req, await releaseRows());
  const result = await locked(async (tx, live, save) => {
    const out = apply(live, cmd, me.role as Role, { now, me: place(true), partner: place(false), eligible });
    if (!out.ok) return out;
    if (out.event !== "duplicate") {
      await save(out.state);
      // The id is new (checked above), so this can never overwrite somebody's unread words.
      if (cmd.type === "gift" && note) await tx.insert(worldState).values({ key: NOTE_PREFIX + cmd.id, value: { text: note }, updatedAt: new Date() }).onConflictDoNothing();
      if (out.removed.length) await tx.delete(worldState).where(inArray(worldState.key, out.removed.map((id) => NOTE_PREFIX + id)));
    }
    return out;
  });
  if (!result.ok) return json({ code: result.code }, result.code === "locked" ? 403 : 409);
  return json({ ok: true, event: result.event, state: result.state, awayMs: result.awayMs });
}
