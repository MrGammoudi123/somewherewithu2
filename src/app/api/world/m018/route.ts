import { eq } from "drizzle-orm";
import { db } from "@/db";
import { players, presence } from "@/db/schema";
import { blocked } from "@/game/rooms";
import { T } from "@/i18n/tn";
import { releaseRows } from "@/manual/release";
import { getMe } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";
import { PARTNER_TIMEOUT_MS } from "@/lib/world";
import { locked } from "@/m018/server";
import { releasedAt } from "@/manual/release";
import { quietWindow } from "@/m018/weather";
import { apply, type Cmd, type Place, type Role } from "@/m018/state";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  if (quietWindow(Date.now(), releasedAt(await releaseRows()))) return json({ code: "place" }, 423);
  const text = await req.text().catch(() => "");
  if (text.length > 8000) return json({ code: "bad" }, 413);
  let cmd: Cmd | null = null;
  try { cmd = JSON.parse(text) as Cmd; } catch { /* refused below */ }
  if (!cmd || typeof cmd.type !== "string") return json({ code: "bad" }, 400);

  // Where each of them is comes from stored presence, never from the request.
  const rows = await db.select({ p: players, at: presence }).from(players).leftJoin(presence, eq(presence.playerId, players.id));
  const now = Date.now();
  const place = (mine: boolean): Place => {
    const at = rows.find((r) => (r.p.id === me.id) === mine)?.at;
    return at ? { online: now - at.updatedAt.getTime() < PARTNER_TIMEOUT_MS, zone: at.zone, x: at.x, y: at.y } : { online: false, zone: "", x: -1e6, y: -1e6 };
  };
  const command = cmd;
  const out = await locked(async (state, save) => {
    const result = apply(state, command, me.role as Role, { now, me: place(true), partner: place(false), walkable: (x, y) => !blocked({ x, y }) });
    if (result.ok && result.event !== "duplicate") await save(result.state);
    return result;
  });
  if (!out.ok) return json({ code: out.code }, 409);
  return json({ ok: true, event: out.event, state: { ...out.state, seen: [] } });
}
