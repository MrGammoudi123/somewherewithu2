// Frame times, and memory/listeners/nodes across repeated room changes, for two players.
// Usage: node tests/perf/soak.mjs <app dir> <label>   (SWY_TEST_DATABASE_URL = local arena_test)
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import pg from "pg";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const dir = path.resolve(process.argv[2] ?? "."), label = process.argv[3] ?? "run", cycles = Number(process.env.SWY_CYCLES || 30);
const url = new URL(process.env.SWY_TEST_DATABASE_URL);
if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.pathname !== "/arena_test") throw Error("local arena_test only");
const schema = "soak_" + label, admin = new pg.Client({ connectionString: url.href });
url.searchParams.set("options", "-c search_path=" + schema);
const db = new pg.Client({ connectionString: url.href });
const secret = "s".repeat(48), codes = { host: "host-code-synthetic-1", guest: "guest-code-synthetic-2" };
const hash = (v) => createHash("sha256").update(secret + ":" + v.toUpperCase()).digest("hex");
const port = label === "baseline" ? 3371 : 3372, base = "http://127.0.0.1:" + port;
await admin.connect(); await admin.query(`drop schema if exists ${schema} cascade`); await admin.query("create schema " + schema); await db.connect();
for (const q of readFileSync(path.join(dir, "netlify/database/migrations/0000_create_world_tables.sql"), "utf8").split("--> statement-breakpoint")) await db.query(q);
const look = { skin: "#f0c39a", hair: "#3b2a2a", hairStyle: "short", outfit: "#4f7cd9" };
await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(1,'host','Iheb',$1,$2,true),(2,'guest','Maram',$3,$2,true)", [hash(codes.host), look, hash(codes.guest)]);
await db.query("insert into presence(player_id,x,y,dir) values(1,470,400,'down'),(2,492,400,'down')");
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: dir, env: { ...process.env, DATABASE_URL: url.href, SESSION_SECRET: secret, INVITE_CODE_HOST: codes.host, INVITE_CODE_GUEST: codes.guest, COOKIE_SECURE: "false", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore" });
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch {} await sleep(200); }
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const open = async (role, viewport) => {
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.goto(base);
  await page.locator("input#code").fill(codes[role]); await page.locator("form button").click();
  await page.locator("canvas").first().waitFor({ timeout: 60000 });
  return page;
};
const out = {};
try {
  const loadStart = performance.now();
  const h = await open("host", { width: 1366, height: 768 });
  out.firstLoadMs = Math.round(performance.now() - loadStart);
  const g = await open("guest", { width: 390, height: 844 });
  await sleep(4000);
  const frames = (page) => page.evaluate(() => new Promise((done) => {
    const d = []; let last = performance.now(), long = 0;
    let po; try { po = new PerformanceObserver((l) => { long += l.getEntries().length; }); po.observe({ type: "long-animation-frame" }); } catch {}
    const end = last + 15000;
    const tick = (t) => { d.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else { po?.disconnect(); d.sort((a, b) => a - b); done({ median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), longFrames: long }); } };
    requestAnimationFrame(tick);
  }));
  await g.close();
  out.framesDesktop = await frames(h);
  // café: stand on the door, then alternate enter / leave with the game's own primary button
  await h.goto("about:blank");
  await db.query("update presence set x=200,y=376 where player_id=1");
  await h.goto(base); await h.locator("[data-primary]").waitFor({ timeout: 60000 });
  const cdp = await h.context().newCDPSession(h);
  await cdp.send("Performance.enable");
  const sample = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
    return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(1), listeners: m.JSEventListeners, nodes: m.Nodes, taskSeconds: m.TaskDuration };
  };
  const hop = async () => { await h.locator("[data-primary]:not(:disabled)").first().dispatchEvent("click"); await sleep(700); };
  for (let i = 0; i < 6; i++) await hop();
  out.start = await sample();
  for (let i = 0; i < cycles * 2; i++) await hop();
  out.afterCycles = await sample(); out.cycles = cycles;
  const a = await sample(); await sleep(20000); const b = await sample();
  out.idleBusyPercent = +(((b.taskSeconds - a.taskSeconds) / 20) * 100).toFixed(1);
  console.log(label, JSON.stringify(out));
} finally {
  await browser.close(); child.kill("SIGTERM");
  await admin.query(`drop schema ${schema} cascade`); await db.end(); await admin.end();
}
