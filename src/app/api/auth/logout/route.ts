import { destroySession } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (crossSite(req)) return refused();
  await destroySession();
  return Response.json({ ok: true });
}
