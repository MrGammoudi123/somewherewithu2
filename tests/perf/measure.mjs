// Two real browsers against `next start`: request, SQL and payload rates per scenario.
// Usage: node tests/perf/measure.mjs <app dir> <label>   (needs SWY_TEST_DATABASE_URL = local arena_test)
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import pg from "pg";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const dir = path.resolve(process.argv[2] ?? "."), label = process.argv[3] ?? "run";
const url = new URL(process.env.SWY_TEST_DATABASE_URL);
if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.pathname !== "/arena_test") throw Error("local arena_test only");
const schema = "perf_" + randomBytes(5).toString("hex"), admin = new pg.Client({ connectionString: url.href });
url.searchParams.set("options", "-c search_path=" + schema);
const db = new pg.Client({ connectionString: url.href });
const secret = "s".repeat(48), codes = { host: "host-code-synthetic-1", guest: "guest-code-synthetic-2" };
const hash = (v) => createHash("sha256").update(secret + ":" + v.toUpperCase()).digest("hex");
const port = label === "baseline" ? 3361 : 3362, base = "http://127.0.0.1:" + port, file = `/tmp/count-${label}.json`;
const counter = path.join(import.meta.dirname, "count.cjs");

await admin.connect(); await admin.query("create schema " + schema); await db.connect();
for (const q of readFileSync(path.join(dir, "netlify/database/migrations/0000_create_world_tables.sql"), "utf8").split("--> statement-breakpoint")) await db.query(q);
const look = { skin: "#f0c39a", hair: "#3b2a2a", hairStyle: "short", outfit: "#4f7cd9" };
await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(1,'host','Iheb',$1,$2,true),(2,'guest','Maram',$3,$2,true)", [hash(codes.host), look, hash(codes.guest)]);
await db.query("insert into presence(player_id,x,y,dir) values(1,470,400,'down'),(2,492,400,'down')");
const child = spawn(process.execPath, ["--require", counter, "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: dir, env: { ...process.env, SWY_COUNT_FILE: file, DATABASE_URL: url.href, SESSION_SECRET: secret, INVITE_CODE_HOST: codes.host, INVITE_CODE_GUEST: codes.guest, COOKIE_SECURE: "false", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore" });
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch {} await sleep(200); }
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const players = [];
for (const role of ["host", "guest"]) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  await ctx.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => !!window.__hidden });
    window.__setHidden = (v) => { window.__hidden = v; document.dispatchEvent(new Event("visibilitychange")); };
  });
  const page = await ctx.newPage();
  await page.goto(base);
  await page.locator("input#code").fill(codes[role]);
  await page.locator("form button").click();
  await page.locator("canvas").first().waitFor({ timeout: 40000 });
  players.push(page);
}
await sleep(3000);
// Table scans and changed rows as PostgreSQL itself counts them: independent of how the server loads its driver.
const read = async () => {
  const s = JSON.parse(readFileSync(file, "utf8"));
  const t = (await db.query("select coalesce(sum(seq_scan + coalesce(idx_scan,0)),0)::int as scans, coalesce(sum(n_tup_ins + n_tup_upd + n_tup_del),0)::int as changed from pg_stat_all_tables where schemaname = $1", [schema])).rows[0];
  return { ...s, reads: t.scans, writes: t.changed };
};
const results = {};
async function phase(name, seconds, during) {
  await sleep(700); const a = await read(), t = performance.now();
  if (during) await during(seconds); else await sleep(seconds * 1000);
  await sleep(700); const b = await read(), h = 3600 / ((performance.now() - t - 700) / 1000);
  const d = (k) => b[k] - a[k];
  results[name] = { seconds, apiPerHour: Math.round(d("api") * h), tableScansPerHour: Math.round(d("reads") * h), rowsChangedPerHour: Math.round((d("writes")) * h),
    avgMs: d("api") ? +(d("ms") / d("api")).toFixed(1) : 0, respBytes: d("api") ? Math.round(d("out") / d("api")) : 0 };
  console.log(label, name, JSON.stringify(results[name]));
}
await phase("moving-together", 30, async (s) => {
  const end = performance.now() + s * 1000;
  for (let i = 0; performance.now() < end; i++) {
    const key = i % 2 ? "a" : "d";
    await Promise.all(players.map((p) => p.keyboard.down(key))); await sleep(1400);
    await Promise.all(players.map((p) => p.keyboard.up(key))); await sleep(100);
  }
});
await phase("just-stopped-0-20s", 20);
await sleep(15000);
await phase("idle-together-settled", 45);
await Promise.all(players.map((p) => p.evaluate(() => window.__setHidden(true))));
await sleep(24000);
await phase("both-background", 30);
writeFileSync(`/tmp/measure-${label}.json`, JSON.stringify(results, null, 1));
await browser.close(); child.kill("SIGTERM");
await admin.query(`drop schema ${schema} cascade`); await db.end(); await admin.end();
