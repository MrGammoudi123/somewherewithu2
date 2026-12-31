import { eq } from "drizzle-orm";
import { db } from "@/db";
import { players } from "@/db/schema";
import { T } from "@/i18n/tn";
import { createSession, ensureSeeded, hashSecret } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";
import { clientIp, recordFailure, tooManyAttempts } from "@/lib/throttle";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const ip = clientIp(req);
  const body = (await req.json().catch(() => ({}))) as { code?: string } | null;
  const rawCode = typeof body?.code === "string" ? body.code : "";
  const code = rawCode.trim();
  try {
    if (await tooManyAttempts(ip)) return Response.json({ error: T.err.tooMany }, { status: 429 });
    if (code.length < 4 || rawCode.length > 80) {
      await recordFailure(ip);
      return Response.json({ error: T.err.badCode }, { status: 401 });
    }
    await ensureSeeded();
    const rows = await db.select().from(players).where(eq(players.inviteHash, hashSecret(code))).limit(1);
    if (!rows[0]) {
      await recordFailure(ip);
      return Response.json({ error: T.err.badCode }, { status: 401 });
    }
    await createSession(rows[0].id);
    return Response.json({ ok: true });
  } catch {
    // Do not expose DB errors (which may include hashed query parameters).
    return Response.json({ error: T.err.service }, { status: 503 });
  }
}
