// The same in-memory clock is shared by all server routes in a local rehearsal.
import { releasedAt } from "@/manual/release";
import { MIDNIGHT_AT, rehearsalAllowed, type MidnightState, type Role } from "./midnight";
type Rehearsal = { at: number | null; lit: Record<Role, boolean> };
const runtime = globalThis as typeof globalThis & { __swyMidnightRehearsal?: Rehearsal };
export function rehearsal() {
  return runtime.__swyMidnightRehearsal ??= { at: null, lit: { host: false, guest: false } };
}
export function eventTime(req: Request, rows: { key: string; value?: unknown }[] = []) {
  return rehearsalAllowed(process.env, req.url) ? rehearsal().at : releasedAt(rows);
}
export function galleryUnlocked(req: Request, rows: { key: string; value?: unknown }[] = []) {
  const at = eventTime(req, rows);
  return at !== null && Date.now() >= at;
}

export const LANTERN_KEYS: Record<Role, string> = { host: "m007:2027:lantern:host", guest: "m007:2027:lantern:guest" };
/** One authoritative snapshot, shared by the midnight endpoint and the sync response. */
export function midnightState(req: Request, rows: { key: string; value?: unknown }[]): MidnightState {
  if (rehearsalAllowed(process.env, req.url)) {
    const r = rehearsal();
    return { mode: "rehearsal", realAt: MIDNIGHT_AT, eventAt: r.at, serverNow: Date.now(), lit: { ...r.lit } };
  }
  return { mode: "live", realAt: MIDNIGHT_AT, eventAt: eventTime(req, rows), serverNow: Date.now(),
    lit: { host: rows.some((r) => r.key === LANTERN_KEYS.host), guest: rows.some((r) => r.key === LANTERN_KEYS.guest) } };
}
