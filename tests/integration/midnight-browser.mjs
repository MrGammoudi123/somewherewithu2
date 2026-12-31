// Run against an explicitly disposable localhost PostgreSQL database. No live data.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { T } from "../../src/i18n/tn.ts"; // same strings the player sees

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const url = new URL(process.env.SWY_TEST_DATABASE_URL || "");
assert(["127.0.0.1","localhost","[::1]"].includes(url.hostname) && url.pathname === "/arena_test", "Use dedicated localhost arena_test");
const schema = "midnight_test_" + randomBytes(6).toString("hex");
const admin = new pg.Client({connectionString:url.href});
url.searchParams.set("options","-c search_path="+schema);
const db = new pg.Client({connectionString:url.href});
const secret = randomBytes(32).toString("hex"), codes = [randomBytes(16).toString("hex"),randomBytes(16).toString("hex")];
const hash = v => createHash("sha256").update(secret+":"+v.toUpperCase()).digest("hex");
const port = Number(process.env.SWY_TEST_PORT || 3317), base = "http://127.0.0.1:"+port;
let child, browser, made = false, logs = "";
const pass = x => console.log("PASS "+x);
async function shutdown() {
  if (child && child.exitCode === null && child.signalCode === null) { const exit=once(child,"exit"); child.kill("SIGTERM"); await exit; }
}
async function launch(rehearsal) {
  logs="";
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)], {
    env:{...process.env,DATABASE_URL:url.href,SESSION_SECRET:secret,INVITE_CODE_HOST:codes[0],INVITE_CODE_GUEST:codes[1],COOKIE_SECURE:"false",MIDNIGHT_REHEARSAL:rehearsal?"true":"false",NEXT_TELEMETRY_DISABLED:"1"},stdio:["ignore","pipe","pipe"]
  });
  child.stdout.on("data",x=>logs+=x); child.stderr.on("data",x=>logs+=x);
  for(let i=0;i<100;i++){try{if((await fetch(base+"/api/health")).ok)return;}catch{} await sleep(200);}
  throw Error("Server failed to start");
}
async function waitFor(fn, label, timeout=15000) {
  const end=performance.now()+timeout;
  while(performance.now()<end){try{const result=await fn();if(result)return result;}catch{}await sleep(150);}
  throw Error("Timed out: "+label);
}
async function state(ctx){const r=await ctx.request.get(base+"/api/world/midnight");assert.equal(r.status(),200);return r.json();}
async function me(ctx){const r=await ctx.request.get(base+"/api/me");assert.equal(r.status(),200);return r.json();}
const pos = async ctx => (await me(ctx)).position;
const getTarget = async page => Number(await page.getByLabel(T.midnight.countdown).getAttribute("data-event-at"));
async function login(ctx, page, code) {
  await page.goto(base);
  await page.getByLabel(T.gate.label).fill(code);
  await page.getByRole("button",{name:T.gate.open}).click();
  await page.locator("canvas").waitFor({timeout:30000});
  await page.getByRole("button",{name:T.menu.label}).waitFor();
}
async function moveTo(page, ctx, axis, target) {
  // Walk via real keyboard controls; stop based on the actual synced position.
  const initial = (await pos(ctx))[axis], key = axis==="x"?(target>initial?"ArrowRight":"ArrowLeft"):(target>initial?"ArrowDown":"ArrowUp");
  if(Math.abs(initial-target)<8)return;
  await page.bringToFront(); await page.keyboard.down(key);
  try { await waitFor(async()=> {const now=(await pos(ctx))[axis]; return target>initial?now>=target-7:now<=target+7;}, "walk to "+axis+"="+target, 15000); }
  finally { await page.keyboard.up(key); }
  await sleep(350);
  console.log("Walked",axis,target,Math.round((await pos(ctx))[axis]));
}
try {
  await admin.connect(); await admin.query("create schema "+schema); made=true; await db.connect();
  await db.query(`
    create table players (id serial primary key, role text not null unique, name text not null, invite_hash text not null, appearance jsonb not null, onboarded boolean not null default false, created_at timestamp not null default now());
    create table sessions (id serial primary key, token_hash text not null unique, player_id integer not null, expires_at timestamp not null, created_at timestamp not null default now());
    create table presence (player_id integer primary key, x double precision not null, y double precision not null, dir text not null default 'down', moving boolean not null default false, pose text not null default 'none', zone text not null default 'arrival', emote text, emote_at timestamp, updated_at timestamp not null default now());
    create table messages (id serial primary key, player_id integer not null, text text not null, created_at timestamp not null default now());
    create table interactions (id serial primary key, kind text not null, from_id integer not null, to_id integer not null, status text not null default 'pending', anchor_x double precision, anchor_y double precision, created_at timestamp not null default now(), resolved_at timestamp);
    create table journal_entries (id serial primary key, author_id integer not null, title text not null, body text not null, created_at timestamp not null default now());
    create table world_state (key text primary key, value jsonb not null, updated_at timestamp not null default now());
  `);
  const look={skin:"#e5bd98",hair:"#493324",hairStyle:"short",outfit:"#799bd4"};
  await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(17,'host','Test Host',$1,$2,true),(29,'guest','Test Guest',$3,$2,true)",[hash(codes[0]),look,hash(codes[1])]);
  await db.query("insert into presence(player_id,x,y,dir) values(17,472,600,'up'),(29,488,608,'up')");
  await db.query("insert into world_state(key,value) values('existing-progress','{\"tree\":3}')");
  await db.query("insert into journal_entries(author_id,title,body) values(29,'Prior memory','Kept intact')");
  const before=(await db.query("select * from world_state where key not like 'm0072:%' and key not like 'm008:%' and key not like 'm012:%' order by key")).rows;
  await launch(true);
  assert.equal((await fetch(base+"/api/world/midnight")).status,401);
  browser=await chromium.launch({headless:true, executablePath:process.env.SWY_CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const h=await browser.newContext({viewport:{width:1100,height:750}});
  const g=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  // Shift the guest's JS wall clock, not performance.now or browser cookies.
  await g.addInitScript(()=>{const Native=Date; const offset=86400000*4; class Skewed extends Native {constructor(...args){super(...(args.length?args:[Native.now()+offset]));}static now(){return Native.now()+offset;}}window.Date=Skewed;});
  const hp=await h.newPage(), gp=await g.newPage();
  await login(h,hp,codes[0]); await login(g,gp,codes[1]);
  assert.equal((await me(h)).me.id,17);assert.equal((await me(g)).me.id,29);
  await hp.getByRole("button",{name:T.midnight.start}).waitFor();
  await waitFor(async()=> (await state(g)).mode==="rehearsal","guest rehearsal mode");
  assert.equal((await g.request.post(base+"/api/world/midnight",{data:{action:"start"}})).status(),403);
  pass("independent authenticated browser sessions; unauthorized and guest-start rejected");
  // First prove normal movement and Journal using actual UI, before triggering the clock.
  const old=(await pos(h)).y;
  await hp.bringToFront();await hp.locator("canvas").first().waitFor();
  // A fixed short press can fall between two frames of a slow renderer: hold until the server has seen the walk.
  await hp.keyboard.down("ArrowUp");
  try { await waitFor(async()=> (await pos(h)).y<old-8,"host keyboard movement"); } finally { await hp.keyboard.up("ArrowUp"); }
  const seen=await gp.waitForResponse(r=>r.url().endsWith("/api/world/sync")&&r.ok(),{timeout:10000});
  assert.equal((await seen.json()).partner.name,"Test Host");
  await hp.getByRole("button",{name:T.menu.label}).click();await hp.getByRole("button",{name:T.menu.journal}).click();
  await hp.getByPlaceholder(T.journal.titlePh).fill("M007 browser test");await hp.getByPlaceholder(T.journal.bodyPh).fill("Journal fixture");
  await hp.getByRole("button",{name:T.journal.save}).click();await hp.getByText("M007 browser test",{exact:true}).waitFor();await hp.getByRole("button",{name:T.journal.close}).click();
  await gp.getByRole("button",{name:T.menu.label}).click();await gp.getByRole("button",{name:T.menu.journal}).click();
  await gp.getByText("M007 browser test",{exact:true}).waitFor();await gp.getByText("Prior memory",{exact:true}).waitFor();await gp.getByRole("button",{name:T.journal.close}).click();
  pass("browser keyboard movement synced to guest; Journal saved and visible in guest session");
  await hp.getByRole("button",{name:T.midnight.start}).click();
  await hp.getByLabel(T.midnight.countdown).waitFor();await gp.getByLabel(T.midnight.countdown).waitFor();
  const at=await getTarget(hp); assert.equal(await getTarget(gp),at); assert.equal((await state(h)).realAt,Date.parse("2026-12-31T23:00:00Z"));
  assert(Math.abs((await state(h)).serverNow+60000-at)<5000);
  assert.equal((await h.request.post(base+"/api/world/midnight",{data:{action:"start"}})).status(),200);
  assert.equal((await state(h)).eventAt,at);
  await hp.getByRole("button",{name:T.midnight.light}).click();await waitFor(async()=>(await state(h)).lit.host,"host lantern");
  await gp.getByRole("button",{name:T.midnight.light}).click();await waitFor(async()=>(await state(g)).lit.guest,"guest lantern");
  pass("same 60-second target despite skewed guest clock; start idempotent; both bridge lantern halves lit");
  // Both walk around the fountain using keyboard controls, including the narrow guest viewport.
  await moveTo(hp,h,"y",460);await moveTo(hp,h,"x",440);await moveTo(hp,h,"y",312);await moveTo(hp,h,"x",472);await moveTo(hp,h,"y",150);
  await hp.getByText(T.midnight.hill).waitFor();
  await moveTo(gp,g,"y",460);await moveTo(gp,g,"x",440);await moveTo(gp,g,"y",312);await moveTo(gp,g,"x",472);await moveTo(gp,g,"y",150);
  await gp.getByText(T.midnight.hill).waitFor();
  pass("both navigated bridge to Midnight Hill using actual movement and collision");
  await hp.reload();await hp.getByLabel(T.midnight.countdown).waitFor();assert.equal(await getTarget(hp),at);
  await g.setOffline(true);await sleep(1500);await g.setOffline(false);
  await waitFor(async()=> (await state(g)).eventAt===at,"reconnect same target");
  pass("refresh and temporary guest network loss keep original target");
  if(process.env.SWY_SCREENSHOT_DIR){await hp.screenshot({path:process.env.SWY_SCREENSHOT_DIR+"/countdown.png"});await gp.screenshot({path:process.env.SWY_SCREENSHOT_DIR+"/mobile-countdown.png"});}
  assert((await gp.locator(".midnight-hud").boundingBox()).width<=390);
  await Promise.all([hp.getByRole("dialog",{name:T.midnight.dialog}).waitFor({timeout:70000}),gp.getByRole("dialog",{name:T.midnight.dialog}).waitFor({timeout:70000})]);
  await Promise.all([hp.getByText(T.midnight.done,{exact:true}).last().waitFor(),gp.getByText(T.midnight.done,{exact:true}).last().waitFor()]);
  assert.equal((await state(h)).eventAt,at);assert.equal((await state(g)).eventAt,at);
  if(process.env.SWY_SCREENSHOT_DIR){await hp.screenshot({path:process.env.SWY_SCREENSHOT_DIR+"/reveal.png"});await gp.screenshot({path:process.env.SWY_SCREENSHOT_DIR+"/mobile-reveal.png"});}
  pass("both browser sessions see shared reveal; narrow HUD fits viewport");
  await hp.getByRole("button",{name:T.midnight.back}).waitFor({timeout:25000});await hp.getByRole("button",{name:T.midnight.back}).click();
  await gp.getByRole("button",{name:T.midnight.back}).waitFor();await gp.getByRole("button",{name:T.midnight.back}).click();
  await gp.reload();await gp.getByRole("dialog",{name:T.midnight.dialog}).waitFor();
  await gp.getByRole("button",{name:T.midnight.again,exact:true}).click();
  await waitFor(async()=> (await gp.getByRole("dialog").getAttribute("data-phase"))==="quiet","local replay");
  assert.equal(await hp.getByRole("dialog",{name:T.midnight.dialog}).count(),0);
  assert.equal((await state(g)).eventAt,at);
  assert.deepEqual((await db.query("select * from world_state where key not like 'm0072:%' and key not like 'm008:%' and key not like 'm012:%' order by key")).rows,before);
  assert.equal((await db.query("select count(*)::int as n from journal_entries")).rows[0].n,2);
  pass("late refresh shows memory; replay is local only; no rehearsal world-state writes; journal retained");
  await browser.close();browser=undefined;await shutdown();
  await launch(false);
  const token=await fetch(base+"/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code:codes[0]})});
  const cookie=token.headers.get("set-cookie").split(";")[0];
  const live=await fetch(base+"/api/world/midnight",{headers:{cookie}}).then(r=>r.json());
  assert.equal(live.mode,"live");assert.equal(live.eventAt,Date.parse("2026-12-31T23:00:00Z"));
  assert.equal((await fetch(base+"/api/world/midnight",{method:"POST",headers:{cookie,"content-type":"application/json"},body:JSON.stringify({action:"start"})})).status,403);
  pass("rehearsal off by default; real target unchanged; start rejected in live mode");
  console.log("ALL M007 BROWSER CHECKS PASSED");
} catch(e) { console.error(e.message); process.exitCode=1; }
finally {
  await browser?.close(); await shutdown(); await db.end().catch(()=>{});
  if(made)await admin.query("drop schema "+schema+" cascade"); await admin.end().catch(()=>{});
}
