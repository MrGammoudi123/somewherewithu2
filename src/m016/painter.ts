import type Phaser from "phaser";
import type { Appearance } from "@/db/schema";
import type { Dir } from "@/game/bridge";
import { addTexture, canvas, outline, R, rgb, shade, type Ctx } from "@/game/pixels";
export type Growth = {months:number; years:number; rest:number; stage:number; legs:number; torso:number; hair:number; speed:number; season:"winter"|"spring"|"summer"|"autumn"};
export type KidPose = "stand" | "breathe" | "walk0" | "walk1" | "walk2" | "walk3" | "blink" | "sit" | "sleep" | "happy" | "jump" | "reach" | "clap0" | "clap1" | "hug" | "carried";
export const KW = 22, KH = 30;
const INK = rgb("#2a1f3d"), EYE = "#2a2140";
const DRESS = { winter: "#9a72cf", spring: "#e58fc0", summer: "#f2bd4e", autumn: "#d9774a" };

export const mix = (a: string, b: string, k = 0.5) => {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
};
export type Looks = Record<"host" | "guest", Appearance>;
/** Preserve the inherited player palette and season. */
export const kidColors = (looks: Looks, g: Growth) => ({
  skin: mix(looks.host.skin, looks.guest.skin), hair: mix(looks.host.hair, looks.guest.hair),
  ribbon: looks.guest.outfit, shoe: looks.host.outfit, dress: DRESS[g.season],
});

export type Frame = KidPose | "shy" | "curious" | "laugh" | "wave0" | "wave1" | "squint" | "snuggle" | "run0" | "run1" | "run2" | "run3";
type View = "down" | "side" | "up";

