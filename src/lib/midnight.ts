// Pure, shared event constants and clock calculations; no client wall clock.
export const MIDNIGHT_AT = Date.parse("2027-01-01T00:00:00+01:00");
export const REHEARSAL_MS = 60_000;
export const QUIET_MS = 1_500;
export const SHOW_MS = 16_000;
export type Role = "host" | "guest";
export type MidnightState = {
  serverNow: number; realAt: number; eventAt: number | null;
  mode: "live" | "rehearsal"; lit: Record<Role, boolean>;
};
export function remainingSeconds(eventAt: number, now: number) {
  return Math.max(0, Math.ceil((eventAt - now) / 1000));
}
export function countdownText(seconds: number) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor(seconds / 3600) % 24;
  const m = Math.floor(seconds / 60) % 60;
  const s = seconds % 60;
  return (d ? d + "d " : "") + [h, m, s].map(x => String(x).padStart(2, "0")).join(":");
}
export function revealPhase(elapsed: number) {
  return elapsed < 0 ? "waiting" : elapsed < QUIET_MS ? "quiet" : elapsed < SHOW_MS ? "fireworks" : "memory";
}
export function estimatedNow(sample: { serverNow: number; receivedAt: number }, monotonicNow: number) {
  return sample.serverNow + Math.max(0, monotonicNow - sample.receivedAt);
}
// Rehearsal is intentionally restricted to a named disposable DB AND a local request.
export function rehearsalAllowed(env: Record<string, string | undefined>, requestURL: string) {
  if (env.MIDNIGHT_REHEARSAL !== "true") return false;
  try {
    const db = new URL(env.DATABASE_URL ?? "");
    const req = new URL(requestURL);
    const local = (host: string) => ["localhost", "127.0.0.1", "[::1]"].includes(host);
    return local(db.hostname) && local(req.hostname) &&
      ["/arena_test", "/swy_rehearsal"].includes(db.pathname);
  } catch { return false; }
}

/**
 * Whether the sky may open. Normally the server has said so. If the network drops in the last
 * seconds, a second past the target on the server-anchored clock is enough: the estimate is built
 * from a sample that was already old when it arrived, so it can run late but never early.
 * The castle and the letter still wait for the server itself.
 */
export const OFFLINE_GRACE_MS = 1000;
export const skyReached = (s: { serverNow: number; eventAt: number | null }, estimate: number) =>
  s.eventAt !== null && (s.serverNow >= s.eventAt || estimate >= s.eventAt + OFFLINE_GRACE_MS);
