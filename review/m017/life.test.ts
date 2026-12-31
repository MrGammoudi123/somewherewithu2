import {it,expect,describe} from "vitest";
import {Life,choices,distance,type Person} from "./life";
import {START,UNLOCK,advance,released} from "./time";
import {blocked,nearestFree} from "@/game/rooms";
const me:Person={x:454,y:128,dir:"down",moving:false,pose:"none"};
const mate={...me,x:488,y:132};
describe("rehearsal",()=>{
 it("matches Tunis +01 and fails closed",()=>{
  expect(UNLOCK).toBe(Date.parse("2026-12-31T23:15:00Z"));
  for(const t of [NaN,Infinity,-Infinity,UNLOCK-1,START])expect(released(t)).toBe(false);
  expect(released(UNLOCK)).toBe(true);
  expect(advance(START,180000,false)).toBe(UNLOCK);
  expect(advance(START,6001,true)).toBe(UNLOCK+1);
 });
 for(const [name,a,b] of [["solo",me,undefined],["first",me,mate],["second",mate,me]] as const){
  it(name+" actions and feet",()=>{
   for(const choice of choices){
    const child=new Life({x:472,y:134});child.select(choice,a,b);
    const frames=new Set();
    for(let n=0;n<100;n++){
      const prev=child.p;
      const {frame}=child.tick(50,a,b);
      frames.add(frame);
      expect(blocked(child.p)).toBe(false);
      expect(distance(child.p,prev)).toBeLessThan(6);
    }
    if(choice==="Nap")expect(frames.has("sleep")).toBe(true);
    if(choice==="Carry")expect(frames.has("carried")).toBe(true);
    if(choice==="Hug")expect(frames.has("hug")).toBe(true);
    if(choice==="Peekaboo")expect(frames.has("shy")).toBe(true);
   }
  });
 }
 it("walks a winding approach through the actual hill path",()=>{
  const l=new Life({x:472,y:134});
  let a={...me};
  for(let n=0;n<220;n++){
   a={...a,...nearestFree({x:472+Math.sin(n/21)*14,y:128+n}),moving:true};
   l.tick(40,a);
   expect(blocked(l.p)).toBe(false);
  }
  expect(distance(l.p,a)).toBeLessThan(42);
 });
 it("notices an island feature, then comes back",()=>{
  const l=new Life({x:472,y:134});
  for(let i=0;i<120;i++)l.tick(50,me,mate);
  expect(l.mode).toBe("Explore");expect(l.focus).not.toBe("");
  for(let i=0;i<155;i++)l.tick(50,me,mate);
  expect(l.mode).toBe("Follow");
 });
});
import {paintKid} from "./art";
import {companion,type Snapshot} from "./contract";
import type {Growth,Looks} from "@/m016/painter";
import type Phaser from "phaser";
const looks:Looks={host:{hair:"#3b2a2a",skin:"#f0c39a",outfit:"#4f7cd9",hairStyle:"short"},guest:{hair:"#5a2e2e",skin:"#f4cfb0",outfit:"#e0709a",hairStyle:"long"}};
const growth:Growth={months:7,years:0,rest:7,stage:0,legs:3,torso:6,hair:0,speed:32,season:"winter"};
it("rejects early, invalid and unauthorised snapshots before touching textures",()=>{
 const call=companion();
 const s:Snapshot={serverNow:UNLOCK,allowed:true,startedAt:UNLOCK,role:me,appearance:looks,growth,cream:false,calm:false};
 const scene={} as Phaser.Scene;
 for(const bad of [{allowed:false},{serverNow:UNLOCK-1,startedAt:UNLOCK-1},{serverNow:NaN},{startedAt:UNLOCK+2}]){
  expect(call(scene,{...s,...bad})).toBe(null);
 }
 const cached={textures:{exists:()=>true}} as unknown as Phaser.Scene;
 const active=call(cached,{...s,chapter:{pose:"sit",dir:"right"}});
 expect(active?.intent).toBeNull();expect(active?.texture.flip).toBe(true);
 expect(call(cached,s)?.intent?.mode).toBe("Follow");
});
it("keeps pixels within the native bounds across growth, appearance and gaze",()=>{
 const ctx={fillRect(x:number,y:number,w:number,h:number){
   if(x<0||y<0||w<1||h<1||x+w>22||y+h>30)throw Error([x,y,w,h].join());
 }} as CanvasRenderingContext2D;
 for(const stage of [0,1,2,3])for(const beat of [0,1,2,3])for(const view of ["up","down","side"] as const)
 for(const pose of ["stand","walk0","walk1","walk2","walk3","run0","run1","run2","run3","jump","sleep","sit","blink","laugh","shy","hug","carried","clap1","wave0"] as const)
 for(const cream of [true,false])paintKid(ctx,looks,{...growth,stage,torso:6+stage,legs:3+stage,hair:stage},pose,view,cream,{accent:"rest",beat,gaze:beat===1?-1:1,blink:false});
});
it("brings the petal back rather than remaining at the pickup point",()=>{
 const l=new Life({x:472,y:134});l.select("Bring a bloom",me,mate);
 let fetched=false,offered=false;
 for(let i=0;i<170;i++){l.tick(50,me,mate);fetched||=l.bloom;offered||=l.bloom&&l.action==="Reach"&&distance(l.p,me)<22;}
 expect(fetched&&offered).toBe(true);
});
it("keeps a carried pose close to a moving adult",()=>{
 const l=new Life({x:472,y:134});l.select("Carry",me);
 for(let i=0;i<40;i++)l.tick(40,me);
 for(let i=0;i<48;i++){
   const a={...me,y:me.y+i*1.7,moving:true};
   l.tick(32,a);expect(distance(l.p,a)).toBeLessThan(19);expect(l.lift).toBeGreaterThan(5);
 }
});
