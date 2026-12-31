// M007.2: two real browser sessions play every new activity. Disposable localhost PostgreSQL only.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { T } from "../../src/i18n/tn.ts";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const url = new URL(process.env.SWY_TEST_DATABASE_URL || "");
assert(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && url.pathname === "/arena_test", "Use dedicated localhost arena_test");
const schema = "activities_test_" + randomBytes(6).toString("hex");
const admin = new pg.Client({ connectionString: url.href });
url.searchParams.set("options", "-c search_path=" + schema);
const db = new pg.Client({ connectionString: url.href });
const secret = randomBytes(32).toString("hex"), codes = { host: randomBytes(12).toString("hex"), guest: randomBytes(12).toString("hex") };
const hash = (v) => createHash("sha256").update(secret + ":" + v.toUpperCase()).digest("hex");
const port = Number(process.env.SWY_TEST_PORT || 3319), base = "http://127.0.0.1:" + port, shots = process.env.SWY_SCREENSHOT_DIR;
let child, browser, made = false;
const pass = (x) => console.log("PASS " + x);
const errors = [];
async function shutdown() { if (child && child.exitCode === null && child.signalCode === null) { const exit = once(child, "exit"); child.kill("SIGTERM"); await exit; } }
async function launch() {
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, DATABASE_URL: url.href, SESSION_SECRET: secret, INVITE_CODE_HOST: codes.host, INVITE_CODE_GUEST: codes.guest, COOKIE_SECURE: "false", MIDNIGHT_REHEARSAL: "false", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) return; } catch { /* starting */ } await sleep(200); }
  throw Error("Server failed to start");
}
async function until(fn, label, timeout = 15000) {
  const end = performance.now() + timeout;
  while (performance.now() < end) { try { const r = await fn(); if (r) return r; } catch { /* retry */ } await sleep(120); }
  throw Error("Timed out: " + label);
}
const row = async (k) => (await db.query("select value from world_state where key=$1", ["m0072:" + k])).rows[0]?.value;
const pres = async (role) => (await db.query("select * from presence where player_id=$1", [role === "host" ? 17 : 29])).rows[0];
const snap = async (s, name) => shots && s.page.screenshot({ path: `${shots}/${name}.png` });
const btn = (s, name, exact = true) => s.page.getByRole("button", { name, exact });
async function session(role, opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(role + ": " + e.message));
  await page.goto(base);
  await page.getByLabel(T.gate.label).fill(codes[role]);
  await btn({ page }, T.gate.open).click();
  await page.locator("canvas").first().waitFor({ timeout: 30000 });
  await btn({ page }, T.menu.label).waitFor();
  return { role, ctx, page };
}
/** Puts a player somewhere as if they had walked there earlier, then reloads: also exercises restore. */
async function at(s, x, y, dir = "down") {
  await s.page.goto("about:blank");
  await db.query("update presence set x=$1,y=$2,dir=$3,pose='none' where player_id=$4", [x, y, dir, s.role === "host" ? 17 : 29]);
  await s.page.goto(base + "/?hour=20");
  await s.page.locator("canvas").first().waitFor();
  await until(async () => Date.now() - (await pres(s.role)).updated_at.getTime() < 1500, s.role + " online");
}
/**
 * Playwright's own "stable" wait counts animation frames and can starve under a software GPU.
 * The same facts are checked here on a timer (not moving, and really the thing under the finger),
 * then a real touch is sent at that place.
 */
async function tapSettled(s, locator) {
  await locator.waitFor();
  let last = "";
  await until(async () => {
    const now = await locator.evaluate((el) => {
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !el.disabled && el.contains(hit) ? [r.x, r.y, r.width, r.height].map(Math.round).join() : "";
    });
    const still = now !== "" && now === last;
    last = now;
    return still;
  }, "button at rest and on top");
  await locator.tap({ force: true });
}
const both = (h, g, hx, gx) => Promise.all([at(h, ...hx), at(g, ...gx)]);
const consent = async (from, to, kind, accept = true) => {
  await btn(from, T.react.open).click(); // M007.4: every reaction lives in one menu
  await from.page.locator(`[aria-label="${T.actions[kind]}"][aria-disabled="false"]`).click(); // open only while they are close, as before
  await to.page.getByRole("alertdialog").waitFor();
  await btn(to, accept ? T.actions.yes : T.actions.no).click();
};
const CX = 2048, HX = 3200, VX = 4400;

