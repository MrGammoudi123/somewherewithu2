// Pure, strict post-restore adapter. Never copies a protected source file into Git.
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
const root=process.env.SWY_M017_ROOT||process.cwd(), marker="/* M017 authorized living moments */";
export function adapt(file,s){
  if(s.includes(marker))return s;
  const replace=(from,to)=>{if(s.split(from).length!==2)throw Error("[m017] Unexpected integration anchor: "+file);s=s.replace(from,()=>to);};
  const inject=(from,extra)=>replace(from,from+extra);
  switch(file){
    case "confidential/shared.ts":
      inject("export const ACTS = {","\n  ...M017_ACTS,");
      s='import { M017_ACTS } from "@/m017/actions";\n'+s;break;
    case "confidential/server/index.ts":
      inject('if (!Object.hasOwn(ACTS, cmd.kind)) return no("invalid");','\n      if (isMoment(cmd.kind) && !s.seen[role].reveal) return no("turn");');
      replace("family = { ...s.family, carry: null };","family = isMoment(cmd.kind) ? { with: role, hold: null, carry: null } : { ...s.family, carry: null };");
      s='import { isMoment } from "@/m017/actions";\n'+s;break;
    case "confidential/client/art.ts":
      replace('import { paintKid as renderM016, kidTexture as textureM016 } from "@/m016/painter";','import { paintKid as renderM016, kidTexture as textureM016 } from "@/m017/art";');
      break;
    case "confidential/client/ui.ts":
      inject('const box = (this.sheet = el("div", "c9-sheet"));','\n    const momentsTitle = el("h3", "", "Moments");');
      replace('row(button("Album", () => this.album()), button("Close", () => this.closeSheet()))','row(button("Album", () => this.album()), button("Moments", () => { momentsTitle.scrollIntoView({ block: "start" }); }), button("Close", () => this.closeSheet()))');
      replace('el("h3", "", "With the cat"),','momentsTitle, row(who("Follow me", me), ...MOMENTS.map(([label, kind]) => act(label, kind))),\n      el("h3", "", "With the cat"),');
      s='import { MOMENTS } from "@/m017/actions";\n'+s;break;
    case "confidential/client/companion.ts":
      replace('import { KH, kidTexture, type Growth, type KidPose } from "./art";','import { KH, type Growth, type KidPose } from "./art";');
      replace('pose: KidPose = "stand";','pose: KidPose = "stand"; m17Frame?: Frame; m17Detail?: Detail;');
      replace('kidTexture(this.host.scene, looks, g, this.pose, this.dir, this.cream)','textureM017(this.host.scene, looks, g, this.m17Frame ?? this.pose, this.dir, this.cream, this.m17Detail ?? ordinaryDetail(this.m17Frame ?? this.pose, time))');
      inject('private extras: Record<string, Phaser.GameObjects.Image> = {};','\n  private m17: LiveMoments;\n  clearMoments() { this.m17.clear(); this.kid.m17Detail = undefined; this.kid.m17Frame = undefined; }');
      inject('constructor(private host: SceneHost, public kid: Kid, private actors: Record<Role, Actor>) {','\n    this.m17 = new LiveMoments(host.scene, host.bridge, host.looks);');
      replace('const k = this.kid, b = this.host.bridge, cat = this.host.cat;','const k = this.kid, b = this.host.bridge, cat = this.host.cat;\n    this.m17.begin(); k.m17Detail = undefined; k.m17Frame = undefined;');
      replace('if (act) this.perform(act.kind, act.by, now - act.at, g, time, dt, (o) => (catOrder = o), act.id);',`if (act && isMoment(act.kind)) {
      this.fading = null; this.mood = null;
      const a = this.who(act.by), mate = this.who(act.by === "host" ? "guest" : "host");
      if (!this.m17.tickAccepted({ ...act, kind: act.kind }, k, a, mate, g, now, dt * 1000)) {
        if (person && target) this.follow(s, person, target, g, now, time, dt);
        else this.homeDay(g, now, time, dt);
      }
    } else if (act) { this.m17.stop(); this.perform(act.kind, act.by, now - act.at, g, time, dt, (o) => (catOrder = o), act.id); }`);
      replace('else if (s.sleepUntil > now) this.sleep();','else if (s.sleepUntil > now) { this.m17.stop(); this.sleep(); }');
      inject('else if (target && s.family.carry === target && person!.online) {','\n      this.m17.stop();');
      inject('else if (target && s.family.hold === target) {','\n      this.m17.stop();');
      replace('} else if (person) this.follow(s, person, target!, g, now, time, dt);\n    else this.homeDay(g, now, time, dt);',`} else if (person && target) {
      const mate = this.who(target === "host" ? "guest" : "host");
      if (b.hud.playing || b.cinema.inside) { this.m17.stop(); this.follow(s, person, target, g, now, time, dt); }
      else if (!this.m17.automatic(k, person, mate, target, g, time, dt * 1000)) this.follow(s, person, target, g, now, time, dt);
    } else { this.m17.stop(); this.homeDay(g, now, time, dt); }
    if (!act && target && person) {
      if (s.family.hold === target) this.m17.contact(k, person, target, "hold");
      else if (s.family.carry === target) this.m17.contact(k, person, target, "carry");
    }
    this.m17.light(k, now);`);
      replace('k.pose = `walk${Math.floor(time / (speed > 45 ? 95 : 150)) % 4}` as KidPose;', 'k.pose = `walk${Math.floor(time / (speed > 45 ? 95 : 150)) % 4}` as KidPose; if (speed > 45) k.m17Frame = `run${Math.floor(time / 95) % 4}` as Frame;');
      replace('if (k.pose === "sleep") {\n      if (roomAt(cat)?.id !== "home-in")','if (k.pose === "sleep" && roomAt(k)?.id === "home-in") {\n      if (roomAt(cat)?.id !== "home-in")');
      replace('destroy() { this.kid.destroy(); for (const e of Object.values(this.extras)) e.destroy(); }','destroy() { this.m17.destroy(); this.kid.destroy(); for (const e of Object.values(this.extras)) e.destroy(); }');
      s='import { isMoment } from "@/m017/actions";\nimport { LiveMoments, ordinaryDetail } from "@/m017/live";\nimport { kidTexture as textureM017, type Detail } from "@/m017/art";\nimport type { Frame } from "@/m016/painter";\n'+s;break;
    case "confidential/client/main.ts":
      inject('const start = (kind: "reveal" | "cake", mark: boolean, offset = 0) => {','\n    friends.clearMoments();');
      break;
    default:throw Error("Unexpected protected path");
  }
  return marker+"\n"+s;
}
const files=["confidential/shared.ts","confidential/server/index.ts","confidential/client/art.ts","confidential/client/ui.ts","confidential/client/companion.ts","confidential/client/main.ts"];
if(!existsSync(join(root,files[0]))){
  if(process.env.VERCEL_ENV === "production" && process.env.SWY_INDEPENDENT_COPY !== "1")throw Error("[m017] Missing authenticated restore.");
  console.log("[m017] Public-only build; no private patch.");process.exit(0);
}
const out=files.map(file=>({file,source:adapt(file,readFileSync(join(root,file),"utf8"))}));
for(const {file,source} of out)writeFileSync(join(root,file),source);
console.log("[m017] Protected action, renderer, and companion integration verified.");
