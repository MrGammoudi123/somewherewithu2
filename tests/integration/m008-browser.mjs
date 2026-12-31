// M008: two real browser sessions against a disposable localhost PostgreSQL ("arena_test").
// Reliability, privacy, a real 60-second midnight and a real two-player bookshop sale.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { T } from "../../src/i18n/tn.ts";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const url = new URL(process.env.SWY_TEST_DATABASE_URL || "");
assert(["127.0.0.1", "localhost"].includes(url.hostname) && url.pathname === "/arena_test", "Use dedicated localhost arena_test");
const schema = "m008_test_" + randomBytes(6).toString("hex");
const admin = new pg.Client({ connectionString: url.href });
url.searchParams.set("options", "-c search_path=" + schema);
const db = new pg.Client({ connectionString: url.href });
const secret = randomBytes(32).toString("hex"), codes = { host: randomBytes(12).toString("hex"), guest: randomBytes(12).toString("hex") };
const hash = (v) => createHash("sha256").update(secret + ":" + v.toUpperCase()).digest("hex");
const port = Number(process.env.SWY_TEST_PORT || 3340), base = "http://127.0.0.1:" + port, shots = process.env.SWY_SCREENSHOT_DIR;
const ID = { host: 17, guest: 29 }, GX = 1024;
let child, browser, made = false, failed = 0;
const errors = [];
const step = async (name, fn) => {
  try { const note = await fn(); console.log("PASS " + name + (note ? " — " + note : "")); }
  catch (e) { failed++; console.log("FAIL " + name + ": " + String(e.message).split("\n").slice(0, 4).join(" | ")); }
};
async function until(fn, label, timeout = 20000) {
  const end = performance.now() + timeout;
  while (performance.now() < end) { try { const r = await fn(); if (r) return r; } catch { /* retry */ } await sleep(150); }
  throw Error("Timed out: " + label);
}
const pres = async (role) => (await db.query("select * from presence where player_id=$1", [ID[role]])).rows[0];
const state = async (key) => (await db.query("select value from world_state where key=$1", [key])).rows[0]?.value;
const shop = () => state("m008:bookshop");
const snap = async (s, name) => shots && s.page.screenshot({ path: `${shots}/${name}.png` });
const see = (s, text, timeout = 20000) => s.page.getByText(text, { exact: false }).first().waitFor({ timeout });

