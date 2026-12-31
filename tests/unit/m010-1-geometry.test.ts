import { describe, it, expect } from "vitest";
import { blocked, ROOMS, nearestFree } from "@/game/rooms";
import { STAND, TABLE_STAND, findPath, clear } from "@/m010/darna/geometry";

describe("M010.1 actual Darna furniture", () => {
  it("both bedside spots and table are standable", () => {
    for (const p of [STAND.host, STAND.guest, TABLE_STAND]) expect(blocked(p)).toBe(false);
  });
  for (const role of ["host", "guest"] as const) it("finds a walk around actual furniture for "+role, () => {
    const start = nearestFree({x:ROOMS["home-in"].x + 144, y:166});
    const path = findPath(start, STAND[role]);
    expect(path).not.toBeNull();
    let prior=start;
    for(const point of path!) { expect(clear(prior,point)).toBe(true); prior=point; }
    expect(prior).toEqual(STAND[role]);
  });
});
