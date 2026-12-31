// Bind only inside the already authenticated chapter. Pass the existing
// synchronized server timestamps, role snapshots and gameplay-owned positions.
import {type Action,sample} from "@/m016/motion";
import type {Frame,Growth,Looks} from "@/m016/painter";
import type {Dir} from "@/game/bridge";
import type Phaser from "phaser";
import {kidTexture,type Accent} from "./art";
import {released} from "./time";
import {Life,type Person,type Choice} from "./life";
export type Snapshot={
  serverNow:number;allowed:boolean;startedAt:number;role:Person;other?:Person;
  appearance:Looks;growth:Growth;cream:boolean;calm:boolean;
  chapter?:{pose:Frame;dir:Dir;action?:Action;accent?:Accent};
};
export function companion(){
  let life:Life|undefined,last=0,commandId="";
  return function update(scene:Phaser.Scene,s:Snapshot,command?:{id:string;name:Choice}){
    if(!s.allowed||!released(s.serverNow)||!Number.isFinite(s.startedAt)||s.startedAt>s.serverNow){
      life=undefined;commandId="";last=0;return null;
    }
    const dt=Math.max(0,Math.min(100,s.serverNow-last)),elapsed=s.serverNow-s.startedAt;
    last=s.serverNow;
    if(s.chapter){
      // Existing scripted beats, contact anchors, and dialogue have priority.
      life=undefined;
      const frame=s.chapter.action?sample(s.chapter.action,elapsed,s.calm):s.chapter.pose;
      return {texture:kidTexture(scene,s.appearance,s.growth,frame,s.chapter.dir,s.cream,{
        accent:s.chapter.accent??"rest",beat:s.calm?0:Math.floor(elapsed/310)%4,
        blink:elapsed%4330>4200,gaze:0}),intent:null};
    }
    life??=new Life(s.role,s.growth.speed);
    if(command&&command.id!==commandId){life.select(command.name,s.role,s.other);commandId=command.id;}
    const result=life.tick(dt,s.role,s.other,s.calm);
    return {texture:kidTexture(scene,s.appearance,s.growth,result.frame,life.dir,s.cream,result.detail),
      intent:{...life.p,dir:life.dir,lift:life.lift,contact:result.contact,mode:life.mode}};
  };
}
