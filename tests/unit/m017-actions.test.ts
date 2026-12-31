import {describe,it,expect} from "vitest";
import {M017_ACTS,MOMENTS,isMoment,choiceFor} from "@/m017/actions";
describe("M017 stable action names",()=>{
  it("maps every 11 new moments to a finite duration",()=>{
    expect(MOMENTS).toHaveLength(11);
    expect(new Set(MOMENTS.map(([,id])=>id)).size).toBe(11);
    for(const [name,id] of MOMENTS){expect(isMoment(id)).toBe(true);expect(choiceFor(id)).toBe(name);expect(M017_ACTS[id]).toBeGreaterThan(5000);expect(M017_ACTS[id]).toBeLessThanOrEqual(18000);}
  });
  it("rejects inherited property and unrelated strings",()=>{for(const x of [null,undefined,"__proto__","constructor","hug","m17-unknown",{}])expect(isMoment(x)).toBe(false);});
});
