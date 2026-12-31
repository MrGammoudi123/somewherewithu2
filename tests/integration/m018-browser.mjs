// Isolated real backend QA. Requires local disposable arena_test DB and an external Playwright installation.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
const {chromium}=createRequire(import.meta.url)(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const url=new URL(process.env.SWY_TEST_DATABASE_URL || "");
assert(["127.0.0.1","localhost"].includes(url.hostname)&&url.pathname==="/arena_test","Disposable localhost database required");
const db=new pg.Client({connectionString:url.href});
const secret=randomBytes(32).toString("hex"), codes={host:randomBytes(12).toString("hex"),guest:randomBytes(12).toString("hex")};
const hash=v=>createHash("sha256").update(secret+":"+v.toUpperCase()).digest("hex");
const port=3488, base="http://127.0.0.1:"+port;
const look=(outfit,hairStyle)=>({skin:"#f0c39a",hair:"#3b2a2a",hairStyle,outfit});
let child,browser;
const wait=async(f,label)=>{for(let i=0;i<160;i++){try{if(await f())return;}catch{}await sleep(150);}throw Error(label);};
try{
 await db.connect();
 for(const sql of readFileSync("netlify/database/migrations/0000_create_world_tables.sql","utf8").split("--> statement-breakpoint"))await db.query(sql);
 await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(17,'host','Test Host',$1,$2,true),(29,'guest','Test Guest',$3,$4,true)",[hash(codes.host),look("#4f7cd9","short"),hash(codes.guest),look("#e0709a","long")]);
 await db.query("insert into presence(player_id,x,y,dir,zone) values(17,440,470,'down','plaza'),(29,462,470,'down','plaza')");
 await db.query("insert into world_state(key,value) values('m018:unchanged-test','{\"kept\":true}')");
 child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{env:{...process.env,DATABASE_URL:url.href,SESSION_SECRET:secret,INVITE_CODE_HOST:codes.host,INVITE_CODE_GUEST:codes.guest,COOKIE_SECURE:"false",MIDNIGHT_REHEARSAL:"false",NEXT_TELEMETRY_DISABLED:"1"},stdio:"ignore"});
 await wait(async()=>(await fetch(base+"/api/health")).ok,"start");
 assert.equal((await fetch(base+"/api/world/m018",{method:"POST",body:"{}"})).status,401);
 browser=await chromium.launch({headless:true,executablePath:process.env.SWY_CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 const errs=[];
 async function session(role,opts){const ctx=await browser.newContext(opts);const page=await ctx.newPage();page.on("pageerror",e=>errs.push(e.message));const login=await ctx.request.post(base+"/api/auth/login",{data:{code:codes[role]}});assert.equal(login.status(),200);await page.goto(base);await page.locator("canvas").first().waitFor({timeout:30000});await page.getByRole("button",{name:"Together: activities for two"}).waitFor({timeout:30000});return {ctx,page};}
 const h=await session("host",{viewport:{width:1000,height:720}}),g=await session("guest",{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const click=async(p,name)=>p.getByRole("button",{name,exact:true}).click({timeout:30000});
 const together="Together: activities for two";
 await click(h.page,together);await click(h.page,"Lay the blanket here");await click(h.page,together);await click(h.page,"Mint tea");
 await click(g.page,"Join picnic");await click(g.page,"Strawberries");
 await h.page.getByText("Everything is shared. Sit down and stay a while.").waitFor({timeout:30000});
 const row=async()=> (await db.query("select value from world_state where key='m018:doc'")).rows[0]?.value;
 assert.equal((await row()).picnics,1);
 await g.page.reload();await g.page.getByRole("button",{name:together}).waitFor({timeout:30000});await click(g.page,together);await g.page.getByText("Everything is shared. Sit down and stay a while.").waitFor({timeout:30000});
 assert.equal((await row()).picnics,1);
 assert.deepEqual((await db.query("select value from world_state where key='m018:unchanged-test'")).rows[0].value,{kept:true});
 assert.equal((await h.ctx.request.post(base+"/api/world/m018",{data:{type:"bad",id:"invalid-123"}})).status(),409);
 assert.equal((await h.ctx.request.post(base+"/api/world/m018",{headers:{"sec-fetch-site":"cross-site"},data:{type:"picnic.pack",id:"evil-123"}})).status(),403);
 assert.deepEqual(errs,[]);
 console.log("PASS real authentication, desktop/mobile, shared two-player picnic, reload persistence, no duplicate meal, invalid/cross-site refusal, unrelated data unchanged, no page errors");
}finally{await browser?.close();child?.kill();await db.end();}
