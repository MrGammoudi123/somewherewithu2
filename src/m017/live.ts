import type Phaser from "phaser";
import type {GameBridge,Dir} from "@/game/bridge";
import {blocked,roomAt,type Point} from "@/game/rooms";
import {getPrefs} from "@/lib/prefs";
import type {Frame,KidPose,Growth,Looks} from "@/m016/painter";
import {legacy} from "@/m016/motion";
import {Life,distance,safe,type Choice,type Person} from "./life";
import type {Detail,Accent} from "./art";
import { choiceFor, type Moment } from "./actions";
type Role="guest"|"host";
type Adult=Person&{online:boolean};
type Body=Point&{pose:KidPose;m17Frame?:Frame;dir:Dir;lift:number;visible:boolean;alpha:number;depthBias:number;m17Detail?:Detail};
type Accepted={id:number;kind:Moment;by:Role;at:number};
const response:Record<string,Choice>={sad:"Comfort",heart:"Shy",flower:"Shy",wave:"Wave",laugh:"Laugh",sleepy:"Rest",sparkle:"Catch a star"};
const quiet=()=>getPrefs().calm||window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export function ordinaryDetail(pose:Frame,time:number):Detail{
  const calm=quiet(),walk=pose.startsWith("walk")||pose.startsWith("run");
  const accent:Accent=pose==="sleep"||pose==="carried"?"sleepy":pose==="hug"||pose==="snuggle"||pose==="shy"?"tender":pose==="happy"||pose==="laugh"||pose==="jump"||pose.startsWith("clap")?"delight":pose==="curious"?"wonder":walk?"listen":"rest";
  return {accent,beat:calm?0:Math.floor(time/(walk?110:340))%4,blink:!walk&&pose!=="sleep"&&time%4670<105,gaze:0};
}
/** Presentation of already approved shared intentions. All positions are local visual
 * simulation, as before. No network, storage, authorization, or independent state writes. */
