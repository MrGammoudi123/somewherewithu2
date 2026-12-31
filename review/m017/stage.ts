import type Phaser from "phaser";
import type {GameBridge} from "@/game/bridge";
import type {Growth} from "@/m016/painter";
import {kidTexture as original} from "@/m016/painter";
import {kidTexture} from "./art";
import {choices,Life,distance,safe,smooth,type Choice,type Person} from "./life";
import {advance,START,UNLOCK,released} from "./time";
import {DEMO} from "@/lib/demo-request";
import {blocked,roomAt} from "@/game/rooms";
import {getPrefs} from "@/lib/prefs";
const growth:Growth={months:7,years:0,rest:7,stage:0,legs:3,torso:6,hair:0,speed:32,season:"winter"};
const looks={host:DEMO.host.appearance,guest:DEMO.guest.appearance};
const id=(name:string)=>document.getElementById(name)!;
const storage=sessionStorage;
type Save={now:number;mode:Choice;x:number;y:number;phase:number;other:boolean;age:number};
export function attach(game:Phaser.Game,b:GameBridge){
  function ready(){
    if(!game.scene)return;
    const scene=game.scene.getScene("world");
    if(scene&&b.scene)start(scene,b);else requestAnimationFrame(ready);
  }
  requestAnimationFrame(ready);
}
function start(scene:Phaser.Scene,b:GameBridge){
  const root=id("review"),role=b.me.role,mate=role==="host"?"guest":"host";
  const saved:Save|null=JSON.parse(storage.m17save||"null");
  let now=saved?.now??START,fast=false,other=saved?.other??false,modern=true;
  let autoWave=false;
  let last=performance.now(),persist=0,emote=0,saw=false,reduced=false,interrupted=false,score=0;
  let caughtAt=-10000;
  let life:Life|undefined,child:Phaser.GameObjects.Image|undefined;
  const shade=scene.add.ellipse(0,0,14,4,0x291434,.32).setVisible(false);
  const fx=scene.add.graphics().setDepth(8902);
  const arm=scene.add.graphics();
  const layer=scene.children.list.find(o=>o.type==="Image"&&(o as Phaser.GameObjects.Image).texture.key==="lightmap") as Phaser.GameObjects.Image|undefined;
  if(scene.game.renderer.type===1){
    // Phaser probes blend support asynchronously. Correct only the local
    // Canvas renderer after verifying this context accepts multiply.
    const probe=document.createElement("canvas").getContext("2d")!;
    probe.globalCompositeOperation="multiply";
    if(probe.globalCompositeOperation==="multiply"){
      (scene.game.renderer as Phaser.Renderer.Canvas.CanvasRenderer).blendModes[2]="multiply";
    }else layer?.setAlpha(.18);
  }
  const solo=storage.m17solo==="1";
  root.innerHTML=`<div class="rail"><div><small>Rehearsal</small><output id="clock"></output></div>
  <button id="speed" class="hot">30×</button><button id="compare" hidden>M017</button>
  <button id="quick" hidden>Hug</button><button id="tools">Controls</button><span id="status"></span></div>
  <section id="sheet" hidden><p id="note"></p><div class="list" id="actions"></div>
  <p>Review options</p><div class="list"><button id="swap">Play as ${DEMO[mate].name}</button><button id="solo">${solo?"Bring partner":"Solo"}</button><button id="rejoin">Reconnect</button><button id="again">Restart 00:12</button><button id="repeat" hidden>Replay entry</button><button id="close">Done</button></div></section>`;
  const setText=(name:string,v:string)=>{if(id(name).textContent!==v)id(name).textContent=v;};
  const availableMate=()=>b.partner?.online&&roomAt(b.partner)===roomAt(b.local)?b.partner:undefined;
  const people=():[Person,Person|undefined]=>{const second=availableMate();return other&&second?[second,b.local]:[b.local,second];};
  function save(){
    storage.m17position=JSON.stringify({x:b.local.x,y:b.local.y});
    storage.m17save=JSON.stringify({now,other,mode:life?.mode,x:life?.p.x,y:life?.p.y,age:life?.age,phase:life?.phase});
  }
  const sheet=id("sheet");
  const close=()=>{sheet.hidden=true;setText("tools",life?"Moments":"Controls");};
  const choose=(a:Choice)=>{
    if(!life)return;
    interrupted=true;autoWave=false;
    const [p,q]=people();
    life.select(a,p,q);
    if(a==="Copy me"){
      life.echo=(["Wave","Laugh"] as const)[life.index++%2];
      if(!other)localEmote(life.echo==="Wave"?"wave":"laugh");
    }
    close();
  };
  function open(){
    if(!sheet.hidden){close();return;}
    sheet.hidden=false;setText("tools","Close");
    const list=id("actions");list.replaceChildren();
    const button=(text:string,on:()=>void,active=false)=>{
      const el=document.createElement("button");el.textContent=text;el.onclick=on;el.setAttribute("aria-pressed",String(active));list.append(el);
    };
    if(!life){
      setText("note","Starts at 00:12. Explore with the joystick or arrow keys. The 30× option speeds up the wait only.");
      return;
    }
    setText("note","Choose who she plays with, then choose a moment.");
    for(const isMate of [false,true]){
      if(isMate&&!availableMate())continue;
      button(DEMO[isMate?mate:role].name,()=>{other=isMate;life?.select("Follow",...people());sheet.hidden=true;open();},other===isMate);
    }
    for(const option of choices)button(option,()=>choose(option),life.mode===option);
  }
  id("tools").onclick=open;id("close").onclick=close;
  id("speed").onclick=()=>{fast=!fast;setText("speed",fast?"1×":"30×");};
  id("compare").onclick=()=>{modern=!modern;setText("compare",modern?"M017":"M016");};
  id("quick").onclick=()=>{if(life?.mode==="Catch a star")choose("Catch a star");else choose("Hug");};
  id("again").onclick=()=>{now=START;save();storage.removeItem("m17position");storage.removeItem("m17save");location.reload();};
  id("swap").onclick=()=>{save();storage.m17role=mate;location.reload();};
  id("solo").onclick=()=>{other=false;save();storage.m17solo=solo?"0":"1";location.reload();};
  id("rejoin").onclick=()=>{save();location.reload();};
  id("repeat").onclick=()=>{now=UNLOCK;interrupted=false;child?.destroy();child=undefined;life=undefined;close();};
  const hide=()=>{child?.setVisible(false);shade.setVisible(false);arm.clear();fx.clear();};
  const localEmote=b.scene!.localEmote;
  function echo(key:string,isOther:boolean){
    if(!life||now<UNLOCK+9500||life.mode==="Carry"||life.mode==="Hold hands")return;
    if(life.mode==="Copy me"){life.echo=key==="wave"?"Wave":key==="laugh"?"Laugh":"Clap";life.phase=0;return;}
    const response:Record<string,Choice>={sad:"Comfort",heart:"Hug",flower:"Shy",wave:"Wave",laugh:"Laugh",sleepy:"Rest",sparkle:"Catch a star"};
    if(response[key]){other=isOther;life.select(response[key],...people());}
  }
  b.scene!.localEmote=(key)=>{localEmote(key);echo(key,false);};
  scene.input.on("pointerdown",(pointer:Phaser.Input.Pointer)=>{
    if(!life||life.mode!=="Catch a star"||!sheet.hidden)return;
    const tap=scene.cameras.main.getWorldPoint(pointer.x,pointer.y);
    if(distance(tap,{x:life.p.x,y:life.p.y-27})>23||life.phase<350||now-caughtAt<900||life.route.length)return;
    caughtAt=now;
    score++;life.phase=1050;life.actionAge=0;
    b.scene?.burst("sparkle",5,{x:life.p.x,y:life.p.y-23});
    setText("quick","★ "+score);
  });
  const pageHide=()=>save();
  window.addEventListener("pagehide",pageHide);
  scene.events.once("shutdown",()=>{window.removeEventListener("pagehide",pageHide);root.replaceChildren();});
  scene.events.on("postupdate",()=>{
    const instant=performance.now(),dt=Math.max(0,instant-last);last=instant;
    now=advance(now,dt,fast);
    const seconds=Math.floor((now-START)/1000)+720;
    setText("clock",new Date(seconds*1000).toISOString().slice(11,19));
    if(instant-persist>500){persist=instant;save();}
    const openGate=released(now);
    id("speed").hidden=openGate;
    for(const name of ["quick","compare","repeat"])id(name).hidden=!openGate;
    if(!openGate){hide();setText("status","Midnight Hill · "+b.me.name);return;}
    if(!life){
      const resume=saved&&released(saved.now)&&Number.isFinite(saved.x)&&now-UNLOCK>1000;
      const pos=resume?{x:saved.x,y:saved.y}:safe(b.local,{x:b.local.x+18,y:b.local.y+43});
      life=new Life(pos,growth.speed);
      if(resume){
        life.select(saved.mode||"Follow",...people());life.age=saved.age||0;life.phase=saved.phase||0;life.arrived=true;
      }
      child=scene.add.image(pos.x,pos.y,"dot").setOrigin(.5,1);
      scene.registry.set("reviewLantern",child);
      close();
    }
    if(b.finaleOpen||b.hud.playing||b.cinema.inside){hide();return;}
    const mateHere=availableMate();
    if(mateHere){saw=true;if(mateHere.emote&&mateHere.emoteAt>emote){emote=mateHere.emoteAt;echo(mateHere.emote,true);}}
    else if(saw&&other){other=false;life.select("Follow",b.local);}
    if(autoWave&&now-UNLOCK>11900){autoWave=false;other=false;life.select("Follow",...people());}
    const [a,second]=people(),age=now-UNLOCK;
    reduced=getPrefs().calm||matchMedia("(prefers-reduced-motion: reduce)").matches;
    const entrance=age<9500&&!interrupted;
    if(entrance&&age<2600){
      life.dir="up";life.mode="Follow";
    }
    const elapsed=entrance&&age<2600?0:dt;
    const look=life.tick(elapsed,a,second,reduced);
    if(entrance&&age<2600)life.route=[];
    if(entrance){
      if(age<2600){
        life.dir=age<1250?"up":"down";
        look.frame=age<1300?"stand":age<1750?"curious":age<2230?"shy":"wave0";
        look.detail={accent:age<2000?"wonder":"tender",beat:0,gaze:0,blink:false};
      }else if(age<4500&&life.action==="Idle")look.frame="wave1";
      if(age>=4600&&age-dt<4600&&life.mode==="Follow")life.select("Hug",a,second);
      if(age>=1500&&age-dt<1500&&!a.moving&&!reduced)localEmote("wave");
      if(age>=5400&&age-dt<5400&&!a.moving&&!reduced)localEmote("heart");
      if(age>=8900&&age-dt<8900&&second){other=!other;autoWave=true;life.select("Wave",second,a);}
    }
    const {p,mode}=life;
    const tex=modern?kidTexture(scene,looks,growth,look.frame,life.dir,false,look.detail):original(scene,looks,growth,look.frame,life.dir);
    const x=Math.round(p.x),y=Math.round(p.y-life.lift);
    const opacity=entrance&&!reduced?smooth(age/1050):1;
    child!.setVisible(true).setPosition(x,y).setDepth(p.y+.4).setTexture(tex.key).setFlipX(tex.flip).setAlpha(opacity);
    shade.setVisible(life.lift<3).setPosition(x,Math.round(p.y)-1).setDepth(p.y-1).setAlpha(opacity*.29);
    arm.clear();fx.clear();
    if(look.contact){
      const s=p.x>a.x?1:-1,color=looks[other?mate:role];
      const ax=Math.round(a.x+5*s),ay=Math.round(a.y-(mode==="Carry"?9:mode==="Hold hands"?7:10));
      const end=x-4*s,ey=y-(mode==="Carry"?8:mode==="Hold hands"?7:11);
      arm.setDepth(Math.max(p.y,a.y)+1);
      const n=Math.max(1,Math.abs(ax-end),Math.abs(ay-ey));
      for(let i=0;i<=n;i++)arm.fillStyle(parseInt((i<n*.63?color.outfit:color.skin).slice(1),16)).fillRect(Math.round(ax+(end-ax)*i/n)-1,Math.round(ay+(ey-ay)*i/n)-1,3,3);
    }
    setText("quick",mode==="Catch a star"?"Tap ★ "+score:"Hug");
    if(mode==="Bring a bloom"&&life.goal){
      const px=life.bloom?x+(life.dir==="left"?-8:8):Math.round(life.goal.x);
      const py=life.bloom?y-11:Math.round(life.goal.y)-6;
      fx.fillStyle(0x5bb77b).fillRect(px,py,1,6).fillRect(px-2,py+3,2,1)
        .fillStyle(0xff96ad).fillRect(px-2,py-1,5,3).fillRect(px-1,py-2,3,5).fillStyle(0xffefac).fillRect(px,py,1,1);
    }
    if(mode==="Explore"&&life.action==="Reach"&&modern){
      const px=x+9, py=y-11;
      fx.fillStyle(0xffc06c,.8).fillRect(px,py,3,2).fillRect(px+4,py,3,2)
        .fillStyle(0x664463).fillRect(px+3,py,1,3);
    }
    if(!reduced&&modern){
      const t=life.phase%3100;
      if(mode==="Hold hands"&&a.moving&&Math.floor(life.age/240)%2===0){
        fx.fillStyle(0xffd59c,.75).fillRect(x-4,y-1,2,1);
      }
      if(entrance&&age<4400){
        for(let i=0;i<12;i++){
          const k=(age/2100+i/12)%1;
          fx.fillStyle(0xffdf94,(1-k)*opacity).fillRect(x+Math.round(Math.sin(i*4+k*2)*(10+13*k)),y-4-Math.round(k*31),1,2);
        }
      }
      if(mode==="Catch a star"&&!life.route.length){
        const dx=x+Math.round(13*Math.cos(t/800)),dy=y-24-Math.round(10*Math.abs(Math.sin((t-1350)/980)));
        fx.fillStyle(0xffdc74).fillRect(dx-2,dy,5,1).fillRect(dx,dy-2,1,5).fillStyle(0xfff7c4).fillRect(dx,dy,1,1);
      }
      if((mode==="Hug"||mode==="Comfort")&&look.contact&&t>500&&t<2450){
        const hy=y-27-Math.round(t/260);
        fx.fillStyle(0xff93a8,Math.sin(Math.PI*(t-500)/1950)).fillRect(x-2,hy,2,2).fillRect(x+1,hy,2,2).fillRect(x-1,hy+1,3,2).fillRect(x,hy+3,1,1);
      }
      if(mode==="Nap"&&t<2100)fx.fillStyle(0xffefd3,.8).fillRect(x-6,y-15-Math.floor(t/450),2,2);
    }
    if(mode==="Catch a star"&&reduced)fx.fillStyle(0xffda88).fillRect(x-2,y-27,5,1).fillRect(x,y-29,1,5);
    setText("status",mode==="Catch a star"?"Tap the star":entrance?"First hello":mode+" · "+(life.focus||DEMO[other?mate:role].name));
    const trace=[mode,life.action,Math.round(p.x),Math.round(p.y),Number(blocked(p)),Math.round(distance(p,a)),other?mate:role].join(",");
    if(root.dataset.state!==trace)root.dataset.state=trace;
  });
}