try {
  await admin.connect(); await admin.query("create schema " + schema); made = true; await db.connect();
  await db.query("set timezone='UTC'");
  // The untouched first migration is the whole schema: this release adds no table and no column.
  for (const s of readFileSync("netlify/database/migrations/0000_create_world_tables.sql", "utf8").split("--> statement-breakpoint")) await db.query(s);
  const look = (o, h) => ({ skin: "#f0c39a", hair: "#3b2a2a", hairStyle: h, outfit: o }); // stored before accessories existed
  await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(17,'host','Iheb',$1,$2,true),(29,'guest','Maram',$3,$4,true)", [hash(codes.host), look("#4f7cd9", "short"), hash(codes.guest), look("#e0709a", "long")]);
  await db.query("insert into presence(player_id,x,y,dir) values(17,440,470,'down'),(29,462,470,'down')");
  await db.query("insert into world_state(key,value) values('existing-progress','{\"tree\":3}')");
  await launch();
  for (const p of ["act", "memories", "sync"]) assert.equal((await fetch(`${base}/api/world/${p}`, { method: p === "memories" ? "GET" : "POST", body: p === "memories" ? undefined : "{}" })).status, 401);
  browser = await chromium.launch({ headless: true, executablePath: process.env.SWY_CHROMIUM_PATH || undefined, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const h = await session("host", { viewport: { width: 1100, height: 720 } });
  const g = await session("guest", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  pass("unauthenticated activity routes refuse; two isolated sessions restored with pre-M007.2 rows");

  // --- consent and couple animations
  await consent(h, g, "hug", false);
  await h.page.getByText(T.actions.later).waitFor();
  assert.equal((await pres("host")).pose, "none");
  await consent(h, g, "hug");
  await until(async () => (await pres("host")).pose === "hug-a" && (await pres("guest")).pose === "hug-b", "hug poses");
  await sleep(700); await snap(h, "hug");
  { const a = await pres("host"), b = await pres("guest"); assert(Math.abs(b.x - a.x - 12) < 1.5 && Math.abs(a.y - b.y) < 1, "hug aligned"); }
  await until(async () => (await pres("host")).pose === "none" && (await pres("guest")).pose === "none", "hug ends");
  pass("hug: refusal respected, acceptance aligns both, both released");

  await consent(g, h, "hands");
  await until(async () => (await pres("guest")).pose === "link-a" && (await pres("host")).pose === "link-b", "hand in hand");
  const joy = await g.page.getByLabel(T.joystick).boundingBox();
  const cdp = await g.ctx.newCDPSession(g.page);
  const touch = (type, dx, dy) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: joy.x + joy.width / 2 + dx, y: joy.y + joy.height / 2 + dy }] });
  const from = await pres("guest"), hostFrom = await pres("host");
  await touch("touchStart", 0, 2); await touch("touchMove", 0, -40);
  await sleep(1300); await snap(h, "hand-in-hand");
  await touch("touchEnd");
  await until(async () => !(await pres("guest")).moving, "leader stops"); await sleep(900);
  { const a = await pres("guest"), b = await pres("host"); assert(from.y - a.y > 40, "leader walked " + (from.y - a.y)); assert(hostFrom.y - b.y > 40, "follower came along"); assert(Math.hypot(a.x - b.x, a.y - b.y) < 16, "still side by side"); }
  await btn(h, T.actions.release).click();
  await until(async () => (await pres("guest")).pose === "none" && (await pres("host")).pose === "none", "both released");
  for (const [a, b] of [[h, g], [g, h]]) {
    await consent(a, b, "hands");
    await until(async () => (await pres(a.role)).pose === "link-a" && (await pres(b.role)).pose === "link-b", "hand in hand again");
    await sleep(1500); assert.equal((await pres(a.role)).pose, "link-a", "the link holds by itself");
    await btn(a, T.actions.release).click();
    await until(async () => (await pres(a.role)).pose === "none" && (await pres(b.role)).pose === "none", "released again");
  }
  pass("holding hands: the touch joystick leads, the partner follows step by step, either can let go");

  await consent(h, g, "dance");
  await until(async () => (await pres("host")).pose === "dance-a" && (await pres("guest")).pose === "dance-b", "dance");
  await sleep(4200); await snap(h, "dance");
  { const a = await pres("host"), b = await pres("guest"); assert(Math.hypot(a.x - b.x, a.y - b.y) < 34, "dancers stay together"); }
  await until(async () => (await pres("host")).pose === "none" && (await pres("guest")).pose === "none", "dance ends", 20000);
  await consent(g, h, "flower"); await sleep(1500); await snap(h, "flower");
  await until(async () => (await row("flowers"))?.n === 1, "flower counted");
  const last = (await db.query("select id from interactions order by id desc limit 1")).rows[0].id;
  assert.equal((await h.ctx.request.post(base + "/api/world/interact", { data: { action: "respond", id: last, accept: true } })).status(), 409);
  assert.equal((await row("flowers")).n, 1);
  // M007.4: giving a flower is a longer scene; let it finish before moving the players around.
  await until(async () => (await db.query("select value->'duet' d from world_state where key='m0074:reaction'")).rows[0].d === null, "flower scene ends");
  pass("synchronized dance; one flower counted once even when the answer is repeated");

  // --- café, entered through the real door
  await both(h, g, [200, 380], [210, 384]);
  await btn(h, T.cafe.enter, false).waitFor(); await h.page.keyboard.press("e"); await btn(g, T.cafe.enter, false).tap();
  await until(async () => (await pres("host")).zone === "cafe-in" && (await pres("guest")).zone === "cafe-in", "both inside");
  await both(h, g, [CX + 126, 102, "up"], [CX + 202, 102, "up"]);
  await btn(h, T.cafe.recipes.pizza).click();
  for (const [step, [left, right]] of T.cafe.steps.pizza.entries()) {
    await btn(h, left, false).waitFor(); await btn(g, right, false).waitFor();
    for (let i = 0; i < 9; i++) await h.page.keyboard.press("e"); // three presses too many must not matter
    if (step === 0) {
      await until(async () => (await row("cafe")).a === "host", "left side stored");
      assert.equal((await h.ctx.request.post(base + "/api/world/act", { data: { type: "cafe.task", step: 0, side: "b" } })).status(), 409);
      await snap(h, "cafe-cooking"); await snap(g, "cafe-cooking-mobile");
    }
    for (let i = 0; i < 6; i++) await btn(g, right, false).tap();
    await until(async () => (await row("cafe")).step === step + 1, "step " + step);
  }
  await btn(h, T.cafe.finaleBtn.pizza, false).click(); await btn(g, T.cafe.finaleBtn.pizza, false).tap();
  await until(async () => (await row("cafe")).served?.recipe === "pizza", "served");
  await sleep(500); await snap(h, "cafe-served");
  assert.equal((await row("cafe")).made.pizza, 1);
  await h.page.reload(); await h.page.getByText(T.cafe.count(1, 0)).waitFor(); await g.page.getByText(T.cafe.count(1, 0)).waitFor();
  pass("café: complementary jobs, one person cannot do both, shared finish, count survives refresh on both devices");

  await both(h, g, [CX + 60, 164], [CX + 108, 164]);
  await btn(h, T.actions.sit).click(); await btn(g, T.actions.sit).tap();
  await until(async () => (await pres("host")).x === CX + 54 && (await pres("guest")).x === CX + 114, "both seated at the table");
  await btn(h, T.cafe.deck, false).click(); await btn(g, T.cafe.deck, false).tap();
  await g.page.getByPlaceholder(T.cafe.answerPh).fill("Jaweb Maram fictif"); await btn(g, T.cafe.answer).tap();
  await h.page.getByText(T.cafe.hidden("Maram")).waitFor();
  const peek = await h.ctx.request.post(base + "/api/world/sync", { data: { ...(await pres("host")), rev: -1 } }).then((r) => r.text());
  assert(!peek.includes("Jaweb Maram"), "hidden answer must not leave the server");
  await h.page.getByPlaceholder(T.cafe.answerPh).fill("Jaweb Iheb fictif"); await btn(h, T.cafe.answer).click();
  await h.page.getByText("Jaweb Maram fictif").waitFor(); await g.page.getByText("Jaweb Iheb fictif").waitFor();
  await snap(h, "deck"); await snap(g, "deck-mobile");
  await btn(h, T.cafe.keep).click(); await h.page.getByText(T.cafe.kept).waitFor();
  assert.equal((await db.query("select author_id,body from journal_entries")).rows[0].body, "Iheb: Jaweb Iheb fictif\nMaram: Jaweb Maram fictif");
  await h.page.getByRole("button", { name: T.cafe.edit }).click(); await h.page.getByPlaceholder(T.cafe.addPh).fill("So2el fictif?"); await btn(h, T.cafe.add).click();
  await until(async () => (await row("deck")).custom[0] === "So2el fictif?", "custom question");
  // Both press "next" at practically the same moment: exactly one card is turned.
  await btn(h, T.cafe.next).click(); await g.page.getByRole("button", { name: T.cafe.next, exact: true }).tap({ timeout: 700 }).catch(() => {});
  await until(async () => (await row("deck")).round >= 1, "one new card");
  await Promise.all([h, g].map((s) => s.ctx.request.post(base + "/api/world/act", { data: { type: "deck.next", round: 0 } })));
  assert.equal((await row("deck")).round, 1);
  assert.equal((await db.query("select count(*)::int n from messages")).rows[0].n, 0, "the game never writes chat for a player");
  pass("cards: answers revealed together, server never leaks one early, editable deck, explicit save to Journal, no automatic chat");

  // --- garden
  await both(h, g, [232, 166, "up"], [252, 166, "up"]);
  await btn(h, T.garden.dig, false).dblclick();
  await btn(g, T.garden.seed, false).tap();
  await until(async () => (await row("garden"))?.plantedAt, "planted");
  await btn(h, T.garden.water, false).click(); await h.page.getByRole("status").filter({ hasText: T.garden.watered }).first().waitFor();
  await btn(g, T.garden.water, false).tap(); await until(async () => (await row("garden")).points === 3, "both watered");
  assert.equal((await h.ctx.request.post(base + "/api/world/act", { data: { type: "garden.water" } })).status(), 409);
  await g.page.reload(); await g.page.getByText(T.garden.both).first().waitFor(); await h.page.getByText(T.garden.both).first().waitFor();
  assert.deepEqual([(await row("garden")).points, (await row("garden")).waterings], [3, 2]);
  await snap(h, "garden");
  pass("garden: planted by two people, one watering each per day, same state after refresh and on both devices");

  // --- home
  await both(h, g, [HX + 38, 92, "up"], [HX + 160, 118, "up"]);
  await btn(h, T.home.decor, false).click(); await btn(h, T.home.options.rug[2]).click(); await btn(h, T.home.options.sofa[1]).click();
  await until(async () => (await row("home")).rug === 2 && (await row("home")).sofa === 1, "decor saved");
  await h.page.keyboard.press("Escape");
  await at(g, HX + 144, 90, "up"); await tapSettled(g, btn(g, T.home.fireOff, false)); await until(async () => (await row("home")).fire === false, "fire out"); await tapSettled(g, btn(g, T.home.fireOn, false));
  await until(async () => (await row("home")).fire === true, "fire back"); await sleep(400); await snap(h, "home");
  pass("home: decoration and fireplace are shared and persistent");

  // --- starry pier, seats and refresh
  await both(h, g, [VX + 229, 412, "up"], [VX + 251, 412, "up"]);
  await btn(h, T.vista.sit, false).click(); await btn(g, T.vista.sit, false).tap();
  await h.page.getByText(T.vista.both).or(btn(h, T.vista.wish, false)).first().waitFor();
  assert.deepEqual([(await pres("host")).x, (await pres("guest")).x], [VX + 229, VX + 251]);
  await sleep(23000); await snap(h, "vista"); await snap(g, "vista-mobile");
  await h.page.reload(); await h.page.locator("canvas").first().waitFor();
  const y0 = (await until(async () => { const p = await pres("host"); return p.pose === "none" && p; }, "standing after refresh")).x;
  await h.page.keyboard.down("ArrowLeft"); await until(async () => (await pres("host")).x < y0 - 12, "not stuck in the seat"); await h.page.keyboard.up("ArrowLeft");
  pass("pier: two different seats, shared quiet scene, refresh while seated never traps a player");

  // --- server rules
  const forged = await h.ctx.request.post(base + "/api/world/sync", { data: { x: 150, y: 330, dir: "down", pose: "none", zone: "cafe" } }).then((r) => r.json());
  assert(forged.correction, "inside a building is corrected");
  const farAct = await h.ctx.request.post(base + "/api/world/act", { data: { type: "home.fire", on: false } }); assert.equal(farAct.status(), 409);
  assert.equal((await g.ctx.request.get(base + "/api/world/memories")).status(), 403);
  assert.equal((await g.ctx.request.put(base + "/api/world/memories", { data: { id: "finale", message: "x" } })).status(), 403);
  assert.equal((await h.ctx.request.put(base + "/api/world/memories", { data: { id: "finale", message: "Message fictif" } })).status(), 200);
  assert.equal((await h.ctx.request.put(base + "/api/world/memories", { data: { id: "library", photo: "data:text/html;base64,PHNjcmlwdD4=" } })).status(), 400);
  assert(!(await g.ctx.request.post(base + "/api/world/sync", { data: { ...(await pres("guest")), rev: -1 } }).then((r) => r.text())).includes("fictif\""), "surprise never reaches the guest");
  pass("walls, distance and midnight secrecy are enforced by the server");

  // --- cost: requests while nothing happens
  await both(h, g, [440, 470], [462, 470]);
  let n = 0; const count = (r) => { if (r.url().includes("/api/")) n++; }; h.page.on("request", count); g.page.on("request", count);
  await sleep(24000); n = 0; await sleep(10000);
  console.log(`INFO ${n} API requests from both idle clients in 10 s`);
  assert(n <= 30, "idle request budget"); 
  assert.equal((await db.query("select value from world_state where key='existing-progress'")).rows[0].value.tree, 3);
  assert.deepEqual(errors, []);
  pass("idle traffic within budget; earlier world_state rows untouched; no page errors");
  console.log("ALL M007.2 BROWSER CHECKS PASSED");
} catch (e) { console.error(e.stack?.split("\n").slice(0, 6).join("\n"), errors.slice(0, 5)); process.exitCode = 1; }
finally {
  await browser?.close(); await shutdown(); await db.end().catch(() => {});
  if (made) await admin.query("drop schema " + schema + " cascade"); await admin.end().catch(() => {});
}
