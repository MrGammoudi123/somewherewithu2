// M012: two real browser sessions against a disposable localhost PostgreSQL ("arena_test").
// Synthetic people, synthetic lines. A rehearsal midnight stands in for the real one.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const url = new URL(process.env.SWY_TEST_DATABASE_URL || "");
assert(["127.0.0.1", "localhost"].includes(url.hostname) && url.pathname === "/arena_test", "Use dedicated localhost arena_test");
const schema = "m012_test_" + randomBytes(6).toString("hex");
const admin = new pg.Client({ connectionString: url.href });
url.searchParams.set("options", "-c search_path=" + schema);
const db = new pg.Client({ connectionString: url.href });
const codes = { host: randomBytes(12).toString("hex"), guest: randomBytes(12).toString("hex") };
const port = Number(process.env.SWY_TEST_PORT || 3352), base = "http://127.0.0.1:" + port, shots = process.env.SWY_SCREENSHOT_DIR;
const lines = { flower: "Synthetic flower line.", answer: "Synthetic answer line.", sunrise: "Synthetic sunrise line." };
const CX = 2048, HX = 3200, VX = 4400, GX = 1024;
let child, browser, made = false, failed = 0;
const errors = [];
const only = process.env.SWY_ONLY;
const step = async (name, fn) => {
  if (only && !name.match(only) && !name.startsWith("setup")) return;
  try { const note = await fn(); console.log("PASS " + name + (note ? " — " + note : "")); }
  catch (e) { failed++; console.log("FAIL " + name + ": " + String(e.message).split("\n").slice(0, 6).join(" | ")); }
};
async function until(fn, label, timeout = 30000) {
  const end = performance.now() + timeout;
  while (performance.now() < end) { try { const r = await fn(); if (r) return r; } catch { /* retry */ } await sleep(150); }
  throw Error("Timed out: " + label);
}
const state = async (key = "m012:live") => (await db.query("select value from world_state where key=$1", [key])).rows[0]?.value;
const pres = async (role) => (await db.query("select p.* from presence p join players q on q.id=p.player_id where q.role=$1", [role])).rows[0];
const snap = async (s, name) => shots && s.page.screenshot({ path: `${shots}/${name}.png` });
const see = (s, text, timeout = 30000) => s.page.getByText(text, { exact: false }).first().waitFor({ timeout });
// Dispatching the click avoids Playwright's frame-stability wait, which starves under software GL.
const press = async (s, name, exact = false) => { const b = s.page.getByRole("button", { name, exact }).first(); await b.waitFor({ timeout: 30000 }); await until(() => b.isEnabled(), name + " enabled"); await b.dispatchEvent("click"); };
const api = (s, path, body, method = "POST") => s.page.evaluate(async ([path, body, method]) => {
  const r = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body === null ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [path, body, method]);

async function session(role, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true, ...opts });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(role + ": " + e.message));
  page.on("console", (m) => { if (m.text().includes("[m012]")) errors.push(role + ": " + m.text()); });
  await page.goto(base);
  await page.locator("input").first().fill(codes[role]);
  await page.locator("form button").first().click();
  await until(async () => (await page.evaluate(() => fetch("/api/me").then((r) => r.status))) === 200, "signed in");
  return { role, ctx, page };
}
async function at(s, x, y, zone) {
  await s.page.goto("about:blank");
  await db.query("update players set onboarded=true");
  await db.query("update presence p set x=$1,y=$2,pose='none',moving=false from players q where q.id=p.player_id and q.role=$3", [x, y, s.role]);
  await s.page.goto(base + "/?hour=19");
  await s.page.locator("canvas").first().waitFor({ timeout: 60000 });
  await s.page.getByRole("button", { name: "Our Story" }).waitFor({ timeout: 60000 });
  if (zone) await until(async () => (await pres(s.role)).zone === zone, s.role + " in " + zone);
}
const away = (s) => s.page.goto("about:blank");

