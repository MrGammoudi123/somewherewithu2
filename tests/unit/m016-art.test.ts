import {describe,it,expect} from "vitest";
import {paintKid,kidColors,type Growth,type KidPose,type Looks,KW,KH} from "@/m016/painter";

import {actions,sample,legacy} from "@/m016/motion";
const looks:Looks={host:{hair:"#3b2a2a",skin:"#f0c39a",outfit:"#4f7cd9",hairStyle:"short"},guest:{hair:"#5a2e2e",skin:"#f4cfb0",outfit:"#e0709a",hairStyle:"long"}};
const initial:Growth={months:7,years:0,rest:7,stage:0,legs:3,torso:6,hair:0,speed:32,season:"winter"};
const poses:KidPose[]=["stand","breathe","walk0","walk1","walk2","walk3","blink","sit","sleep","happy","jump","reach","clap0","clap1","hug","carried"];
describe("M016",()=>{
 for(const season of ["winter","spring","summer","autumn"] as const)it(season+" follows inherited colours and feet across growth",()=>{
   for(const stage of [0,1,2,3,4]){
    const g={...initial,season,stage,legs:Math.min(7,3+stage),torso:Math.min(9,6+stage),hair:stage===4?6:stage};
    expect(kidColors(looks,g)).toMatchObject({skin:"#f2c9a5",hair:"#4b2c2c",ribbon:looks.guest.outfit,shoe:looks.host.outfit});
    for(const view of ["down","up","side"] as const)for(const pose of poses)for(const cream of [false,true]){
      let bottom=0;
      const ctx={fillRect(x:number,y:number,w:number,h:number){
        if(x<0||y<0||x+w>KW||y+h>KH||w<1||h<1)throw Error([pose,view,stage,x,y,w,h].join("/"));
        bottom=Math.max(bottom,y+h);
      }} as CanvasRenderingContext2D;
      paintKid(ctx,looks,g,pose,view,cream);
      if(!["sleep","carried","jump"].includes(pose))expect(bottom).toBe(KH);
    }
   }
 });
 it("keeps legacy pose mapping and reduces idle and jump motion",()=>{
  for(const a of actions)for(let t=0;t<4600;t+=71)expect(poses).toContain(legacy(sample(a,t)));
  expect(sample("Idle",2000,true)).toBe("stand");
  expect(sample("Jump",300,true)).toBe("happy");
 });
});
