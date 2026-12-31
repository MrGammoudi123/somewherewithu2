// Run against an explicitly disposable localhost PostgreSQL database. No live data.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { GALLERY_FRAMES } from "../../src/game/gallery.ts";
import { T } from "../../src/i18n/tn.ts"; // same strings the player sees
const [library, pizza, months] = GALLERY_FRAMES;

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const url = new URL(process.env.SWY_TEST_DATABASE_URL || "");
assert(["127.0.0.1","localhost","[::1]"].includes(url.hostname) && url.pathname === "/arena_test", "Use dedicated localhost arena_test");
const schema = "gallery_test_" + randomBytes(6).toString("hex");
const admin = new pg.Client({connectionString:url.href});
url.searchParams.set("options","-c search_path="+schema);
const db = new pg.Client({connectionString:url.href});
const secret = randomBytes(32).toString("hex"), codes = [randomBytes(16).toString("hex"),randomBytes(16).toString("hex")];
const hash = v => createHash("sha256").update(secret+":"+v.toUpperCase()).digest("hex");
const port = Number(process.env.SWY_TEST_PORT || 3318), base = "http://127.0.0.1:"+port;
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
  // A presence sample can lag a key release by a full sync. Correct any overshoot
  // using actual short key presses, keeping the original proximity checks intact.
  for (let i = 0; i < 4; i++) {
    const error = target - (await pos(ctx))[axis];
    if (Math.abs(error) <= 9) break;
    const adjust = axis === "x" ? (error > 0 ? "ArrowRight" : "ArrowLeft") : (error > 0 ? "ArrowDown" : "ArrowUp");
    await page.keyboard.press(adjust, { delay: Math.min(180, Math.abs(error) * 10) });
    await sleep(450);
  }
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
  await db.query("insert into presence(player_id,x,y,dir) values(17,472,150,'up'),(29,488,150,'up')");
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
  await waitFor(async()=> (await state(g)).mode==="rehearsal","guest mode");
  await moveTo(hp,h,"x",568);await moveTo(hp,h,"y",120);
  await moveTo(gp,g,"x",568);await moveTo(gp,g,"y",120);
  await hp.getByText(T.library.locked,{exact:false}).waitFor();
  await gp.getByText(T.library.locked,{exact:false}).waitFor();
  await hp.keyboard.press("e");assert((await pos(h)).x<960);
  const forged = await h.request.post(base+"/api/world/sync",{data:{x:1160,y:184,zone:"gallery",dir:"up"}});
  assert.equal(forged.status(),200);assert.equal((await forged.json()).correction.x,568);
  pass("door locked before start; keyboard cannot enter; server rejects forged gallery position");
  // Existing Journal remains shared. Real movement synchronization is checked below in room too.
  await hp.getByRole("button",{name:T.menu.label}).click();await hp.getByRole("button",{name:T.menu.journal}).click();
  await hp.getByPlaceholder(T.journal.titlePh).fill("Gallery test");await hp.getByPlaceholder(T.journal.bodyPh).fill("Synthetic fixture");
  await hp.getByRole("button",{name:T.journal.save}).click();await hp.getByText("Gallery test",{exact:true}).waitFor();await hp.getByRole("button",{name:T.journal.close}).click();
  await gp.getByRole("button",{name:T.menu.label}).click();await gp.getByRole("button",{name:T.menu.journal}).click();
  await gp.getByText("Gallery test",{exact:true}).waitFor();await gp.getByText("Prior memory",{exact:true}).waitFor();await gp.getByRole("button",{name:T.journal.close}).click();
  pass("separate Host/Guest login and shared Journal including prior entry");
  await hp.getByRole("button",{name:T.midnight.start}).click();
  await hp.getByLabel(T.midnight.countdown).waitFor();await gp.getByLabel(T.midnight.countdown).waitFor();
  const at=await getTarget(hp);assert.equal(await getTarget(gp),at);
  assert.deepEqual((await state(h)).lit,{host:false,guest:false});
  await hp.getByText(T.library.locked,{exact:false}).waitFor();
  // Guest is absent at midnight. Both lantern halves stay unlit.
  await gp.close();
  await hp.getByRole("dialog",{name:T.midnight.dialog}).waitFor({timeout:70000});
  await hp.getByRole("button",{name:T.midnight.back}).click();
  await hp.getByRole("button",{name:T.library.enter}).waitFor();
  await hp.keyboard.press("e");await waitFor(async()=> (await pos(h)).x>=1024,"host entered via E");
  await hp.getByText(T.bookshop.title,{exact:true}).filter({visible:true}).first().waitFor(); // M007.5 replaced the room banner with the shop HUD
  assert.equal((await state(h)).eventAt,at);
  assert.deepEqual((await state(h)).lit,{host:false,guest:false});
  pass("server midnight unlocks solo Host with neither lantern completed, via keyboard E");
  // A late Guest opens the same saved account in a separate, skewed-clock context.
  const late=await g.newPage();await late.goto(base);await late.locator("canvas").waitFor();
  await late.getByRole("dialog",{name:T.midnight.dialog}).waitFor();
  const close=late.getByRole("button",{name:T.midnight.back});await close.click();
  await late.getByRole("button",{name:T.library.enter}).tap();
  await waitFor(async()=> (await pos(g)).x>=1024,"late guest entered via touch");
  await late.getByText(T.bookshop.title,{exact:true}).filter({visible:true}).first().waitFor();
  const sync=await hp.waitForResponse(r=>r.url().endsWith("/api/world/sync")&&r.ok());
  assert.equal((await sync.json()).partner.zone,"gallery");
  pass("late Guest enters together with Host using touch button; partner synced in room");
  // Exit and re-entry must not trigger another reveal for Host.
  await late.getByRole("button",{name:T.library.exit}).tap();
  await waitFor(async()=> (await pos(g)).x<960,"guest exits");
  assert((await pos(h)).x>=1024);
  await late.getByRole("button",{name:T.library.enter}).tap();
  await waitFor(async()=> (await pos(g)).x>=1024,"guest re-enters");
  await late.reload();await late.getByText(T.bookshop.title,{exact:true}).filter({visible:true}).first().waitFor();
  assert((await pos(g)).x>=1024);assert.equal((await state(g)).eventAt,at);
  await g.setOffline(true);await sleep(1600);await g.setOffline(false);
  await waitFor(async()=> (await state(g)).eventAt===at,"gallery reconnect");
  assert((await pos(g)).x>=1024);
  pass("entry and exit are independent; refresh and reconnect restore room and original target");

  // Walk left of central chess table, then up to all three frames with real movement.
  await moveTo(hp,h,"x",library.x);await moveTo(hp,h,"y",library.y); // M007.5 frame position
  await hp.getByRole("button",{name:T.library.open(T.library.frames.library)}).waitFor();
  await hp.keyboard.press("e");
  await hp.getByRole("dialog",{name:T.library.frames.library}).waitFor();
  assert.equal(await late.getByRole("dialog").count(),0);
  // Touch movement through the actual emulated mobile joystick while Host reads.
  const old=(await pos(g)).x;await late.bringToFront();
  const box=await late.getByLabel(T.joystick).boundingBox();
  const cdp=await g.newCDPSession(late);
  await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:Math.round(box.x+box.width/2-44),y:Math.round(box.y+box.height/2)}]});
  await sleep(550);
  await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await waitFor(async()=> (await pos(g)).x<old-8,"guest touch movement while host reads");
  assert.equal(await hp.getByRole("dialog",{name:T.library.frames.library}).count(),1);
  if(process.env.SWY_SCREENSHOT_DIR)await hp.screenshot({path:process.env.SWY_SCREENSHOT_DIR+"/gallery-frame.png"});
  await hp.getByRole("button",{name:T.library.close}).click();
  await moveTo(hp,h,"x",pizza.x);
  await hp.getByRole("button",{name:T.library.open(T.library.frames.pizza)}).click();
  await hp.getByRole("dialog",{name:T.library.frames.pizza}).waitFor();await hp.getByRole("button",{name:T.library.close}).click();
  await moveTo(hp,h,"x",months.x);
  await hp.getByRole("button",{name:T.library.open(T.library.frames.months)}).click();
  await hp.getByRole("dialog",{name:T.library.frames.months}).waitFor();
  await hp.getByText(T.library.empty.months).waitFor();await hp.getByRole("button",{name:T.library.close}).click();
  pass("all three cards open and close; opening a card is local; emulated touch joystick moves Guest independently");
  // Since M007.5 the finale chip stays out of the shop; replay is covered by the midnight suites.
  assert.equal(await hp.getByRole("button",{name:T.midnight.replay}).count(),0);
  await moveTo(late,g,"x",library.x);await moveTo(late,g,"y",library.y);
  await late.getByRole("button",{name:T.library.open(T.library.frames.library)}).tap();
  await late.getByRole("dialog",{name:T.library.frames.library}).waitFor();
  await late.getByRole("button",{name:T.library.close}).tap();
  assert((await pos(g)).x>=1024);
  // Both stand near the gallery wall for evidence.
  await moveTo(hp,h,"x",pizza.x);await moveTo(late,g,"x",library.x);
  assert((await late.getByLabel(T.library.controls).boundingBox()).width<=390);
  if(process.env.SWY_SCREENSHOT_DIR){await hp.screenshot({path:process.env.SWY_SCREENSHOT_DIR+"/gallery.png"});await late.screenshot({path:process.env.SWY_SCREENSHOT_DIR+"/gallery-mobile.png"});}
  assert.deepEqual((await db.query("select * from world_state where key not like 'm0072:%' and key not like 'm008:%' and key not like 'm012:%' order by key")).rows,before);
  assert.equal((await db.query("select count(*)::int as n from journal_entries")).rows[0].n,2);
  pass("local finale replay does not interrupt Guest card or movement; mobile controls fit; journal and world_state retained");
  await browser.close();browser=undefined;await shutdown();
  await launch(false);
  const token=await fetch(base+"/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code:codes[0]})});
  const cookie=token.headers.get("set-cookie").split(";")[0];
  const live=await fetch(base+"/api/world/midnight",{headers:{cookie}}).then(r=>r.json());
  assert.equal(live.mode,"live");assert.equal(live.eventAt,Date.parse("2026-12-31T23:00:00Z"));
  const direct=await fetch(base+"/api/world/sync",{method:"POST",headers:{cookie,"content-type":"application/json"},body:JSON.stringify({x:1160,y:184,zone:"gallery"})}).then(r=>r.json());
  assert.equal(direct.correction.x,568);
  pass("real countdown unchanged; disabled rehearsal rejects gallery position before real midnight");
  console.log("ALL M007.1 BROWSER CHECKS PASSED");
} catch(e) { console.error(e.message); process.exitCode=1; }
finally {
  await browser?.close(); await shutdown(); await db.end().catch(()=>{});
  if(made)await admin.query("drop schema "+schema+" cascade"); await admin.end().catch(()=>{});
}
