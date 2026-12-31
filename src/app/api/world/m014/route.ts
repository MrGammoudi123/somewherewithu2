/**
 * M014 progress. Uses the existing key/value table (no migration): one row per person and one for
 * the owner's words. Signed-in players only; story content only after the server's own midnight.
 */
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { T } from "@/i18n/tn";
import { worldState } from "@/db/schema";
import { releaseRows } from "@/manual/release";
import { getMe } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";
import { RELEASE } from "@/manual/release";
import { eventTime } from "@/lib/midnight-server";
import { privateLines } from "@/m012/server";
import * as content from "@/m014/content";
import { apply, cleanWords, readProgress, type Role, type Words } from "@/m014/state";
import { viewFor } from "@/m014/view";

export const dynamic = "force-dynamic";
const KEY: Record<Role, string> = { host: "m014:host", guest: "m014:guest" };
const WORDS = "m014:words";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function snapshot(req: Request, role: Role) {
  const rows = await db.select().from(worldState).where(inArray(worldState.key, [KEY.host, KEY.guest, WORDS, RELEASE]));
  const read = (k: string) => rows.find((r) => r.key === k)?.value;
  return viewFor({
    content, role, now: Date.now(), eventAt: eventTime(req, rows), words: (read(WORDS) ?? {}) as Words, // The couple's own flower line from M012, if the owner configured one; never a placeholder.
    motif: process.env.SWY_M012_PRIVATE_LINES ? privateLines().flower : undefined,
    me: readProgress(read(KEY[role])), mate: readProgress(read(KEY[role === "host" ? "guest" : "host"])),
  });
}

/** A database hiccup answers plainly, so the client keeps what it has and tries again later. */
const busy = (e: unknown) => { console.error("[m014]", e instanceof Error ? e.name : "error"); return json({ code: "busy" }, 503); };

export async function GET(req: Request) {
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  try { return json(await snapshot(req, me.role as Role)); } catch (e) { return busy(e); }
}

export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const role = me.role as Role;
  const body = (await req.json().catch(() => null)) as { type?: string; words?: unknown } | null;
  if (!body || typeof body.type !== "string") return json({ code: "bad" }, 400);

  try {
    if (body.type === "words") {
      if (role !== "host") return json({ code: "locked" }, 403);
      const set = { value: cleanWords(body.words), updatedAt: new Date() };
      await db.insert(worldState).values({ key: WORDS, ...set }).onConflictDoUpdate({ target: worldState.key, set });
      return json(await snapshot(req, role));
    }

    const at = eventTime(req, await releaseRows()), now = Date.now(), eligible = at !== null && now >= at;
    if (!eligible) return json({ code: "locked" }, 403);
    // Row lock: two tabs or a retried request are applied one after the other, never merged over.
    const out = await db.transaction(async (tx) => {
      await tx.insert(worldState).values({ key: KEY[role], value: {} }).onConflictDoNothing();
      const [row] = await tx.select().from(worldState).where(eq(worldState.key, KEY[role])).for("update");
      const [other] = await tx.select().from(worldState).where(eq(worldState.key, KEY[role === "host" ? "guest" : "host"]));
      const result = apply(readProgress(row.value), body, { role, now, eligible, mate: readProgress(other?.value) });
      if (result.ok && result.changed) await tx.update(worldState).set({ value: result.state, updatedAt: new Date() }).where(eq(worldState.key, KEY[role]));
      return result;
    });
    if (!out.ok) return json({ code: out.code }, 409);
    return json(await snapshot(req, role));
  } catch (e) { return busy(e); }
}
