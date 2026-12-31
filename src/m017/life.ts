import {blocked,nearestFree,roomAt,islandMap,type Point} from "@/game/rooms";
import {walkPath} from "@/game/reaction-plan";
import type {Dir} from "@/game/bridge";
import {sample,type Action} from "@/m016/motion";
import type {Detail,Accent} from "./art";
export type Person=Point&{moving:boolean;dir:Dir;pose:string};
export const choices=["Follow","Hug","Hold hands","Carry","Peekaboo","Comfort","Copy me","Catch a star","Bring a bloom","Explore","Rest","Nap","Wave","Laugh","Shy"] as const;
export type Choice=typeof choices[number];
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const offset=(a:Point,x:number,y:number)=>({x:a.x+x,y:a.y+y});
const facing=(a:Point,b:Point):Dir=>Math.abs(a.x-b.x)>Math.abs(a.y-b.y)?a.x>b.x?"left":"right":a.y>b.y?"up":"down";
const same=(a:Point,b:Point)=>roomAt(a)===roomAt(b);
export function safe(a:Point,q:Point){
  const p=nearestFree(q);
  return same(a,p)&&!blocked(p)?p:nearestFree(a);
}
const landmarks=()=>islandMap().objects.filter(o=>["lamp","sakura","fountain","bench","jasmine","boat","picnic"].includes(o.kind))
 .map(o=>({x:(o.tx+o.w/2)*16,y:(o.ty+o.h)*16+8,kind:o.kind}));