// Row lengths define the contour. The centre is between pixels 10 and 11.
// Limbs, fringe and tails are layered separately, never stretched bitmaps.
export function paintKid(c: Ctx, looks: Looks, g: Growth, pose: Frame, view: View, cream: boolean) {
  const k=kidColors(looks,g), {skin,hair,dress,ribbon,shoe}=k;
  const hd=shade(hair,-.31), hl=shade(hair,.23), sd=shade(skin,-.18);
  const dd=shade(dress,-.29), dl=shade(dress,.35), ivory="#fff1d9";
  const P=(color:string,x:number,y:number,w=1,h=1)=>R(c,color,x,y,w,h);
  const rows=(col:string,x:number,y:number,widths:number[])=>widths.forEach((w,i)=>P(col,x-Math.floor(w/2),y+i,w));
  const bow=(x:number,y:number)=>{
    P(shade(ribbon,-.28),x-1,y+1,3);P(ribbon,x-1,y,3);P(ribbon,x-1,y-1);P(ribbon,x+1,y-1);
    P(shade(ribbon,.56),x-1,y);P(ivory,x,y);
  };
  if(pose==="sleep"){
    rows(hd,7,16,[5,9,11,12,12,12,12,12,10,8,5]);
    rows(hair,7,16,[5,9,11,11,11,10,9,8,6]);
    rows(skin,8,18,[3,6,8,9,9,9,8,6]);
    P(hair,4,19,4);P(hair,4,20,2);bow(3,20);
    P(EYE,5,22,2);P(EYE,9,22,2);P("#ef8790",5,23,2);P("#b95768",8,24);
    rows("#ce739e",15,20,[5,8,10,11,11,11,10,8]);
    rows("#f8aecd",15,20,[5,8,10,10,10,9]);
    P("#ffe3ed",11,21,2,5);P(ivory,16,22,1,3);P(ivory,15,23,3);
    rows(skin,10,25,[2,3,2]);return;
  }
  const side=view==="side", back=view==="up", run=pose.startsWith("run");
  const step=run||pose.startsWith("walk")?Number(pose.slice(-1)):-1;
  const stride=step===0?1:step===2?-1:0, pass=step===1||step===3;
  const sit=pose==="sit", carried=pose==="carried", shy=pose==="shy", wave=pose.startsWith("wave");
  const hug=pose==="hug"||pose==="snuggle", clap=pose.startsWith("clap");
  const joy=pose==="happy"||pose==="jump"||pose==="laugh"||clap;
  const floor=29-(pose==="jump"?4:0);
  const hem=floor-(sit?1:carried?4:g.legs);
  const top=Math.max(14,hem-g.torso+(pose==="breathe"||shy?1:pass?-1:0));
  const x=11+(side&&run?-1:shy?1:0);
  const y=top-12+(pose==="snuggle"?1:0);
  const tail=Math.min(4,g.hair), swing=pass?(step===1?-1:1):0;
  const boot=(bx:number,by:number)=>{
    rows(shade(shoe,-.32),bx,by-2,[2,3,2]);P(shoe,bx-1,by-1,3);P(shade(shoe,.55),bx-1,by-2,2);
  };
  for(const sign of [-1,1]){
    const advance=sign*stride;
    const bx=11+(sit?sign*5:side?advance*(run?4:3):sign*3);
    const by=floor-(carried?1:sit?0:advance>0?run?2:1:0);
    P(sd,9+(sign>0?2:0),hem-1,3,2);
    P(skin,bx-1,hem-1,2,Math.max(1,by-hem));
    if(sit||side)P(skin,Math.min(10,bx),hem-1,Math.abs(10-bx)+1,2);
    boot(bx,by);
  }
  // Bell skirt, petal collar and two different ages of embroidery.
  for(let j=top;j<=hem;j++){
    const r=j>=hem-1?5:j>=hem-3?4:3, drift=j>=hem-1?swing:0;
    P(dd,11-r+drift,j,r*2);P(dress,11-r+drift,j,r*2-2);
    P(dl,12-r+drift,j);if(j>=hem-2)P(dd,12+drift,j);
  }
  for(const i of [-4,-1,2])P(ivory,11+i+swing,hem,2);
  P(ivory,8,top+1,6);P(ivory,9,top+2,4);P(dl,9,hem-1);P(dl,12,hem-1);P(ivory,10,hem-2,2);
  if(g.stage<2)P("#ffca67",10,top+2,2);else {P(ivory,9,top+3);P(ivory,12,top+3);}
  if(back)bow(11,top+3);
  // Two loose puffs behind the crown, a trailing curl and inherited ribbons.
  for(const sign of side?[1]:[-1,1]){
    const tx=11+sign*8, ty=y+3+(pass?-1:0)+sign*swing;
    rows(hd,tx,ty,[2,4,4,3,...Array<number>(tail).fill(2)]);
    P(hair,tx-1,ty+1,2,2);P(hl,tx-1,ty+1);
    P(hair,tx-sign,ty+3+tail);
  }
  rows(hd,x,y,[6,10,12,14,14,14,14,14,14,12,10,8]);
  rows(hair,x,y,[6,10,12,14,14,14,14,13,12,10]);
  if(back){
    rows(hd,x,y+8,[14,12,12,10,...Array<number>(tail).fill(8)]);
    P(hair,x-5,y+8,9,2);P(hair,x-3,y+10,5,2);P(hl,x+3,y+7,1,2);
    P(hd,x,y+3,1,4);
  }else{
    const fx=x-(side?2:0);
    rows(sd,fx,y+3,side?[4,7,9,10,10,10,10,8,6,4]:[6,8,10,12,12,14,14,12,10,6]);
    rows(skin,fx,y+3,side?[4,7,9,10,10,10,10,8,5]:[6,8,10,12,12,14,14,12,8]);
    // Swooped bangs. Leave open space between the fringe and the eyes.
    P(hair,x-5,y+3,10);P(hair,x-5,y+4,4);P(hair,x-5,y+5,2);
    P(hair,x+1,y+4,5);P(hair,x+3,y+5,3);
    if(side){P(hair,x+1,y+5,4,4);P(hd,x+3,y+8,2,2);P(skin,x,y+8,2,2);P(sd,x+1,y+9);}
    const closed=pose==="blink"||hug;
    for(const ex of side?[x-5]:[x-4,x+2]){
      const ey=y+6+(shy?1:0);
      if(closed){P(EYE,ex,ey+2,2);P(EYE,ex-1,ey+1);P(EYE,ex+2,ey+1);}
      else if(joy){P(EYE,ex,ey+1,2);P(EYE,ex-1,ey+2);P(EYE,ex+2,ey+2);}
      else if(pose==="squint")P(EYE,ex,ey+2,2);
      else{
        P(EYE,ex,ey,2,3);P(EYE,ex+(ex<x?-1:2),ey,1,2);
        P("#fffdf5",ex+(ex<x?0:1),ey);P("#80515e",ex+1,ey+2);
        if(pose==="curious"||pose==="reach")P(EYE,ex,ey-1,2);
      }
      const cheek=side?x-4:ex+(ex<x?-2:2);
      P("#f1848d",cheek,y+9,2);P("#ffb4a3",cheek,y+8);
    }
    const m=side?x-6:x-1;
    if(joy||pose==="curious"||pose==="reach"){
      P("#822d45",m,y+9,2,2);if(joy)P("#ff8990",m,y+10,2);
    }else {P("#ba5060",m,y+10,2);if(!side&&!shy){P("#ba5060",m+2,y+9);}}
    if(cream){P("#fffaf2",x-2,y+8,2);P("#fffaf2",x-5,y+9,3);P("#fffaf2",x+1,y+10,2);P("#fffaf2",x+3,y+3,2);P("#ffb6cc",x-4,y+9);}
  }
  P(hl,x-4,y+2,2);P(hl,x-2,y+1,3);P(hl,x+2,y+2);
  for(const sign of side?[1]:[-1,1]) bow(11+sign*7,y+3+(pass?-1:0)+sign*swing);
  P(hair,x-1,y-1,2);P(hair,x,y-2,3);P(hl,x+2,y-1);
  // Put the mitts over the cheeks during shy, clap and contact poses.
  for(const sign of side?[1]:[-1,1]){
    const shoulder=side?12:sign<0?7:14;
    let hx=side?11-stride*(run?3:2):sign<0?5:16, hy=top+4+sign*stride;
    if(hug||pose==="reach"&&sign>0){hx=side?4:sign<0?3:18;hy=top+(hug?0:2);}
    else if(clap||shy||carried){
      hx=side?6:sign<0?(pose==="clap1"?9:7):(pose==="clap1"?12:14);hy=top+(shy?-2:2);
    }else if(pose==="jump"||pose==="happy"||wave&&sign>0){
      hx=side?5:sign<0?3:pose==="wave1"?17:19;hy=top-(pose==="wave1"?3:1);
    }
    const n=Math.max(1,Math.abs(hx-shoulder),Math.abs(hy-top-2));
    for(let i=0;i<n;i++)P(i===0?dl:dress,Math.round(shoulder+(hx-shoulder)*i/n)-1,Math.round(top+2+(hy-top-2)*i/n)-1,3,3);
    rows(sd,hx,hy-1,[1,3,1]);P(skin,hx-1,hy,3);P(skin,hx,hy-1);
  }
}

export function kidTexture(scene:Phaser.Scene,looks:Looks,g:Growth,pose:Frame,dir:Dir,cream=false){
  const view=dir==="left"||dir==="right"?"side":dir;
  const key=["m016",...Object.values(kidColors(looks,g)),g.legs,g.torso,g.hair,g.stage,pose,view,+cream].join("-");
  if(!scene.textures.exists(key)){
    const [cv,c]=canvas(KW,KH);
    paintKid(c,looks,g,pose,view,cream);
    outline(c,0,KW,KH,INK,205);
    addTexture(scene,key,cv);scene.textures.get(key).setFilter(1);
  }
  return {key,flip:dir==="right"};
}
