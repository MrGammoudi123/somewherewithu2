import { describe, expect, it } from "vitest";
import { MIDNIGHT_AT, REHEARSAL_MS, countdownText, estimatedNow, remainingSeconds, rehearsalAllowed, revealPhase } from "@/lib/midnight";
describe("M007 clock", () => {
  it("uses midnight in Tunis, not browser timezone", () => {
    expect(new Date(MIDNIGHT_AT).toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(REHEARSAL_MS).toBe(60_000);
  });
  it("counts monotonically from server sample and never below zero", () => {
    expect(estimatedNow({serverNow: 1000, receivedAt: 50}, 550)).toBe(1500);
    expect(remainingSeconds(2000, 1500)).toBe(1);
    expect(remainingSeconds(2000, 2500)).toBe(0);
    expect(countdownText(86461)).toBe("1d 00:01:01");
  });
  it("has deterministic phases and a stable late memory", () => {
    expect([-1,0,1499,1500,15999,16000,999999].map(revealPhase)).toEqual(["waiting","quiet","quiet","fireworks","fireworks","memory","memory"]);
  });
  it("rehearsal is denied by default or for non-disposable/nonlocal DB and remote requests", () => {
    const local = "postgresql://127.0.0.1/arena_test";
    expect(rehearsalAllowed({DATABASE_URL:local}, "http://127.0.0.1:3000")).toBe(false);
    expect(rehearsalAllowed({DATABASE_URL:local,MIDNIGHT_REHEARSAL:"true"}, "http://127.0.0.1:3000")).toBe(true);
    for (const DATABASE_URL of ["postgresql://localhost/app_db","postgresql://example.com/arena_test","invalid"]) {
      expect(rehearsalAllowed({DATABASE_URL,MIDNIGHT_REHEARSAL:"true"},"http://127.0.0.1:3000")).toBe(false);
    }
    expect(rehearsalAllowed({DATABASE_URL:local,MIDNIGHT_REHEARSAL:"true"},"https://example.com")).toBe(false);
  });
});