export class LiveMoments {
  private life?:Life;
  private actId=-1;
  private pending?:{choice:Choice;role:Role;at:number};
  private autoUntil=0;
  private autoRole?:Role;
  private fx:Phaser.GameObjects.Graphics;
  private arm:Phaser.GameObjects.Graphics;
  private lantern:Phaser.GameObjects.Image;
  private star?:Point;
  private mode?:Choice;
  private lastCatch=0;
  private prior:GameBridge["onEmote"];
  private echo:GameBridge["onEmote"];
  private press:(p:Phaser.Input.Pointer)=>void;
  constructor(private scene:Phaser.Scene,private b:GameBridge,private looks:Looks){
    this.fx=scene.add.graphics().setDepth(8902);
    this.arm=scene.add.graphics();
    this.lantern=scene.add.image(0,0,"halo").setBlendMode(1).setDepth(8901).setScale(.75).setTint(0xffce9c).setVisible(false);
    this.prior=b.onEmote;
    this.echo=(mine,key)=>{
      this.prior(mine,key);
      const role=mine?b.me.role:(b.me.role==="host"?"guest":"host");
      if(this.life?.mode==="Copy me"&&(this.actId>=0||this.autoRole===role)){
        this.life.echo=key==="wave"?"Wave":key==="laugh"?"Laugh":"Clap";this.life.phase=0;return;
      }
      if(response[key])this.pending={choice:response[key],role,at:performance.now()};
    };
    b.onEmote=this.echo;
    this.press=(pointer)=>{
      if(!this.star||this.mode!=="Catch a star"||this.b.uiOpen)return;
      const q=scene.cameras.main.getWorldPoint(pointer.x,pointer.y),t=performance.now();
      if(distance(q,this.star)>23||t-this.lastCatch<900||!this.life)return;
      this.lastCatch=t;this.life.phase=1050;this.life.actionAge=0;
      this.b.scene?.burst("sparkle",5,this.star);
    };
    scene.input.on("pointerdown",this.press);
  }
  begin(){this.fx.clear();this.arm.clear();this.star=undefined;this.mode=undefined;}
  clear(){this.begin();this.life=undefined;this.actId=-1;this.pending=undefined;this.autoUntil=0;this.autoRole=undefined;this.lantern.setVisible(false);}
  private reset(k:Body,a:Adult,g:Growth,mode:Choice,other?:Adult){
    const pos=roomAt(k)===roomAt(a)&&distance(k,a)<70&&!blocked(k)?{x:k.x,y:k.y}:safe(a,{x:a.x+16,y:a.y+8});
    this.life=new Life(pos,g.speed);this.life.select(mode,a,other?.online?other:undefined);
  }
  tickAccepted(act:Accepted,k:Body,a:Adult,other:Adult,g:Growth,now:number,dt:number){
    this.pending=undefined;this.autoUntil=0;this.autoRole=undefined;
    if(!a.online){this.life=undefined;this.actId=-1;return false;}
    if(this.actId!==act.id||!this.life){
      this.actId=act.id;this.reset(k,a,g,choiceFor(act.kind),other);
      // Reconnect into a bounded, deterministic approximation of the accepted elapsed beat.
      let age=Math.max(0,Math.min(13000,now-act.at));
      while(age>0){const step=Math.min(100,age);this.life!.tick(step,a,other.online?other:undefined,quiet());age-=step;}
    }
    return this.apply(k,a,other,dt,act.by);
  }
  automatic(k:Body,a:Adult,other:Adult,role:Role,g:Growth,time:number,dt:number){
    if(this.actId>=0){this.life=undefined;this.actId=-1;}
    const p=this.pending;this.pending=undefined;
    if(p&&p.role===role&&performance.now()-p.at<2200&&roomAt(k)===roomAt(a)&&distance(k,a)<55&&!a.moving){
      this.reset(k,a,g,p.choice,other);this.autoUntil=time+5200;this.autoRole=role;
    }
    if(!this.life||this.autoRole!==role||time>this.autoUntil||a.moving||distance(k,a)>65){this.stop();return false;}
    return this.apply(k,a,other,dt,role);
  }
  stop(){this.life=undefined;this.actId=-1;this.autoUntil=0;this.autoRole=undefined;this.pending=undefined;}
  private apply(k:Body,a:Adult,other:Adult,dt:number,role:Role){
    const life=this.life!,look=life.tick(dt,a,other.online?other:undefined,quiet());
    if(blocked(life.p)||roomAt(life.p)!==roomAt(a))return false;
    Object.assign(k,{x:life.p.x,y:life.p.y,dir:life.dir,pose:legacy(look.frame),m17Frame:look.frame,lift:life.lift,alpha:1,depthBias:0,m17Detail:look.detail});
    this.mode=life.mode;
    if(roomAt(k)!==roomAt(this.b.local))return true;
    const x=Math.round(k.x),y=Math.round(k.y-k.lift),t=life.phase%3100;
    if(life.mode==="Bring a bloom"&&life.goal){
      const px=life.bloom?x+(life.dir==="left"?-8:8):Math.round(life.goal.x),py=life.bloom?y-11:Math.round(life.goal.y)-6;
      this.fx.fillStyle(0x5bb77b).fillRect(px,py,1,6).fillRect(px-2,py+3,2,1).fillStyle(0xff96ad).fillRect(px-2,py-1,5,3).fillRect(px-1,py-2,3,5).fillStyle(0xffefac).fillRect(px,py,1,1);
    }
    if(life.mode==="Catch a star"&&!life.route.length){
      const calm=quiet(),px=x+(calm?0:Math.round(13*Math.cos(t/800))),py=y-24-(calm?3:Math.round(10*Math.abs(Math.sin((t-1350)/980))));
      this.star={x:px,y:py};this.fx.fillStyle(0xffdc74).fillRect(px-2,py,5,1).fillRect(px,py-2,1,5).fillStyle(0xfff7c4).fillRect(px,py,1,1);
    }
    if(look.contact&&(life.mode==="Hug"||life.mode==="Comfort"))this.contact(k,a,role,"hug");
    if(life.mode==="Nap"&&!quiet()&&t<2100)this.fx.fillStyle(0xffefd3,.8).fillRect(x-6,y-15-Math.floor(t/450),2,2);
    return true;
  }
  contact(k:Body,a:Adult,role:Role,mode:"hug"|"carry"|"hold"){
    if(!a.online||roomAt(k)!==roomAt(a)||roomAt(k)!==roomAt(this.b.local)||distance(k,a)>22)return;
    const s=k.x>a.x?1:-1,color=this.looks[role],x=Math.round(k.x),y=Math.round(k.y-k.lift);
    const ax=Math.round(a.x+5*s),ay=Math.round(a.y-(mode==="carry"?9:mode==="hold"?7:10)),end=x-4*s,ey=y-(mode==="carry"?8:mode==="hold"?7:11);
    this.arm.setDepth(Math.max(k.y,a.y)+1);
    const n=Math.max(1,Math.abs(ax-end),Math.abs(ay-ey));
    for(let i=0;i<=n;i++)this.arm.fillStyle(parseInt((i<n*.63?color.outfit:color.skin).slice(1),16)).fillRect(Math.round(ax+(end-ax)*i/n)-1,Math.round(ay+(ey-ay)*i/n)-1,3,3);
  }
  light(k:Body,now:number){
    const h=new Date(now+3600000).getUTCHours(),night=h>=19||h<7;
    this.lantern.setPosition(k.x,k.y-k.lift-12).setAlpha((quiet() ? .065 : .13)*k.alpha).setVisible(k.visible&&night&&roomAt(k)===roomAt(this.b.local));
  }
  destroy(){if(this.b.onEmote===this.echo)this.b.onEmote=this.prior;this.scene.input.off("pointerdown",this.press);this.clear();this.fx.destroy();this.arm.destroy();this.lantern.destroy();}
}