async function session(role, opts = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 720 }, ...opts });
  if (init) await ctx.addInitScript(init.fn, init.arg);
  // Lets a test "hide" a tab, which headless browsers cannot do by themselves.
  await ctx.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => !!window.__hidden });
    window.__setHidden = (v) => { window.__hidden = v; document.dispatchEvent(new Event("visibilitychange")); };
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(role + ": " + e.message));
  await page.goto(base);
  await page.getByLabel(T.gate.label).fill(codes[role]);
  await page.getByRole("button", { name: T.gate.open }).click();
  await page.locator("canvas").first().waitFor({ timeout: 40000 });
  return { role, ctx, page };
}
async function at(s, x, y, query = "") {
  await s.page.goto("about:blank");
  await db.query("update presence set x=$1,y=$2,pose='none',moving=false where player_id=$3", [x, y, ID[s.role]]);
  await s.page.goto(base + "/" + query);
  await s.page.locator("canvas").first().waitFor({ timeout: 40000 });
}
const api = (s, path, body, method = "POST") => s.page.evaluate(async ([path, body, method]) => {
  const r = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body === null ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [path, body, method]);
const syncs = (s) => { const box = { n: 0 }; s.page.on("request", (r) => { if (r.url().includes("/api/world/sync")) box.n++; }); return box; };

async function launch(rehearsal) {
  if (child && child.exitCode === null) { child.kill("SIGTERM"); await new Promise((r) => child.once("exit", r)); }
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, DATABASE_URL: url.href, SESSION_SECRET: secret, INVITE_CODE_HOST: codes.host, INVITE_CODE_GUEST: codes.guest, COOKIE_SECURE: "false", MIDNIGHT_REHEARSAL: rehearsal ? "true" : "false", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore" });
  await until(async () => (await fetch(base + "/api/health")).ok, "server start", 30000);
}

try {
  await admin.connect(); await admin.query("create schema " + schema); made = true; await db.connect();
  await db.query("set timezone='UTC'");
  for (const q of readFileSync("netlify/database/migrations/0000_create_world_tables.sql", "utf8").split("--> statement-breakpoint")) await db.query(q);
  const look = (o, h) => ({ skin: "#f0c39a", hair: "#3b2a2a", hairStyle: h, outfit: o });
  await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(17,'host','Iheb',$1,$2,true),(29,'guest','Maram',$3,$4,true)", [hash(codes.host), look("#4f7cd9", "short"), hash(codes.guest), look("#e0709a", "long")]);
  await db.query("insert into presence(player_id,x,y,dir) values(17,470,560,'down'),(29,492,560,'down')");
  await launch(true);
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

  await step("signed-out and cross-site requests are refused without touching the world", async () => {
    for (const [p, m] of [["sync", "POST"], ["act", "POST"], ["bookshop", "POST"], ["cinema", "POST"], ["memories", "GET"], ["midnight", "GET"]])
      assert.equal((await fetch(`${base}/api/world/${p}`, { method: m, body: m === "POST" ? "{}" : undefined })).status, 401, p);
    const r = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "sec-fetch-site": "cross-site", "content-type": "application/json" }, body: JSON.stringify({ code: codes.host }) });
    assert.equal(r.status, 403);
    assert.equal((await db.query("select count(*)::int n from world_state")).rows[0].n, 0);
  });

  const h = await session("host");
  const g = await session("guest", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await step("two independent sessions see each other", async () => {
    await see(h, T.status.here("Maram")); await see(g, T.status.here("Iheb"));
    await snap(h, "two-together-desktop"); await snap(g, "two-together-mobile");
  });
  await step("movement from one screen reaches the shared state", async () => {
    const a = await pres("host");
    await h.page.keyboard.down("d"); await sleep(900); await h.page.keyboard.up("d");
    const b = await until(async () => { const p = await pres("host"); return !p.moving && p.x > a.x + 20 && p; }, "walk stored");
    return `moved ${Math.round(b.x - a.x)} px`;
  });
  await step("an unchanged player is not rewritten on every request", async () => {
    await sleep(4000);
    const seen = new Set(), count = syncs(h);
    for (let i = 0; i < 80; i++) { seen.add((await pres("host")).updated_at.getTime()); await sleep(150); }
    assert(seen.size <= 4, "writes " + seen.size);
    return `${count.n} syncs, ${seen.size - 1} presence rewrites in 12 s`;
  });
  await step("a second tab takes over openly and the first can take it back", async () => {
    const second = await h.ctx.newPage();
    await second.goto(base);
    await see(h, T.away.elsewhere.title);
    await snap(h, "other-tab");
    await h.page.getByRole("button", { name: T.away.elsewhere.action }).click();
    await see({ page: second }, T.away.elsewhere.title);
    await h.page.getByText(T.away.elsewhere.title).waitFor({ state: "hidden" });
    await second.close();
  });
  for (const seconds of [5, 30]) await step(`a ${seconds}-second network drop recovers by itself`, async () => {
    await g.ctx.setOffline(true);
    let from;
    try {
      await see(g, T.status.reconnecting);
      if (seconds > 12) await see(h, T.status.waiting("Maram"), 20000);
      await sleep(Math.max(0, seconds * 1000 - 3000));
    } finally { from = performance.now(); await g.ctx.setOffline(false); }
    await see(g, T.status.here("Iheb"));
    const back = Math.round(performance.now() - from);
    await see(h, T.status.here("Maram"));
    return `back in ${back} ms`;
  });
  await step("a hidden tab stops all traffic after its grace period and resumes at once", async () => {
    const count = syncs(g);
    await g.page.evaluate(() => window.__setHidden(true));
    await sleep(23_000);
    const during = count.n;
    await sleep(8000);
    assert.equal(count.n - during, 0, "requests after grace " + (count.n - during));
    await g.page.evaluate(() => window.__setHidden(false));
    await until(() => count.n > during, "resume", 3000);
    return `${during} requests in the grace period, then 0`;
  });
  await step("memories: guest is locked out before midnight; concurrent edits both survive", async () => {
    assert.equal((await api(g, "/api/world/memories", null, "GET")).status, 403);
    assert.equal((await api(g, "/api/world/memories", { id: "finale", message: "x" }, "PUT")).status, 403);
    await Promise.all([
      api(h, "/api/world/memories", { id: "library", caption: "synthetic caption" }, "PUT"),
      api(h, "/api/world/memories", { id: "library", photo: "data:image/png;base64,iVBORw0KGgo=" }, "PUT"),
    ]);
    const v = await state("m0072:memory:library");
    assert.equal(v.caption, "synthetic caption"); assert(v.photo, "photo kept");
    await api(h, "/api/world/memories", { id: "finale", message: "SYNTHETIC LETTER for the rehearsal" }, "PUT");
  });

  // ------------------------------------------------------------ midnight
  let eventAt = 0;
  await step("rehearsal: both on the bridge, one lantern is enough, the countdown survives a refresh and a wrong clock", async () => {
    await at(h, 29.5 * 16, 38 * 16);
    // Maram's phone believes it is a day later, in another time zone.
    await g.page.context().addInitScript(() => { const now = Date.now.bind(Date); Date.now = () => now() + 86_400_000; });
    await at(g, 29.5 * 16, 37 * 16);
    const r = await api(h, "/api/world/midnight", { action: "start" });
    assert.equal(r.status, 200); eventAt = r.body.eventAt;
    assert.equal((await api(g, "/api/world/midnight", { action: "start" })).status, 403);
    await until(async () => (await api(h, "/api/world/midnight", { action: "light" })).status === 200, "host lantern", 10000);
    await g.page.reload(); await g.page.locator("canvas").first().waitFor();
    const s = (await api(g, "/api/world/midnight", null, "GET")).body;
    assert.equal(s.eventAt, eventAt); assert.deepEqual(s.lit, { host: true, guest: false });
    assert.equal(await g.page.locator("output[data-event-at]").getAttribute("data-event-at"), String(eventAt));
  });
  await step("midnight: disconnection just before zero still opens the sky; the letter fails softly, then arrives", async () => {
    await at(h, 29.5 * 16, 8 * 16); await at(g, 31 * 16, 8 * 16);
    let block = true;
    await g.page.route("**/api/world/memories", (route) => (block ? route.abort() : route.continue()));
    await snap(g, "countdown-mobile");
    await sleep(Math.max(0, eventAt - Date.now() - 4000));
    assert.equal(await g.page.locator("[data-phase]").count(), 0, "not early");
    await g.ctx.setOffline(true);
    await g.page.locator("[data-phase]").waitFor({ timeout: 12000 });
    const late = Date.now() - eventAt;
    assert(late >= 0, "never early");
    await h.page.locator('[data-phase="fireworks"]').waitFor({ timeout: 15000 });
    await snap(h, "fireworks-desktop");
    await g.ctx.setOffline(false);
    await g.page.locator('[data-phase="memory"]').waitFor({ timeout: 30000 });
    await see(g, T.midnight.letterRetry);
    await snap(g, "letter-retry-mobile");
    block = false;
    await see(g, "SYNTHETIC LETTER");
    await see(h, "SYNTHETIC LETTER");
    await snap(g, "letter-mobile"); await snap(h, "letter-desktop");
    return `offline screen opened ${late} ms after the target`;
  });
  await step("a late arrival and a replay change nothing that is shared", async () => {
    const before = await db.query("select key from world_state where key like 'm007:%' order by key");
    await h.page.getByRole("button", { name: T.midnight.again }).click();
    await h.page.locator('[data-phase="quiet"]').waitFor();
    await at(g, 29.5 * 16, 8 * 16);
    await g.page.locator('[data-phase="memory"]').waitFor({ timeout: 30000 });
    assert.equal((await api(g, "/api/world/midnight", { action: "light" })).status, 409);
    assert.deepEqual((await db.query("select key from world_state where key like 'm007:%' order by key")).rows, before.rows);
    assert.equal((await api(g, "/api/world/memories", null, "GET")).status, 200);
  });

  // ------------------------------------------------------------ bookshop
  await step("bookshop: a fresh shop is stored once and its first customer moves on by itself (B-01)", async () => {
    assert.equal(await shop(), undefined);
    await at(h, GX + 266, 80, "?hour=12"); await at(g, GX + 136, 164, "?hour=12");
    const first = await until(async () => (await shop())?.customers?.[0], "shop row");
    assert.equal(first.id, "c-1");
    await until(async () => (await shop()).customers.find((c) => c.id === "c-1")?.phase === "waiting", "customer waits", 30000);
    await snap(h, "bookshop-desktop"); await snap(g, "bookshop-mobile");
  });
  const STATIONS = { "shelf-novel": [46, 92], "shelf-poetry": [46, 142], "shelf-journal": [46, 190], stationery: [114, 150], "wrap-desk": [162, 150], "register-drop": [224, 130], register: [266, 78], upgrades: [322, 112] };
  const SOURCE = { novel: "shelf-novel", poetry: "shelf-poetry", journal: "shelf-journal", pen: "stationery", washi: "stationery", bookmark: "stationery" };
  const cmd = (s, body, station, cmdId = randomBytes(6).toString("hex")) => api(s, "/api/world/bookshop", { ...body, cmdId, ...(station ? { x: GX + STATIONS[station][0], y: STATIONS[station][1] } : {}) });
  await step("bookshop: two players complete one sale; duplicates and double checkout pay once (B-02)", async () => {
    const c = (await shop()).customers.find((x) => x.id === "c-1");
    assert.equal((await cmd(g, { type: "pick", item: c.items[0] }, "upgrades")).status, 409, "wrong station refused");
    const id = "dup-" + randomBytes(4).toString("hex");
    await cmd(g, { type: "pick", item: c.items[0] }, SOURCE[c.items[0]], id);
    await cmd(g, { type: "pick", item: c.items[0] }, SOURCE[c.items[0]], id);
    assert.deepEqual((await shop()).hands.guest.items, [c.items[0]]);
    for (const item of c.items.slice(1)) await cmd(g, { type: "pick", item }, SOURCE[item]);
    if (c.wantWrap) assert.equal((await cmd(g, { type: "wrap", bow: "gold" }, "wrap-desk")).status, 200);
    assert.equal((await cmd(g, { type: "serve", customerId: c.id }, "register-drop")).status, 200);
    // The till opens when the customer has walked to it (M011).
    const early = await cmd(h, { type: "checkout", customerId: c.id, given: 0 }, "register");
    assert.equal(early.body.code, "walking", "no sale while the customer is still on the way");
    const walking = (await shop()).customers.find((x) => x.id === c.id);
    await new Promise((r) => setTimeout(r, Math.max(0, walking.path.at(-1).at - Date.now()) + 300));
    const before = await shop();
    const pay = () => cmd(h, { type: "checkout", customerId: c.id, given: c.paid - c.total }, "register");
    const both = await Promise.all([pay(), pay()]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    const after = await shop();
    assert.equal(after.served, before.served + 1);
    await snap(h, "sale-desktop");
    return `cash ${before.cash} → ${after.cash} millimes`;
  });
  await step("bookshop: an upgrade is bought once and survives a restart of the screen", async () => {
    await db.query("update world_state set value=jsonb_set(value,'{cash}','50000') where key='m008:bookshop'");
    const buy = () => cmd(h, { type: "buy_upgrade", id: "lights" }, "upgrades");
    const both = await Promise.all([buy(), buy()]);
    assert.deepEqual(both.map((r) => r.body.event).sort(), ["owned", "upgrade"]); // the second is answered, never charged
    await h.page.reload(); await h.page.locator("canvas").first().waitFor();
    assert.deepEqual((await shop()).upgrades, ["lights"]);
    assert.equal((await shop()).cash, 50000 - 12000);
  });
  await step("a screen nobody touches rests after ten minutes and wakes on a touch", async () => {
    await g.page.goto("about:blank"); await h.page.goto("about:blank");
    await launch(false); // the real target is days away, so the midnight guard is not involved
    const page = await h.ctx.newPage();
    await page.clock.install();
    await page.goto(base);
    await page.locator("canvas").first().waitFor({ timeout: 40000 });
    await page.clock.runFor(3000);
    const count = syncs({ page });
    await page.clock.fastForward("11:00");
    await page.clock.runFor(5000);
    await page.getByText(T.away.paused.title).waitFor({ timeout: 10000 });
    await sleep(1000);
    const resting = count.n;
    await page.clock.runFor(60_000);
    await sleep(1500);
    assert.equal(count.n, resting, "no requests while resting");
    await snap({ page }, "resting");
    await page.getByRole("button", { name: T.away.paused.action }).click();
    await page.getByText(T.away.paused.title).waitFor({ state: "hidden" });
    await until(() => count.n > resting, "resumed");
    await page.close();
  });
  await step("no page errors in any screen", () => assert.deepEqual(errors, []));
} finally {
  await browser?.close();
  child?.kill("SIGTERM");
  if (made) await admin.query(`drop schema ${schema} cascade`);
  await db.end().catch(() => {}); await admin.end().catch(() => {});
}
console.log(failed ? `${failed} CHECKS FAILED` : "ALL M008 BROWSER CHECKS PASSED");
process.exit(failed ? 1 : 0);
