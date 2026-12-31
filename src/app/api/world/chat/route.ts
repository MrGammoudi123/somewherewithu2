import { db } from "@/db";
import { messages } from "@/db/schema";
import { T } from "@/i18n/tn";
import { getMe } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return Response.json({ error: T.err.unauthorized }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { text?: string };
  const text = (b.text ?? "").toString().trim().slice(0, 240);
  if (!text) return Response.json({ error: T.err.empty }, { status: 400 });
  await db.insert(messages).values({ playerId: me.id, text });
  return Response.json({ ok: true });
}
