import { eq } from "drizzle-orm";
import { db } from "@/db";
import { players, presence, type Appearance } from "@/db/schema";
import { T } from "@/i18n/tn";
import { getMe, getPartner, publicPlayer } from "@/lib/auth";
import { relationshipInfo } from "@/lib/relationship-server";
import { crossSite, refused } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getMe();
  if (!me) return Response.json({ error: T.err.unauthorized }, { status: 401 });
  const partner = await getPartner(me);
  const [pos] = await db.select().from(presence).where(eq(presence.playerId, me.id)).limit(1);
  return Response.json({
    relationship: relationshipInfo(),
    me: publicPlayer(me),
    partner: partner ? { name: partner.name, appearance: partner.appearance, role: partner.role } : null,
    position: pos ? { x: pos.x, y: pos.y, dir: pos.dir } : null,
  });
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Save name + appearance (the character creator). */
export async function PUT(req: Request) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return Response.json({ error: T.err.unauthorized }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { name?: string; appearance?: Appearance };
  const name = (b.name ?? "").toString().trim().slice(0, 20);
  const a = b.appearance;
  if (!name || !a || ![a.skin, a.hair, a.outfit].every((c) => typeof c === "string" && HEX.test(c)) || !["short", "long", "bun", "curly"].includes(a.hairStyle)) {
    return Response.json({ error: T.creator.needName }, { status: 400 });
  }
  const accessory = (["jasmine", "glasses", "scarf"] as const).find((x) => x === a.accessory) ?? "none";
  await db
    .update(players)
    .set({ name, onboarded: true, appearance: { skin: a.skin, hair: a.hair, outfit: a.outfit, hairStyle: a.hairStyle, accessory } })
    .where(eq(players.id, me.id));
  return Response.json({ ok: true });
}