let sites:ReturnType<typeof landmarks>|undefined;
const loop:Choice[]=["Explore","Shy","Catch a star","Bring a bloom","Wave","Rest","Peekaboo","Laugh"];
export const smooth=(n:number)=>{const u=Math.max(0,Math.min(1,n));return u*u*(3-2*u)};
export class Life {
  p:Point; dir:Dir="down"; mode:Choice="Follow"; action:Action="Idle"; accent:Accent="rest";
  goal:Point|null=null; route:Point[]=[]; phase=0; age=0; idle=0; stride=0; speed=0; side=1;
  focus="";bloom=false;index=0; travel=0; cooldown=0; arrived=false; lift=0; echo:Action="Wave"; actionAge=0;
  constructor(p:Point,readonly pace=32){this.p=nearestFree({x:p.x,y:p.y});}
  select(mode:Choice,adult:Person,other?:Person){
    this.mode=mode;this.bloom=false;this.phase=0;this.arrived=false;this.focus="";this.route=[];this.goal=null;this.cooldown=0;this.idle=0;this.travel=0;
    const sign=this.p.x<adult.x?-1:1;
    this.side=sign;
    if(mode==="Explore"||mode==="Catch a star"||mode==="Bring a bloom"){
      const sorted=roomAt(adult)?[]:(sites??=landmarks()).filter(q=>distance(q,adult)<54&&distance(q,this.p)>12)
        .sort((a,b)=>distance(a,this.p)-distance(b,this.p));
      const site=mode==="Explore"?sorted[this.index%Math.max(1,sorted.length)]:null;
      const near=site??offset(adult,sign*24,23);
      this.focus=mode==="Bring a bloom"?"petal":site?.kind??(mode==="Explore"?"footprints":"star");
      this.goal=safe(adult,near);if(distance(this.goal,adult)>58)this.goal=this.aim(adult,other);
    }else if(mode==="Follow"&&other&&distance(other,adult)<50)this.side=sign;
  }
  aim(adult:Person,other?:Person){
    const s=this.side;
    const contact=this.mode==="Hug"||this.mode==="Carry"||this.mode==="Comfort"||this.mode==="Hold hands";
    const dx=this.mode==="Carry"?13:this.mode==="Hold hands"?15:contact?11:16;
    const candidates=[offset(adult,s*dx,contact?3:10),offset(adult,-s*dx,contact?3:10),offset(adult,0,19),offset(adult,0,-20)];
    for(const q of candidates){
      if(blocked(q)||!same(q,adult)||other&&distance(q,other)<12)continue;
      if(q.x!==adult.x)this.side=q.x>adult.x?1:-1;
      return q;
    }
    return safe(adult,offset(adult,s*16,5));
  }
  tick(dt:number,a:Person,b?:Person,calm=false){
    dt=Math.min(dt,100);this.age+=dt;this.cooldown-=dt;
    const oldAction=this.action;
    if(!same(a,this.p)||distance(this.p,a)>180){
      this.select("Follow",a,b);this.p=this.aim(a,b);this.speed=0;this.lift=0;
    }
    if(b&&!same(a,b))b=undefined;
    if((distance(a,this.p)>65||a.moving&&this.mode==="Nap")&&!["Carry","Hold hands","Follow"].includes(this.mode))this.select("Follow",a,b);
    const anchor=this.aim(a,b);
    const fixed=this.mode==="Bring a bloom"&&!this.bloom||this.mode==="Explore"||this.mode==="Catch a star";
    const target=fixed&&this.goal?this.goal:anchor;
    const held=this.mode==="Carry"||this.mode==="Hold hands";
    const waiting=this.mode==="Follow"&&distance(a,this.p)<29&&distance(a,this.p)>14&&!a.moving;
    const gap=distance(target,this.p);
    if(held&&this.arrived&&gap<6&&!blocked(target)){
      this.p=target;this.route=[];
    }else if(!waiting&&gap>1.4&&this.cooldown<=0){
      this.route=walkPath(this.p,target)?.slice(1)??[];
      // Route around body space when crossing to the opposite shoulder.
      for(const body of b?[a,b]:[a]){
        if(this.route.length!==1||distance(this.p,body)<9||distance(target,body)<9)continue;
        const vx=target.x-this.p.x,vy=target.y-this.p.y;
        const u=Math.max(0,Math.min(1,((body.x-this.p.x)*vx+(body.y-this.p.y)*vy)/(vx*vx+vy*vy)));
        if(distance(offset(this.p,vx*u,vy*u),body)>=9)continue;
        for(const shift of [[0,16],[0,-16],[16,0],[-16,0]]){
          const via=offset(body,shift[0],shift[1]);
          if(blocked(via))continue;
          const first=walkPath(this.p,via),last=walkPath(via,target);
          if(first&&last){this.route=first.slice(1).concat(last.slice(1));break;}
        }
      }
      this.cooldown=this.route.length?220:800;
    }
    if(waiting||gap<1.4)this.route=[];
    if(this.route.length){
      this.travel+=dt;
      if(!held||gap>6)this.arrived=false;
      const max=gap>32||a.moving?Math.max(76,this.pace*2.2):this.pace;
      this.speed=Math.min(max,this.speed+dt*.31);
      let left=this.speed*dt/1000;
      while(left>0&&this.route.length){
        const end=this.route[0],d=distance(this.p,end);
        if(d<.01){this.route.shift();continue;}
        const step=Math.min(1.5,d,left);
        const q=offset(this.p,(end.x-this.p.x)*step/d,(end.y-this.p.y)*step/d);
        if(blocked(q)||!same(q,a)){this.route=[];break;}
        this.dir=facing(this.p,end);this.p=q;this.stride+=step;left-=step;
        if(step>=d)this.route.shift();
      }
    }else this.speed=0;
    const moving=this.route.length>0;
    if(!moving&&!this.arrived){this.arrived=true;this.phase=0;}
    this.phase+=dt;
    let act:Action="Idle",m:Accent="rest";
    const t=this.phase, cycle=t%3100;
    if(moving){
      act=this.speed>45?"Run":"Walk";m=this.speed>45?"delight":"listen";this.idle=0;
    }else{
      this.dir="down";
      switch(this.mode){
        case "Hug":case "Comfort":
          this.dir=facing(this.p,a);act=t<330?"Reach":t<3250?"Hug":"Shy";
          m=this.mode==="Comfort"&&t<500?"pout":"tender";
          if(t>4250)this.select("Follow",a,b);
          break;
        case "Carry":act=t<310?"Reach":"Carried";m=t<1600?"delight":"sleepy";break;
        case "Hold hands":act=a.moving?"Walk":"Reach";this.dir=a.moving?a.dir:facing(this.p,a);m="tender";break;
        case "Peekaboo":act=cycle<1400?"Shy":cycle<1850?"Jump":"Laugh";m=cycle<1400?"peek":"delight";break;
        case "Copy me":act=cycle<500?"Curious":this.echo;m="listen";break;
        case "Catch a star":act=cycle<950?"Curious":cycle<1520?"Jump":cycle<2200?"Clap":"Laugh";m=cycle<950?"wonder":"delight";break;
        case "Bring a bloom":
          if(!this.bloom){
            act=t<650?"Curious":"Sit";m="wonder";
            if(t>1350){this.bloom=true;this.phase=0;this.arrived=false;this.cooldown=0;}
          }else{
            this.dir=facing(this.p,a);act=t<1800?"Reach":"Shy";m="tender";
            if(t>3200)this.select("Follow",a,b);
          }
          break;
        case "Explore":act=t<1600?"Curious":t<2600?"Reach":"Clap";m="wonder";if(t<1200)this.dir="up";break;
        case "Rest":act="Sit";m=cycle<1550?"listen":"sleepy";break;
        case "Nap":act=t<560?"Sit":"Sleep";m="sleepy";break;
        case "Wave":case "Laugh":case "Shy":act=this.mode;m=act==="Shy"?"tender":"delight";break;
        default:{
          this.idle+=dt;
          if(a.pose==="sit"){act="Sit";m="tender";}
          else if(this.idle>5600&&!a.moving){
            this.select(loop[this.index++%loop.length],a,b);
          }else if(this.idle<560){act="Curious";m="listen";}
        }
      }
      if(this.mode!=="Follow"&&!held&&!["Nap","Rest","Hug","Comfort"].includes(this.mode)&&this.phase>4600)this.select("Follow",a,b);
      if(this.mode==="Rest"&&this.phase>9000)this.select("Follow",a,b);
    }
    const carrying=this.mode==="Carry"&&this.arrived&&distance(a,this.p)<17;
    this.lift+=(Number(carrying)*7-this.lift)*(1-Math.exp(-dt/130));
    this.action=act;this.accent=m;
    this.actionAge=oldAction===act?this.actionAge+dt:0;
    const blink=this.age%4670,beat=calm?0:Math.floor(this.age/(moving?110:340))%4;
    const detail:Detail={beat,accent:m,blink:blink<105||blink>2450&&blink<2550||blink>2680&&blink<2760,
      gaze:act==="Idle"&&beat===1?Math.sign((b??a).x-this.p.x):0};
    const anim=moving?this.stride*(act==="Run"?15:30):this.actionAge;
    return {frame:sample(act,anim,calm),detail,contact:!moving&&distance(this.p,a)<18&&["Carry","Hold hands","Hug","Comfort"].includes(this.mode)};
  }
}
