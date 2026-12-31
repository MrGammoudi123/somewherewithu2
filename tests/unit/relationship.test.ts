import { describe, it, expect, vi, afterEach } from "vitest";
import { relationshipDuration, tunisDate, validRelationshipDate } from "../../src/lib/relationship";
import { relationshipInfo } from "../../src/lib/relationship-server";
const at = (text: string) => Date.parse(text);
afterEach(() => vi.unstubAllEnvs());
describe("calendar anniversary in Tunisia", () => {
  it("counts full calendar months and elapsed days, not 30-day approximations", () => {
    expect(relationshipDuration("2025-06-01", at("2025-12-24T12:00:00Z"))).toEqual({ years: 0, months: 6, days: 23, totalDays: 206 });
  });
  it("changes exactly at midnight local time at New Year", () => {
    expect(relationshipDuration("2025-06-01", at("2025-12-31T22:59:59Z"))).toMatchObject({ months: 6, days: 30 });
    expect(relationshipDuration("2025-06-01", at("2025-12-31T23:00:00Z"))).toMatchObject({ months: 7, days: 0, totalDays: 214 });
    expect(tunisDate(at("2025-12-31T23:00:00Z"))).toBe("2026-01-01");
  });
  it("handles years and leap days", () => {
    expect(relationshipDuration("2024-02-29", at("2025-02-28T12:00:00Z"))).toEqual({ years: 1, months: 0, days: 0, totalDays: 365 });
  });
  it("clamps monthly anniversaries and handles zero", () => {
    expect(relationshipDuration("2025-01-31", at("2025-02-28T12:00:00Z"))).toMatchObject({ months: 1, days: 0, totalDays: 28 });
    expect(relationshipDuration("2025-01-31", at("2025-03-01T12:00:00Z"))).toMatchObject({ months: 1, days: 1 });
    expect(relationshipDuration("2025-01-31", at("2025-01-31T12:00:00Z"))).toEqual({ years: 0, months: 0, days: 0, totalDays: 0 });
  });
  it("rejects invalid and future dates", () => {
    expect(validRelationshipDate("2025-02-29")).toBeNull();
    expect(validRelationshipDate("2025-2-01")).toBeNull();
    expect(relationshipDuration("2026-01-01", at("2025-12-31T22:59:59Z"))).toBeNull();
  });
  it("uses only a valid configured private start date; never a default", () => {
    const now = at("2025-12-31T23:00:00Z");
    vi.stubEnv("RELATIONSHIP_START_DATE", "");
    expect(relationshipInfo(now)).toBeNull();
    vi.stubEnv("RELATIONSHIP_START_DATE", "2025-06-01");
    expect(relationshipInfo(now)).toEqual({ startDate: "2025-06-01", serverNow: now });
    vi.stubEnv("RELATIONSHIP_START_DATE", "2026-01-02");
    expect(relationshipInfo(now)).toBeNull();
  });
});
