import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { players, presence, sessions, type Appearance } from "@/db/schema";
import { SPAWNS, TILE } from "@/game/map";
import { hashWithSecret, invitationDiagnostics, readInvitationConfig, sessionSecret, weakInvitations } from "@/lib/invitation-config";

export const COOKIE = "swy_session";
const SESSION_DAYS = 120; // the world stays open throughout 2027

export const hashSecret = (v: string) => hashWithSecret(v, sessionSecret());

export const DEFAULT_APPEARANCE: Record<"host" | "guest", Appearance> = {
  host: { skin: "#f0c39a", hair: "#3b2a2a", hairStyle: "short", outfit: "#4f7cd9" },
  guest: { skin: "#f4cfb0", hair: "#5a2e2e", hairStyle: "long", outfit: "#e0709a" },
};

let seeding: Promise<void> | null = null;
/**
 * Server-only reconciliation, once per running process (restart after env edits).
 * Existing players are identified by role; ONLY invite_hash is changed.
 * Both roles are validated first, then synchronized atomically under a DB lock.
 */
export function ensureSeeded(): Promise<void> {
  seeding ??= (async () => {
    console.info("[invitations] runtime configuration", invitationDiagnostics());
    const weak = weakInvitations();
    if (weak.length) console.warn(`[invitations] short code for: ${weak.join(", ")}. Consider 16+ random characters.`);
    const defs = readInvitationConfig();
    const result = await db.transaction(async (tx) => {
      // Serialize concurrent starts (including first-time seeding) across workers.
      await tx.execute(sql`select pg_advisory_xact_lock(735920, 1)`);
      const existing = await tx.select({
        id: players.id, role: players.role, inviteHash: players.inviteHash,
      }).from(players);
      if (existing.some((p) => p.role !== "host" && p.role !== "guest")) {
        throw new Error("Unexpected player role; refusing invitation synchronization");
      }
      const result: Record<"host" | "guest", "matched" | "rotated" | "created"> = {
        host: "matched",
        guest: "matched",
      };
      for (const role of ["host", "guest"] as const) {
        const d = defs[role];
        const current = existing.find((p) => p.role === role);
        if (current) {
          if (current.inviteHash !== d.hash) {
            await tx.update(players).set({ inviteHash: d.hash }).where(eq(players.id, current.id));
            result[role] = "rotated";
          }
        } else {
          const [p] = await tx.insert(players).values({
            role, name: d.name, inviteHash: d.hash, appearance: DEFAULT_APPEARANCE[role],
          }).returning({ id: players.id });
          const spawn = SPAWNS[role];
          await tx.insert(presence).values({
            playerId: p.id, x: spawn.tx * TILE, y: spawn.ty * TILE, zone: "arrival",
          });
          result[role] = "created";
        }
      }
      return result;
    });
    console.info("[invitations] reconciliation complete", result);
  })().catch(() => {
    seeding = null;
    // Driver errors can contain query parameters. Do not log or rethrow them.
    console.error("[invitations] reconciliation failed; check configuration and database connectivity/schema");
    throw new Error("Invitation synchronization unavailable");
  });
  return seeding;
}

export async function createSession(playerId: number) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: hashSecret(token), playerId, expiresAt: expires });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Secure unless somebody explicitly says otherwise for a local http run.
    secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE !== "false" : process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashSecret(token)));
  jar.delete(COOKIE);
}

export type Me = typeof players.$inferSelect;

export async function getMe(): Promise<Me | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ p: players })
    .from(sessions)
    .innerJoin(players, eq(players.id, sessions.playerId))
    .where(and(eq(sessions.tokenHash, hashSecret(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.p ?? null;
}

export async function getPartner(me: Me) {
  const rows = await db.select().from(players).where(eq(players.role, me.role === "host" ? "guest" : "host")).limit(1);
  return rows[0] ?? null;
}

export const publicPlayer = (p: Me) => ({ id: p.id, role: p.role, name: p.name, appearance: p.appearance, onboarded: p.onboarded });
