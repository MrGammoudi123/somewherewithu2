// M011: small pure rules around the event clock. No client wall clock is ever read.
import type { MidnightState } from "@/lib/midnight";

/** Matches the "never suspend" window in game/net.ts. */
export const AWAKE_BEFORE_MS = 30 * 60_000;

/** The distance to midnight keeps shrinking while nobody is asking the server. */
export const ageEventIn = (eventIn: number | null, seenAt: number, now: number) =>
  eventIn === null ? null : eventIn - Math.max(0, now - seenAt);

/** An idle screen sets one alarm for the start of the midnight window. Returns a cancel. */
export function eventAlarm(msToMidnight: number | null, wake: () => void): (() => void) | undefined {
  if (msToMidnight === null || msToMidnight <= AWAKE_BEFORE_MS) return undefined;
  // setTimeout overflows above ~24.8 days; re-arm in steps.
  const wait = msToMidnight - AWAKE_BEFORE_MS + 1_000;
  let timer: ReturnType<typeof setTimeout>;
  const arm = (left: number) => { timer = setTimeout(() => (left > 2 ** 30 ? arm(left - 2 ** 30) : wake()), Math.min(left, 2 ** 30)); };
  arm(wait);
  return () => clearTimeout(timer);
}

type Sample = MidnightState & { receivedAt: number };

/**
 * True for an answer that spent so long on the road that using it would turn the clock back.
 * An answer that is the first to confirm the event is always taken.
 */
export function laggingSample(prev: Sample | null, next: MidnightState, now: number): boolean {
  if (!prev || prev.eventAt === null || prev.eventAt !== next.eventAt) return false;
  if (next.serverNow >= prev.eventAt && prev.serverNow < prev.eventAt) return false;
  return prev.serverNow + (now - prev.receivedAt) - next.serverNow > 1_500;
}
