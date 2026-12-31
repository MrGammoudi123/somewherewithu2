/** A host-authenticated, separately rate-limited four-digit show PIN or stronger password.
 * Never bake an owner's chosen PIN into client code, source, or preview data.
 */
export const validShowCode = (code: unknown): code is string =>
  typeof code === "string" && (/^\d{4}$/.test(code) || (code.trim().length >= 8 && code.length <= 128));

/** No fallback to a calendar time. One server-written instant opens the protected content. */
export const manualOpen = (now: number, at: number | null) =>
  at !== null && Number.isSafeInteger(at) && at > 0 && Number.isFinite(now) && now >= at;
