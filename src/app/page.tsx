import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { presence } from "@/db/schema";
import App from "@/components/App";
import type { Info } from "@/components/GameView";
import { T } from "@/i18n/tn";
import { getMe, getPartner, publicPlayer } from "@/lib/auth";
import { relationshipInfo } from "@/lib/relationship-server";

export const dynamic = "force-dynamic";

async function load(): Promise<{ initial: Info | null; notice?: string }> {
  try {
    // Signed-out visitors cause no database work at all; invitations reconcile at sign-in.
    const me = await getMe();
    if (!me) return { initial: null };
    const partner = await getPartner(me);
    const [pos] = await db.select().from(presence).where(eq(presence.playerId, me.id)).limit(1);
    return {
      initial: {
        relationship: relationshipInfo(),
        me: publicPlayer(me) as Info["me"],
        partner: partner ? { name: partner.name, appearance: partner.appearance, role: partner.role } : null,
        position: pos ? { x: pos.x, y: pos.y, dir: pos.dir as "up" | "down" | "left" | "right" } : null,
      },
    };
  } catch {
    // Still fails closed: login is refused too. The visitor sees a calm message, not an error page.
    return { initial: null, notice: T.err.service };
  }
}

export default async function HomePage() {
  if (process.env.SWY_REVIEW_BUILD === "true") redirect("/rehearsal-preview");
  return <App {...await load()} />;
}
