import { db } from "@/db";
import { players } from "@/db/schema";
import { T } from "@/i18n/tn";
import { getMe } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";
import { runBedroom, peekBedroom } from "@/m010/bedroom/server";
import { parseCommand, type Role } from "@/m010/bedroom/state";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * GET: a light look (used from Darna to see whether the other one is in the bedroom).
 * POST: one command; "ping" is the heartbeat while the bedroom is open.
 */
export async function GET(req: Request) {
  return handle(req, null);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const cmd = parseCommand(body);
  if (!cmd) return Response.json({ error: T.err.generic }, { status: 400, headers: NO_STORE });
  return handle(req, cmd);
}

async function handle(req: Request, cmd: ReturnType<typeof parseCommand>) {
  if (crossSite(req)) return refused();
  const me = await getMe();
  if (!me) return Response.json({ error: T.err.unauthorized }, { status: 401, headers: NO_STORE });
  const role = me.role as Role;
  const out = cmd ? await runBedroom(role, cmd) : { state: await peekBedroom(), error: undefined };
  // Names and looks only change from the character creator: send them on join and on a plain look.
  const withPlayers = !cmd || cmd.type === "join";
  const people = withPlayers ? await db.select({ role: players.role, name: players.name, appearance: players.appearance }).from(players) : null;
  const { ops: _ops, ...state } = out.state;
  void _ops;
  return Response.json(
    { role, state, now: Date.now(), error: out.error, ...(people ? { people: Object.fromEntries(people.map((p) => [p.role, { name: p.name, appearance: p.appearance }])) } : {}) },
    { headers: NO_STORE },
  );
}
