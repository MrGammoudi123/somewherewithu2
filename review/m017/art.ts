import type Phaser from "phaser";
import type {Dir} from "@/game/bridge";
import {canvas,addTexture,R,outline,rgb,shade,type Ctx} from "@/game/pixels";
import {paintKid as base, kidColors,KW,KH,type Frame,type Growth,type Looks} from "@/m016/painter";
export type Accent="rest"|"peek"|"delight"|"listen"|"sleepy"|"tender"|"wonder"|"pout";
export type Detail={accent:Accent;beat:number;blink:boolean;gaze:number};
const plain:Detail={accent:"rest",beat:0,blink:false,gaze:0};
type View="down"|"up"|"side";
export function paintKid(c:Ctx,looks:Looks,g:Growth,pose:Frame,view:View,cream:boolean,d:Detail=plain){
  // The approved painter owns the silhouette, age, seasonal palette and cream.
  base(c,looks,g,pose,view,cream);
  const k=kidColors(looks,g),ink="#352037",peach="#ff998e",milk="#fff2d6";
  const P=(color:string,x:number,y:number,w=1,h=1)=>R(c,color,x,y,w,h);
  const beat=d.beat, sway=[0,1,0,-1][beat];
  if(pose==="sleep"){
    if(beat===1||beat===2){
      P("#ffd3de",12,19,6);P("#ffbfd4",11,20,8);P(milk,13,20,2);
      P(k.skin,9,24,2);P("#f88194",5,23,2);
    }
    return;
  }
  const side=view==="side",shy=pose==="shy",run=pose.startsWith("run");
  const walk=run||pose.startsWith("walk"),step=walk?Number(pose.at(-1)):-1;
  const hem=29-(pose==="jump"?4:0)-(pose==="sit"?1:pose==="carried"?4:g.legs);
  const top=Math.max(14,hem-g.torso+(pose==="breathe"||shy?1:step===1||step===3?-1:0));
  const x=11+(side&&run?-1:shy?1:0),y=top-12+(pose==="snuggle"?1:0);
  if(!cream&&view!=="up"){
    const closed=d.blink||pose==="blink"||pose==="squint"||pose==="hug"||pose==="snuggle"||d.accent==="sleepy";
    const grin=pose==="laugh"||pose==="happy"||pose==="jump"||pose.startsWith("clap")||d.accent==="delight";
    for(const eye of side?[x-5]:[x-4,x+2]){
      const sign=eye<x?-1:1,ey=y+6+(shy?1:0);
      P(k.skin,eye-1,ey,4,3);
      if(closed||grin){
        const dy=grin&&!closed?1:2;
        P(ink,eye,ey+dy,2);P(ink,eye-1,ey+3-dy);P(ink,eye+2,ey+3-dy);
      }else{
        const ox=eye+(side?0:d.gaze);
        P(ink,ox,ey,2,3);P(ink,ox+(sign<0?-1:2),ey+1);
        P("#8d5159",ox+1,ey+2);P("#fffaf1",ox,ey);
        if(d.accent==="wonder")P(ink,ox,ey-1,2);
        if(d.accent==="pout")P("#a8ddff",ox+1,ey+2);
      }
      if(!shy){
        const cheek=side?x-4:sign<0?x-6:x+4;
        P(peach,cheek,y+9,2);P("#ffbc9b",cheek,y+8);
        if(d.accent==="tender"||grin)P("#e97383",cheek,y+9,2);
      }
    }
    if(!side){
      P(k.skin,x-2,y+9,4,2);
      if(grin||d.accent==="wonder"){
        P("#7b2d48",x-1,y+9,2,2);
        if(grin)P("#ff8b96",x-1,y+10,2);
      }else if(d.accent==="pout")P("#ab5060",x-1,y+9,2);
      else if(d.accent==="sleepy")P("#a95168",x,y+10);
      else{P("#bd5762",x-1,y+10,2);if(!shy){P("#bc5261",x-2,y+9);P("#bc5261",x+1,y+9);}}
    }
  }
  // Little flyaways and ribbon ends trail the head by a quarter stride.
  for(const s of side?[1]:[-1,1]){
    const py=y+5+Math.min(3,g.hair)+(sway===s?1:0);
    P(k.hair,11+s*8,py,1,2);P(shade(k.hair,.25),11+s*8,py);
    P(k.ribbon,11+s*8,y+4+(sway===s?1:0));
    P(shade(k.ribbon,.58),11+s*7,y+3);
  }
  if(!side&&!cream&&view==="down"){
    // The bow knot and a pair of curved highlights catch the lantern light.
    const glint=shade(k.hair,.34);
    P(glint,x-4,y+2,2);P(glint,x-2,y+1,2);P(shade(k.hair,.2),x+3,y+2);
    for(const sx of [4,18]){P(shade(k.ribbon,.38),sx-1,y+2,2);P(milk,sx,y+3);}
  }
  if(view!=="up"&&pose!=="snuggle"){
    P(milk,9,top+1,4);P(shade(k.ribbon,.21),10,top+2,2);
    P("#ffdc84",10,top+2);
    if(!pose.startsWith("clap")&&pose!=="carried"){
      P(shade(k.dress,.42),9+sway,hem-1);P(milk,12+sway,hem-1);
      if(!side&&!shy){
        P(shade(k.dress,.24),8,hem-2,6);
        P(k.ribbon,10,hem-2,2);P(milk,10,hem-3);
        if(pose==="sit"){P(k.skin,8,hem-2,2);P(k.skin,12,hem-2,2);}
      }
    }
  }
  if(d.accent==="peek"&&!side&&view==="down"){
    for(const px of [7,13]){
      P(shade(k.skin,-.12),px-1,y+8,3,3);P(k.skin,px-1,y+7,3,3);
      P(shade(k.dress,.35),px-1,y+11,3,2);
    }
  }
}
export function kidTexture(scene:Phaser.Scene,looks:Looks,g:Growth,pose:Frame,dir:Dir,cream=false,d=plain){
  const view=dir==="left"||dir==="right"?"side":dir;
  const key=["m016","living17",...Object.values(kidColors(looks,g)),g.stage,g.hair,g.legs,g.torso,view,pose,+cream,d.accent,d.beat,+d.blink,d.gaze].join("-");
  if(!scene.textures.exists(key)){
    const [cv,c]=canvas(KW,KH);
    paintKid(c,looks,g,pose,view,cream,d);
    outline(c,0,KW,KH,rgb("#30203c"),207);
    addTexture(scene,key,cv);scene.textures.get(key).setFilter(1);
  }
  return {key,flip:dir==="right"};
}
