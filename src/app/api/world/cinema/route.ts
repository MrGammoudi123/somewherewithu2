import { eq } from "drizzle-orm";
import { db } from "@/db";
import { presence } from "@/db/schema";
import { roomAt } from "@/game/rooms";
import { errText, T } from "@/i18n/tn";
import type { Role } from "@/lib/activities";
import { getMe } from "@/lib/auth";
import { parseEnvelope, viewCinema } from "@/lib/cinema";
import { runCinema } from "@/lib/cinema-server";
import { crossSite, refused } from "@/lib/guard";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** The shared screen. Clients send intentions; only the server changes what is playing. */
export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const t1 = Date.now();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const env = parseEnvelope(await req.json().catch(() => null));
  if (!env) return json({ error: T.err.cinemaRequest }, 400);
  // The remote control only works from inside the room, judged by the stored position.
  const [pos] = await db.select().from(presence).where(eq(presence.playerId, me.id)).limit(1);
  if (!pos || roomAt(pos)?.id !== "cinema-in") return json({ error: T.err.cinemaFar, code: "far" }, 409);
  const out = await runCinema(env, me.role as Role);
  const body = { cinema: viewCinema(out.state), t1, t2: Date.now() };
  return out.ok ? json({ ok: true, ...body }) : json({ error: errText(out.error), code: out.error, ...body }, 409);
}
