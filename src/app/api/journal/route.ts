import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { journalEntries, players } from "@/db/schema";
import { T } from "@/i18n/tn";
import { getMe } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getMe();
  if (!me) return Response.json({ error: T.err.unauthorized }, { status: 401 });
  const rows = await db
    .select({ id: journalEntries.id, title: journalEntries.title, body: journalEntries.body, at: journalEntries.createdAt, authorId: journalEntries.authorId, author: players.name })
    .from(journalEntries)
    .innerJoin(players, eq(players.id, journalEntries.authorId))
    .orderBy(desc(journalEntries.id))
    .limit(100);
  return Response.json({ entries: rows.map((r) => ({ id: r.id, title: r.title, body: r.body, at: r.at.getTime(), author: r.author, mine: r.authorId === me.id })) });
}

export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return Response.json({ error: T.err.unauthorized }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { title?: string; body?: string };
  const title = (b.title ?? "").toString().trim().slice(0, 80);
  const body = (b.body ?? "").toString().trim().slice(0, 2000);
  if (!title || !body) return Response.json({ error: T.err.entries }, { status: 400 });
  await db.insert(journalEntries).values({ authorId: me.id, title, body });
  return Response.json({ ok: true });
}
