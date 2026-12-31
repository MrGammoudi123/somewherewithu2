import { showErrors } from "@/manual/words";
import { validShowCode } from "@/manual/pin";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { worldState } from "@/db/schema";
import { getMe, hashSecret } from "@/lib/auth";
import { crossSite, refused } from "@/lib/guard";
import { midnightState } from "@/lib/midnight-server";
import { rehearsalAllowed } from "@/lib/midnight";
import { clientIp, recordFailure, tooManyAttempts } from "@/lib/throttle";
import { RELEASE, releaseRows } from "@/manual/release";

export const dynamic = "force-dynamic";
const PASSWORD = "m007:2027:show-password";
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const deny = () => json({ error: showErrors.unavailable }, 403);
const passwordRow = async () =>
  (await db.select({ value: worldState.value }).from(worldState).where(eq(worldState.key, PASSWORD)).limit(1))[0];
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
export async function GET(req: Request) {
  if ((await getMe())?.role !== "host" || rehearsalAllowed(process.env, req.url)) return deny();
  return json({ configured: !!(await passwordRow()) });
}
export async function POST(req: Request) {
  if (crossSite(req) || req.headers.get("sec-fetch-site") === "same-site") return refused();
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return deny();
  const me = await getMe();
  if (me?.role !== "host" || rehearsalAllowed(process.env, req.url)) return deny();
  const body = await req.json().catch(() => null);
  const code = body?.code;
  if (!validShowCode(code))
    return json({ error: showErrors.length }, 400);
  const ip = "new-year:" + clientIp(req);
  if (await tooManyAttempts(ip)) return json({ error: showErrors.limit }, 429);
  try {
    if (body.action === "setup") {
      if (hashSecret(code.trim()) === me.inviteHash)
        return json({ error: showErrors.different }, 400);
      if (await passwordRow()) return json({ configured: true }, 409);
      const salt = randomBytes(16);
      const digest = await derive(code, salt);
      // This private row is deliberately absent from all sync and world views.
      const created = await db
        .insert(worldState)
        .values({
          key: PASSWORD,
          value: { salt: salt.toString("hex"), digest: digest.toString("hex") },
          updatedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ key: worldState.key });
      return json({ configured: true }, created.length ? 201 : 409);
    }
    if (body.action !== "launch") return deny();
    const credential = (await passwordRow())?.value as { salt: string; digest: string } | undefined;
    if (!credential) return deny();
    const key = await derive(code, Buffer.from(credential.salt, "hex"));
    if (!timingSafeEqual(key, Buffer.from(credential.digest, "hex"))) {
      await recordFailure(ip);
      return json({ error: showErrors.incorrect }, 403);
    }
    const now = Date.now();
    // Retries and simultaneous tabs always observe the first successful start.
    await db
      .insert(worldState)
      .values({ key: RELEASE, value: now + 5000, updatedAt: new Date(now) })
      .onConflictDoNothing();
    return json(midnightState(req, await releaseRows()));
  } catch {
    return json({ error: showErrors.retry }, 503);
  }
}