try {
  await admin.connect(); await admin.query("create schema " + schema); made = true; await db.connect();
  for (const q of readFileSync("netlify/database/migrations/0000_create_world_tables.sql", "utf8").split("--> statement-breakpoint")) await db.query(q);
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, DATABASE_URL: url.href, SESSION_SECRET: randomBytes(32).toString("hex"), INVITE_CODE_HOST: codes.host, INVITE_CODE_GUEST: codes.guest, PLAYER_HOST_NAME: "Iheb", PLAYER_GUEST_NAME: "Maram", COOKIE_SECURE: "false", MIDNIGHT_REHEARSAL: "true", SWY_M012_PRIVATE_LINES: JSON.stringify(lines), NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore" });
  await until(async () => (await fetch(base + "/api/health")).ok, "server start");
  browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  let h, g;
  await step("setup: two signed-in players", async () => {
    h = await session("host"); g = await session("guest", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  });

  await step("private routes refuse a visitor", async () => {
    for (const path of ["/api/world/m012", "/api/world/m012?part=lines", "/api/world/m012/photos"]) assert.equal((await fetch(base + path)).status, 401, path);
  });

  await step("flower: both there, one shared moment, memory once, private lines shown", async () => {
    await at(h, 108, 214); await at(g, 150, 214);
    await until(async () => (await state())?.flower, "moment started");
    await see(h, lines.flower); await snap(h, "flower-desktop");
    await see(g, lines.answer); await snap(g, "flower-mobile");
    await sleep(8000);
    const s = await state();
    assert.equal(s.flower.id, 1, "standing still must not retrigger");
    assert.equal(s.memories.filter((m) => m.id === "flower" && m.shared).length, 1);
    return `moment id ${s.flower.id}`;
  });

  await step("flower: a partner leaving ends the moment; solo stays solo", async () => {
    await db.query(`update world_state set value = jsonb_set(value,'{flower,at}', to_jsonb((value->'flower'->>'at')::bigint - 60000)) where key='m012:live'`);
    await press(h, "A moment by the flower");
    await see(h, lines.flower);
    await away(g);
    await h.page.getByText(lines.flower).waitFor({ state: "detached", timeout: 40000 });
    await press(h, "Stay with the flower"); await sleep(2500);
    await snap(h, "flower-solo");
    assert.equal((await state()).memories.filter((m) => m.id === "flower").length, 1);
  });

  let giftId;
  await step("gift: prepared while the other is offline, with a private note", async () => {
    await at(h, CX + 152, 176, "cafe-in");
    await press(h, "Prepare for Maram");
    await h.page.locator("textarea").fill("synthetic note for the test");
    await snap(h, "gift-prepare");
    await press(h, "Leave it on the table");
    giftId = (await until(async () => (await state())?.gifts[0], "stored")).id;
    const sync = await api(h, "/api/world/sync", { x: CX + 152, y: 176, tab: "test-tab-0001", claim: true });
    assert(!JSON.stringify(sync.body).includes("synthetic note"), "note text must not ride the sync");
    assert.equal((await api(h, "/api/world/m012", { type: "gift", id: giftId, kind: "coffee" })).body.event, "duplicate");
  });

  await step("gift: found at home, note readable only once collected, collected once", async () => {
    await away(h);
    await at(g, HX + 218, 166, "home-in");
    assert.equal((await api(g, `/api/world/m012?part=note&id=${giftId}`, null, "GET")).status, 403);
    await sleep(800); await snap(g, "gift-table-mobile");
    await press(g, "Collect");
    await see(g, "synthetic note for the test"); await see(g, "Written by Iheb"); await sleep(1500); await snap(g, "gift-note-mobile");
    assert.equal((await api(g, "/api/world/m012", { type: "collect", id: giftId })).body.event, "duplicate");
    await press(g, "Thank you", true);
    await until(async () => (await state()).gifts[0].thanked, "thanked");
    await at(h, HX + 218, 166, "home-in"); await see(h, "Maram said thank you"); await snap(h, "gift-thanked");
  });

  await step("gift: simultaneous gifting keeps both", async () => {
    await at(h, CX + 130, 176, "cafe-in"); await at(g, CX + 176, 176, "cafe-in");
    const [a, b] = await Promise.all([api(h, "/api/world/m012", { type: "gift", id: "simultaneous-h", kind: "pizza" }), api(g, "/api/world/m012", { type: "gift", id: "simultaneous-g", kind: "coffee" })]);
    assert.deepEqual([a.status, b.status], [200, 200]);
    const ids = (await state()).gifts.map((x) => x.id);
    assert(ids.includes("simultaneous-h") && ids.includes("simultaneous-g"));
  });

  await step("camera: preview, download, private album, limits", async () => {
    await at(h, 29.5 * 16, 27 * 16);
    // typed in the real chat box, so a speech bubble is over the avatar when the picture is taken
    await h.page.locator("input[placeholder*='chat'], input[placeholder*='message']").first().fill("SECRET BUBBLE");
    await h.page.keyboard.press("Enter");
    await sleep(600); await snap(h, "camera-before-with-bubble");
    await press(h, "Camera", true); await press(h, "Take photo");
    await h.page.getByRole("button", { name: "Download" }).waitFor({ timeout: 30000 });
    await h.page.locator("input[placeholder^='Caption']").fill("Synthetic caption");
    await snap(h, "camera-preview-bubble-check");
    await sleep(500); await snap(h, "camera-preview");
    const [dl] = await Promise.all([h.page.waitForEvent("download"), press(h, "Download")]);
    const file = await dl.path(), size = statSync(file).size;
    const png = readFileSync(file), w = png.readUInt32BE(16), ht = png.readUInt32BE(20);
    if (shots) await dl.saveAs(`${shots}/downloaded-photo.png`);
    assert(w >= 1366 && ht >= 768, `download ${w}x${ht}`);
    await press(h, "Save to our album");
    const row = await until(async () => (await db.query("select value from world_state where key like 'm012:photo:%'")).rows[0], "saved");
    assert(row.value.image.length <= 120000, "stored size");
    assert((await state()).memories.some((m) => m.id === "photo"));
    assert.equal((await api(h, "/api/world/m012/photos", { id: "toolarge-0001", image: "data:image/jpeg;base64,/9j/" + "A".repeat(130000) })).status, 400);
    return `download ${w}x${ht} ${Math.round(size / 1024)} kB, stored ${Math.round(row.value.image.length / 1024)} kB`;
  });

  await step("sunrise: refused before the server says so", async () => {
    await at(h, VX + 229, 418, "vista"); await at(g, VX + 251, 418, "vista");
    assert.equal((await api(h, "/api/world/m012", { type: "sunrise-ready" })).status, 403);
    assert.equal(await h.page.getByText("The first morning of 2027").count(), 0);
  });

  await step("sunrise: both say yes, one shared clock, memory once, night returns", async () => {
    assert.equal((await api(h, "/api/world/midnight", { action: "start" })).status, 200);
    await until(async () => (await api(h, "/api/world/midnight", null, "GET")).body.serverNow >= (await api(h, "/api/world/midnight", null, "GET")).body.eventAt, "rehearsal midnight", 90000);
    await at(h, VX + 229, 418, "vista"); await at(g, VX + 251, 418, "vista");
    // close the fireworks and letter the ordinary way
    for (const s of [h, g]) { const close = s.page.locator("[role=dialog] button").last(); await sleep(4000); if (await close.count()) await close.dispatchEvent("click").catch(() => {}); await s.page.keyboard.press("Escape"); }
    await snap(h, "vista-before-sunrise-invite");
    await press(h, "Watch together");
    await see(g, "would like to watch the sunrise"); await snap(g, "sunrise-invite-mobile");
    await press(g, "Watch together");
    const s = await until(async () => { const v = await state(); return v.sunrise.start && v; }, "started");
    await sleep(14000); await snap(h, "sunrise-rising-desktop");
    await see(h, lines.sunrise, 45000); await see(g, lines.sunrise); await snap(h, "sunrise-desktop"); await snap(g, "sunrise-mobile");
    assert.equal(s.memories.filter((m) => m.id === "sunrise").length, 1);
    await press(h, "Skip"); await h.page.getByText(lines.sunrise).waitFor({ state: "detached" });
    await press(h, "Watch again"); await press(h, "Watch on my own"); await h.page.getByRole("button", { name: "Skip" }).waitFor();
    await press(h, "Skip");
  });

  await step("album: sections, pages, honest dates, photograph", async () => {
    await at(h, 29.5 * 16, 27 * 16);
    await press(h, "Our Story", true); await see(h, "The Bookshop"); await snap(h, "album-before");
    for (let i = 0; i < 3; i++) await press(h, "Next page");
    await see(h, "The Flower and the Butterfly"); await snap(h, "album-butterfly");
    await h.page.getByRole("tab", { name: "Our Life on the Island" }).click(); await snap(h, "album-island");
    await see(h, "2026").catch(() => see(h, "2027"));
    await h.page.getByRole("tab", { name: "Photographs" }).click(); await h.page.locator("img[alt='Synthetic caption']").waitFor(); await snap(h, "album-photo");
    await h.page.keyboard.press("Escape");
    return (await state()).memories.map((m) => m.id + (m.shared ? "" : "(solo)")).join(", ");
  });

  await step("study: timer survives refresh, nothing written while it runs, quiet mode keeps sync", async () => {
    await away(h);
    await at(g, GX + 286, 214, "gallery");
    await press(g, "Study corner", true);
    await press(g, "Sit and study"); await press(g, "Study on my own"); await press(g, "Focus 25 min");
    const started = (await until(async () => (await state()).study.guest, "started")).at;
    await sleep(3000); await snap(g, "study-mobile");
    await at(g, GX + 286, 214, "gallery");
    await sleep(3000); // the reload itself records an arrival; count writes only after that
    const written = (await db.query("select updated_at from world_state where key='m012:live'")).rows[0].updated_at.getTime();
    await g.page.locator("output").filter({ hasText: /^2[34]:\d\d$/ }).waitFor();
    assert.equal((await state()).study.guest.at, started);
    await press(g, "Study corner", true);
    await press(g, "Quiet mode");
    let syncs = 0; g.page.on("request", (r) => { if (r.url().includes("/api/world/sync")) syncs++; });
    await sleep(10000);
    assert.equal((await db.query("select updated_at from world_state where key='m012:live'")).rows[0].updated_at.getTime(), written, "no writes from a running timer");
    assert(syncs >= 2, "sync continues");
    await snap(g, "study-quiet-mobile");
    await press(g, "Back to the island"); await press(g, "Stop timer");
    return `${syncs} syncs in 10 s of quiet mode`;
  });

  await step("study together: one server deadline across clients and refresh", async () => {
    await at(h, GX + 284, 196, "gallery");
    await at(g, GX + 272, 218, "gallery");
    await press(h, "Study corner", true); await press(g, "Study corner", true);
    await press(h, "Invite · 25 min", true);
    await press(g, "Join session", true);
    const shared = await until(async () => (await state()).sharedStudy?.start ? (await state()).sharedStudy : null, "shared start");
    const seconds = (text) => { const [m, s] = text.trim().split(":").map(Number); return m * 60 + s; };
    const clocks = async () => Math.abs(seconds(await h.page.locator("output").first().innerText()) - seconds(await g.page.locator("output").first().innerText())) <= 1;
    await until(clocks, "matched clocks");
    await at(g, GX + 272, 218, "gallery");
    await until(clocks, "matched after reconnect");
    await press(g, "Study corner", true);
    assert.equal((await state()).sharedStudy.start, shared.start);
    await press(g, "Stop timer", true);
    await until(async () => (await state()).sharedStudy.cancelled, "stopped");
    return "shared countdown and reconnect";
  });

  await step("offline: a lost connection leaves the gift intact and a retry applies once", async () => {
    await at(h, CX + 152, 176, "cafe-in");
    await press(h, /Prepare for Maram|Serve Maram together/); await h.ctx.setOffline(true); await press(h, "Leave it on the table"); await see(h, "No connection");
    const before = (await state()).gifts.length;
    await h.ctx.setOffline(false); await sleep(2000); await press(h, "Leave it on the table");
    await until(async () => (await state()).gifts.length === before + 1, "applied once");
  });

  await step("database connections dropped: the server recovers and nothing is lost", async () => {
    await at(g, HX + 218, 166, "home-in"); await at(h, HX + 144, 180, "home-in");
    const before = await state();
    const mine = [(await admin.query("select pg_backend_pid() p")).rows[0].p, (await db.query("select pg_backend_pid() p")).rows[0].p];
    const { rowCount } = await admin.query("select pg_terminate_backend(pid) from pg_stat_activity where datname='arena_test' and pid <> all($1::int[])", [mine]);
    assert(rowCount > 0, "something was dropped");
    const moved = (await pres("guest")).updated_at.getTime();
    await until(async () => (await fetch(base + "/api/health")).ok && (await pres("guest")).updated_at.getTime() > moved, "sync resumes", 40000);
    assert.equal(child.exitCode, null, "server still running");
    assert.deepEqual((await state()).gifts, before.gifts);
    return `${rowCount} connections terminated`;
  });

  await step("layout: six screen sizes, no sideways scroll, 40px targets", async () => {
    await at(h, CX + 152, 176, "cafe-in");
    for (const [w, ht] of [[360, 800], [390, 844], [412, 915], [844, 390], [1366, 768], [1920, 1080]]) {
      await h.page.setViewportSize({ width: w, height: ht }); await sleep(900);
      for (const name of ["Our Story", "Camera"]) {
        const box = await h.page.getByRole("button", { name, exact: true }).boundingBox();
        assert(box && box.x >= 0 && box.x + box.width <= w && box.y + box.height <= ht && box.height >= 40, `${name} at ${w}x${ht} ${JSON.stringify(box)}`);
      }
      assert(await h.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll");
      // No existing midnight control may be covered by a new button.
      const covered = await h.page.evaluate(() => [...document.querySelectorAll(".midnight-hud button")].filter((b) => { const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width && !b.contains(top); }).map((b) => b.textContent));
      assert.deepEqual(covered, [], `covered at ${w}x${ht}`);
      await snap(h, `layout-${w}x${ht}`);
      await press(h, "Our Story", true); await see(h, "The Bookshop"); await sleep(1200); await snap(h, `album-${w}x${ht}`); await h.page.keyboard.press("Escape");
    }
  });

  await step("reduced motion: the moment and album still work", async () => {
    await h.page.emulateMedia({ reducedMotion: "reduce" }); await h.page.setViewportSize({ width: 1366, height: 768 });
    await h.page.evaluate(() => localStorage.removeItem("swy_prefs"));
    await db.query(`update world_state set value = jsonb_set(value,'{flower,at}', to_jsonb(0)) where key='m012:live'`);
    await at(h, 108, 214); await at(g, 150, 214);
    await see(h, lines.flower, 40000); await snap(h, "flower-reduced-motion");
  });
  await step("no page errors", async () => assert.deepEqual(errors, []));
} finally {
  await browser?.close().catch(() => {});
  child?.kill("SIGTERM");
  if (made) await admin.query("drop schema " + schema + " cascade");
  await db.end().catch(() => {}); await admin.end().catch(() => {});
}
console.log(failed ? `${failed} step(s) failed` : "all steps passed");
process.exit(failed ? 1 : 0);
