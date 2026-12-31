import { describe,expect,it } from "vitest";
import { validShowCode,manualOpen } from "@/manual/pin";
describe("manual show",()=>{
  it("accepts four-digit PINs or stronger separate passphrases, not arbitrary short passwords",()=>{
    expect(validShowCode("1234")).toBe(true);
    expect(validShowCode("long-test-password")).toBe(true);
    for(const x of ["12","abcd","abc1234",null,1234,"x".repeat(129)])expect(validShowCode(x)).toBe(false);
  });
  it("never opens at real midnight or 00:15 if no host release exists",()=>{
    for(const at of [Date.parse("2027-01-01T00:00:00+01:00"),Date.parse("2027-01-01T00:15:00+01:00"),Date.parse("2028-01-01")])expect(manualOpen(at,null)).toBe(false);
  });
  it("opens exactly at the manual server instant, regardless of its calendar date",()=>{
    const manual=Date.parse("2027-01-01T04:00:00+01:00");
    expect(manualOpen(manual-1,manual)).toBe(false);
    expect(manualOpen(manual,manual)).toBe(true);
    expect(manualOpen(manual+1,manual)).toBe(true);
  });
});
