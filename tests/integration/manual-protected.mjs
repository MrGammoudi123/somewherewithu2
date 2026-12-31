// Run ONLY against the raw local protected build and disposable localhost arena_test.
// Proves that the former fixed midnight and 00:15 can pass without revealing protected content.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
const {request}=createRequire(import.meta.url)(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const url=new URL(process.env.SWY_TEST_DATABASE_URL || "");
assert(["localhost","127.0.0.1","[::1]"].includes(url.hostname) && url.pathname==="/arena_test","Disposable localhost only");
const db=new pg.Client({connectionString:url.href});
const secret=randomBytes(32).toString("hex"),lab=randomBytes(24).toString("hex"),codes={host:randomBytes(12).toString("hex"),guest:randomBytes(12).toString("hex")};
const hash=v=>createHash("sha256").update(secret+":"+v.toUpperCase()).digest("hex");
const base="http://127.0.0.1:3488",pin=""+(1000+Math.floor(Math.random()*9000));
let child,h,g;
const post=(p,path,data)=>p.post(base+path,{data});
const syncBody={x:440,y:470,dir:"down",moving:false,pose:"none",zone:"plaza",rev:-1,xrev:-1};
try{
 await db.connect();
 for(const sql of readFileSync("netlify/database/migrations/0000_create_world_tables.sql","utf8").split("--> statement-breakpoint"))await db.query(sql);
 const look=(outfit,hairStyle)=>({skin:"#f0c39a",hair:"#3b2a2a",hairStyle,outfit});
 await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(17,'host','Test Host',$1,$2,true),(29,'guest','Test Guest',$3,$4,true)",[hash(codes.host),look("#4f7cd9","short"),hash(codes.guest),look("#e0709a","long")]);
 await db.query("insert into presence(player_id,x,y,dir,zone) values(17,440,470,'down','plaza'),(29,462,470,'down','plaza')");
 child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3488"],{env:{...process.env,DATABASE_URL:url.href,SESSION_SECRET:secret,INVITE_CODE_HOST:codes.host,INVITE_CODE_GUEST:codes.guest,SWY_LAB_KEY:lab,COOKIE_SECURE:"false",MIDNIGHT_REHEARSAL:"false",NEXT_TELEMETRY_DISABLED:"1"},stdio:"ignore"});
 for(let i=0;i<120;i++){try{if((await fetch(base+"/api/health")).ok)break;}catch{}await sleep(200);}
 h=await request.newContext();g=await request.newContext();
 assert.equal((await post(h,"/api/auth/login",{code:codes.host})).status(),200);
 assert.equal((await post(g,"/api/auth/login",{code:codes.guest})).status(),200);
 const shift=async value=>{const r=await h.post(base+"/api/lab",{form:{key:lab,op:"time",value}});assert.equal(r.status(),200);};
 const locked=async()=>{for(const p of [h,g]){assert.equal((await p.get(base+"/api/world/chapter")).status(),404);assert.equal((await post(p,"/api/world/chapter",{type:"seen",what:"reveal"})).status(),404);const result=await (await post(p,"/api/world/sync",syncBody)).json();assert.equal(result.x,undefined);assert.equal(result.midnight.eventAt,null);}};
 await shift("2027-01-01T02:00:00+01:00");
 await locked();
 assert.equal((await g.get(base+"/api/world/show")).status(),403);
 assert.equal((await post(g,"/api/world/show",{action:"setup",code:pin})).status(),403);
 assert.equal((await post(h,"/api/world/show",{action:"setup",code:"x123"})).status(),400);
 assert.equal((await post(h,"/api/world/show",{action:"setup",code:pin})).status(),201);
 await locked(); // saving a PIN does not unlock anything
 await shift(""); // reset isolated lab offset
 const wrong=pin==="1234"?"4321":"1234";
 assert.equal((await post(h,"/api/world/show",{action:"launch",code:wrong})).status(),403);
 await locked();
 assert.equal((await post(g,"/api/world/show",{action:"launch",code:pin})).status(),403);
 const launch=await post(h,"/api/world/show",{action:"launch",code:pin});assert.equal(launch.status(),200);
 const started=await launch.json();assert(started.eventAt>started.serverNow);
 assert.equal((await g.get(base+"/api/world/chapter")).status(),404);
 assert.equal((await (await g.get(base+"/api/world/midnight")).json()).eventAt,started.eventAt);
 await shift(new Date(started.eventAt+1).toISOString());
 for(const p of [h,g]){
  const protectedBundle=await p.get(base+"/api/world/chapter");assert.equal(protectedBundle.status(),200);assert.match(protectedBundle.headers()["cache-control"],/no-store/);
  const reply=await (await post(p,"/api/world/sync",syncBody)).json();assert(reply.x?.s,"chapter becomes available from the same manual timestamp");
  assert.equal((await p.get(base+"/api/world/memories")).status(),200);
 }
 const repeat=await (await post(h,"/api/world/show",{action:"launch",code:pin})).json();assert.equal(repeat.eventAt,started.eventAt);
 console.log("PASS both roles remain locked after former fixed time; separate 4-digit PIN; setup and wrong PIN preserve locks; one shared release opens protected bundle, world sync and memories; retry preserves launch instant");
}finally{await h?.dispose();await g?.dispose();child?.kill();await db.end();}
