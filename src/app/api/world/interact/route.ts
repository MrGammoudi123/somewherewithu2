import { randomUUID } from "node:crypto";
import { errText, T } from "@/i18n/tn";
import { countFlower } from "@/lib/activities-server";
import { getMe, getPartner } from "@/lib/auth";
import { parseReaction, viewReaction } from "@/lib/reactions";
import { runReaction } from "@/lib/reactions-server";
import { crossSite, refused } from "@/lib/guard";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Shared reactions. Anything that involves the other person needs their consent; the reply always
 * carries the current state, so the sender never has to guess what happened.
 */
export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  const t1 = Date.now();
  const me = await getMe();
  if (!me) return json({ error: T.err.unauthorized }, 401);
  const partner = await getPartner(me);
  const env = parseReaction(await req.json().catch(() => null), randomUUID);
  if (!partner || !env) return json({ error: T.err.generic }, 400);
  const out = await runReaction(env, me, partner);
  const reply = { reaction: viewReaction(out.state), t1, t2: Date.now() };
  if (!out.ok) return json({ error: errText(out.error, partner.name), code: out.error, ...reply }, 409);
  if (out.ledger.some((l) => l.kind === "flower" && l.status === "accepted")) await countFlower();
  return json({ ok: true, ...reply });
}
