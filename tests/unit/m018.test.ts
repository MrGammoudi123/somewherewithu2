import { describe, expect, it } from "vitest";
import { apply, emptyState, CONSTELLATIONS, type Ctx, type Cmd, type State } from "@/m018/state";
import { quietWindow, FINALE_AT, weatherAt } from "@/m018/weather";
const place = {online:true,zone:"plaza",x:450,y:480};
const ctx: Ctx = {now: Date.UTC(2027,0,2,18),me:place,partner:{...place,x:468},walkable:()=>true};
let seq=0;
const next=(s:State,body: Omit<Cmd,"id"> | Record<string,unknown>, role:"host"|"guest"="host", c=ctx)=>{
 const r=apply(s,{...body,id:"action-"+(++seq)} as Cmd,role,c); if(!r.ok)throw Error(r.code); return r.state;
};
describe("M018 integrated activity rules",()=>{
 it("shares picnic once with two participants",()=>{
  let s=next(emptyState(),{type:"picnic.place"});
  s=next(s,{type:"picnic.food",food:"mint-tea"});expect(s.picnics).toBe(0);
  s=next(s,{type:"picnic.food",food:"strawberries"},"guest");expect(s.picnics).toBe(1);
  s=next(s,{type:"picnic.food",food:"dates"});expect(s.picnics).toBe(1);
 });
 it("prevents blanket overwrites and remote removal",()=>{
  const s=next(emptyState(),{type:"picnic.place"});
  expect(apply(s,{type:"picnic.place",id:"action-extra"},"guest",ctx)).toEqual({ok:false,code:"taken"});
  expect(apply(s,{type:"picnic.pack",id:"action-pack"},"guest",{...ctx,me:{...place,x:1000}})).toEqual({ok:false,code:"far"});
  expect(next(s,{type:"picnic.pack"}).picnic).toBeNull();
 });
 it("cannot create in a wall or indoors",()=>{
  expect(apply(emptyState(),{type:"picnic.place",id:"action-a"},"host",{...ctx,walkable:()=>false})).toEqual({ok:false,code:"place"});
  expect(apply(emptyState(),{type:"picnic.place",id:"action-b"},"host",{...ctx,me:{...place,zone:"home-in"}})).toEqual({ok:false,code:"place"});
 });
 it("traces a constellation by alternating players",()=>{
  const c={...ctx,me:{...place,zone:"pier"}};let s=emptyState();
  CONSTELLATIONS[0].stars.forEach((_,i)=>{s=next(s,{type:"sky.star",star:i,index:0},i%2?"guest":"host",c);});
  expect(s.sky.done).toEqual([CONSTELLATIONS[0].id]);
 });
 it("protects the partner's strokes and hangs a postcard only when both sign",()=>{
  const c={...ctx,me:{...place,zone:"home-in"}};
  let s=next(emptyState(),{type:"card.paint",cells:[[0,2]]},"host",c);
  expect(apply(s,{type:"card.paint",cells:[[0,3]],id:"action-other"},"guest",c)).toEqual({ok:false,code:"taken"});
  s=next(s,{type:"card.paint",cells:[[1,4]]},"guest",c);
  s=next(s,{type:"card.sign"},"host",c);expect(s.wall).toHaveLength(0);
  s=next(s,{type:"card.sign"},"guest",c);expect(s.wall).toHaveLength(1);expect(s.wall[0].cells.slice(0,2)).toBe("24");
 });
 it("retries the same ID without a second revision",()=>{
  const cmd={type:"picnic.place",id:"action-repeat"} as const;const r=apply(emptyState(),cmd,"host",ctx);if(!r.ok)throw Error(r.code);
  const dup=apply(r.state,cmd,"host",ctx);expect(dup.ok&&dup.event).toBe("duplicate");expect(dup.ok&&dup.state.rev).toBe(1);
 });
 it("rejects malformed commands",()=>{expect(apply(emptyState(),{type:"card.paint",id:"action-bad",cells:[[999,3]]},"host",{...ctx,me:{...place,zone:"home-in"}})).toEqual({ok:false,code:"bad"});});
});
describe("M018 event safety",()=>{
 it("suppresses the manual transition, not the whole evening",()=>{
  expect(quietWindow(FINALE_AT-30*60000)).toBe(false);
  expect(quietWindow(FINALE_AT-15001)).toBe(false);
  expect(quietWindow(FINALE_AT-15000)).toBe(true);
  expect(quietWindow(FINALE_AT+90000)).toBe(false);
  expect(quietWindow(FINALE_AT+5*60000)).toBe(false);
  expect(quietWindow(FINALE_AT+15*60000)).toBe(false);
  expect(quietWindow(FINALE_AT+16*60000+30000)).toBe(false);
  expect(weatherAt(FINALE_AT).kind).toBe("clear");
 });
});
