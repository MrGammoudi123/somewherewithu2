// M014: two real browser sessions against a disposable localhost PostgreSQL named "swy_rehearsal".
// It empties that database's game tables. Start a production build (SWY_VISUAL_PREVIEW=false) with
// MIDNIGHT_REHEARSAL=true, the same DATABASE_URL and these invite codes, then run with:
//   SWY_TEST_DATABASE_URL, SWY_TEST_BASE, SWY_TEST_HOST_CODE, SWY_TEST_GUEST_CODE, SWY_PLAYWRIGHT_MODULE
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import pg from "pg";
const { chromium } = createRequire(import.meta.url)(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.SWY_TEST_BASE || "http://127.0.0.1:3434", DB = process.env.SWY_TEST_DATABASE_URL || "";
const where = new URL(DB);
assert(["127.0.0.1", "localhost"].includes(where.hostname) && where.pathname === "/swy_rehearsal", "Use a disposable localhost swy_rehearsal database");
assert(["127.0.0.1", "localhost"].includes(new URL(BASE).hostname), "Local server only");
const SHOTS = process.env.SWY_SCREENSHOT_DIR || ".qa/m014";
mkdirSync(SHOTS, { recursive: true });
const CODES = { host: process.env.SWY_TEST_HOST_CODE, guest: process.env.SWY_TEST_GUEST_CODE };
const db = new pg.Client({ connectionString: DB }); await db.connect();
await db.query("delete from world_state"); await db.query("delete from presence"); await db.query("delete from sessions"); await db.query("delete from players");
const results = []; const check = (name, ok, extra = "") => { results.push({ name, ok: !!ok }); console.log((ok ? "PASS " : "FAIL ") + name + (extra ? "  " + extra : "")); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [], scripts = [];
async function session(role, viewport, touch) {
  const ctx = await b.newContext({ viewport, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(role + ": " + e.message));
  page.on("console", (m) => m.text().includes("[m014]") && errors.push(role + ": " + m.text()));
  page.on("response", async (r) => { if (r.url().includes("/_next/") && r.url().endsWith(".js")) scripts.push(await r.text().catch(() => "")); });
  await page.goto(BASE);
  await page.locator("input").first().fill(CODES[role]);
  await page.locator("form button").first().click();
  await sleep(2500);
  return { ctx, page, role };
}
const api = (s, method, body) => s.page.evaluate(async ([m, body]) => { const r = await fetch("/api/world/m014", { method: m, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; }, [method, body]);
const click = async (s, locator) => { await locator.first().waitFor({ timeout: 30000 }); await locator.first().dispatchEvent("click"); };
const place = async (s, x, y, zone) => {
  await s.page.goto("about:blank"); await sleep(300);
  await db.query("update presence set x=$1,y=$2,zone=$3,pose='none' where player_id=(select id from players where role=$4)", [x, y, zone, s.role]);
  await s.page.goto(BASE); await s.page.waitForSelector("canvas"); await sleep(4000);
};

const anon = await (await fetch(BASE + "/api/world/m014")).status;
check("unauthenticated M014 request is 401", anon === 401, String(anon));
let host = await session("host", { width: 1366, height: 768 }, false);
let guest = await session("guest", { width: 390, height: 844 }, true);
await db.query("update players set onboarded=true");
for (const s of [host, guest]) { await s.page.reload(); await s.page.waitForSelector("canvas"); }
await sleep(3000);

// --- before midnight
let r = await api(guest, "GET");
check("before midnight: closed, no progress, no text", r.status === 200 && r.body.open === false && r.body.me === null && !JSON.stringify(r.body).match(/Kass|jawab|warda/i));
r = await api(guest, "POST", { type: "flower", id: "coffee" });
check("before midnight: writes refused (403)", r.status === 403);
r = await api(guest, "POST", { type: "words", words: { motif: "x" } });
check("guest cannot write the owner's words", r.status === 403);
r = await api(host, "POST", { type: "words", words: { motif: "SYNTHETIC motif line", letter: "SYNTHETIC gift letter (test)", capsule: { newyear: "SYNTHETIC new year letter", valentine: "SYNTHETIC valentine" } } });
check("owner can prepare words before midnight", r.status === 200 && r.body.open === false);
check("real game bundle holds no story text", !scripts.some((s) => /Kass skhoun|Dho7ktek\. Heka/.test(s)), `${scripts.length} scripts inspected`);

// --- rehearsal countdown, both on the hill
await place(host, 29.5 * 16 - 14, 9 * 16, "hill"); await place(guest, 29.5 * 16 + 14, 9 * 16, "hill");
await host.page.evaluate(() => fetch("/api/world/midnight", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "start" }) }));
await sleep(40000);
await guest.page.screenshot({ path: SHOTS + "/mobile-01-sky-changing.png" });
await host.page.screenshot({ path: SHOTS + "/desktop-01-sky-changing.png" });
await host.page.waitForSelector('section[data-phase="fireworks"]', { timeout: 45000 });
await sleep(11500);
check("finale sky appears on both screens", (await host.page.locator("[data-m014-finale]").count()) === 1 && (await guest.page.locator("[data-m014-finale]").count()) === 1);
await host.page.screenshot({ path: SHOTS + "/desktop-02-finale.png" });
await guest.page.screenshot({ path: SHOTS + "/mobile-02-finale.png" });
for (const s of [host, guest]) await s.page.waitForSelector('section[data-phase="memory"]', { timeout: 30000 });
await sleep(1500);
check("finale overlay removed before the letter", (await guest.page.locator("[data-m014-finale]").count()) === 0);
await guest.page.screenshot({ path: SHOTS + "/mobile-03-letter.png" });
for (const s of [host, guest]) await click(s, s.page.locator('section[data-phase="memory"] button.btn-primary'));
await sleep(4000);
r = await api(guest, "GET");
check("closing the letter is recorded once", r.body.open && r.body.me.letterAt > 0);
await guest.page.screenshot({ path: SHOTS + "/mobile-04-butterfly.png" });
await host.page.screenshot({ path: SHOTS + "/desktop-04-butterfly.png" });

// --- the garden, through the real chip and interactions
await place(host, 226, 190, "garden");
await place(guest, 184, 218, "garden");
await click(guest, guest.page.locator('[data-m014-near="arrived"]'));
await click(guest, guest.page.getByRole("button", { name: "Ey, wsolt" }));
await sleep(2500);
await guest.page.screenshot({ path: SHOTS + "/mobile-05-flower.png" });
check("flower 1 saved via UI", (await api(guest, "GET")).body.me.flowers.arrived > 0);
await click(guest, guest.page.getByRole("button", { name: "Close" }));
await place(guest, 72, 186, "garden");
await click(guest, guest.page.locator('[data-m014-near="coffee"]'));
const pour = guest.page.getByRole("button", { name: /Hold to pour/ });
await pour.waitFor(); await pour.dispatchEvent("pointerdown", { pointerId: 1 }); await sleep(3500);
check("press-and-hold coffee flower saved", (await api(guest, "GET")).body.me.flowers.coffee > 0);
await click(guest, guest.page.getByRole("button", { name: "Close" }));
r = await api(guest, "POST", { type: "flower", id: "rose" });
check("rose refuses before the other six", r.status === 409 && r.body.code === "early");
const before = (await api(guest, "GET")).body.me.flowers.coffee;
await Promise.all([api(guest, "POST", { type: "flower", id: "coffee" }), api(guest, "POST", { type: "flower", id: "coffee" }), api(guest, "POST", { type: "flower", id: "pizza" }), api(guest, "POST", { type: "flower", id: "film" })]);
r = await api(guest, "GET");
check("concurrent writes: nothing lost, nothing re-stamped", r.body.me.flowers.coffee === before && r.body.me.flowers.pizza && r.body.me.flowers.film);
for (const id of ["bookshop", "study", "rose"]) await api(guest, "POST", { type: "flower", id });
r = await api(guest, "GET");
check("garden complete reveals the owner's motif", Object.keys(r.body.me.flowers).length === 7 && r.body.text.motif === "SYNTHETIC motif line");
await place(guest, 180, 120, "garden");
await guest.page.screenshot({ path: SHOTS + "/mobile-06-garden-bloomed.png" });
await place(host, 150, 160, "garden");
await host.page.screenshot({ path: SHOTS + "/desktop-06-garden-shared.png" });

// --- constellation
await place(guest, 480, 76, "hill");
await click(guest, guest.page.locator('section[data-phase="memory"] button.btn-primary'));
await click(guest, guest.page.locator('[data-m014-near="summit"]'));
for (let i = 1; i <= 7; i++) { await click(guest, guest.page.getByRole("button", { name: new RegExp(`^Star ${i}`) })); await sleep(500); }
await sleep(1800);
check("seven stars saved", Object.keys((await api(guest, "GET")).body.me.stars).length === 7);
await guest.page.screenshot({ path: SHOTS + "/mobile-07-constellation.png" });
await guest.page.setViewportSize({ width: 844, height: 390 }); await sleep(800);
await guest.page.screenshot({ path: SHOTS + "/landscape-07-constellation.png" });
await guest.page.setViewportSize({ width: 390, height: 844 });
await click(guest, guest.page.getByRole("button", { name: "Close" }));

// --- gifts
r = await api(host, "POST", { type: "gift", id: "teddy" });
check("host cannot open Maram's gift", r.status === 409 && r.body.code === "herOnly");
await place(guest, 424, 684, "arrival");
await click(guest, guest.page.locator('[data-m014-near="teddy"]'));
await guest.page.screenshot({ path: SHOTS + "/mobile-08-giftbox.png" });
await click(guest, guest.page.getByRole("button", { name: "Unwrap" }));
await sleep(2500);
await guest.page.screenshot({ path: SHOTS + "/mobile-09-teddy.png" });
check("gift opened via UI", (await api(guest, "GET")).body.me.gifts.teddy > 0);
for (const id of ["bouquet", "butterfly", "crown", "frame", "letter"]) await api(guest, "POST", { type: "gift", id });
await api(guest, "POST", { type: "toggle", what: "crown", on: true });
await api(guest, "POST", { type: "toggle", what: "companion", on: true });
r = await api(guest, "POST", { type: "gift", id: "key" });
check("key opens after six; letter text is the owner's", r.status === 200 && r.body.text.letter.startsWith("SYNTHETIC"));
await place(guest, 3200 + 100, 170, "home");
await guest.page.screenshot({ path: SHOTS + "/mobile-10-darna-gifts.png" });
await place(guest, 440, 440, "plaza");
await guest.page.screenshot({ path: SHOTS + "/mobile-11-crown-companion.png" });

// --- persistence: fresh browser, fresh session
await guest.ctx.close();
guest = await session("guest", { width: 390, height: 844 }, true);
await guest.page.waitForSelector("canvas"); await sleep(3000);
r = await api(guest, "GET");
check("everything survives a new device sign-in", Object.keys(r.body.me.gifts).length === 7 && Object.keys(r.body.me.flowers).length === 7 && r.body.me.crown && r.body.me.companion);

// --- island, two people
await place(guest, 792, 580, "pier"); await place(host, 780, 580, "pier");
await click(guest, guest.page.locator('[data-m014-near="boat"]'));
await click(guest, guest.page.getByRole("button", { name: "Skip the crossing" }));
await sleep(1000);
check("island: absent partner is not faked", await guest.page.getByText("Iheb is not on the island right now.").count() === 1);
await click(host, host.page.locator('[data-m014-near="boat"]'));
await click(host, host.page.getByRole("button", { name: "Skip the crossing" }));
await click(host, host.page.getByRole("button", { name: "Table", exact: true }));
await click(guest, guest.page.getByRole("button", { name: "Table", exact: true }));
await sleep(12000);
const clear = await guest.page.evaluate(() => { const d = document.querySelector('[aria-label="Our island"]'); const c = d.querySelector("canvas").getBoundingClientRect(); const bs = [...d.querySelectorAll("button")].map((x) => x.getBoundingClientRect()); return bs.every((r) => r.bottom <= c.top + 1 || r.top >= c.bottom - 1); });
check("island controls never cover the scene", clear);
await host.page.setViewportSize({ width: 960, height: 600 }); await sleep(1500);
check("island fits a short desktop window", await host.page.evaluate(() => { const d = document.querySelector('[aria-label="Our island"]'); const c = d.querySelector("canvas").getBoundingClientRect(); return [...d.querySelectorAll("button")].every((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight && (r.bottom <= c.top + 1 || r.top >= c.bottom - 1); }); }));
check("island: real partner appears on both screens", await guest.page.getByText("Iheb is here with you.").count() === 1 && await host.page.getByText("Maram is here with you.").count() === 1);
await guest.page.screenshot({ path: SHOTS + "/mobile-12-island-table.png" });
await host.page.screenshot({ path: SHOTS + "/desktop-12-island-table.png" });
// offline and back
await guest.page.route("**/api/world/m014", (x) => x.abort()); await sleep(12000);
check("island: offline is reported", await guest.page.getByText("Reconnecting…").count() === 1);
await guest.page.unroute("**/api/world/m014"); await sleep(11000);
check("island: recovers after reconnect", await guest.page.getByText("Iheb is here with you.").count() === 1);
await click(guest, guest.page.getByRole("button", { name: "Mailbox", exact: true }));
await click(guest, guest.page.getByRole("button", { name: /Open the mailbox/ }));

await sleep(1000);
r = await api(guest, "GET");
check("future letters stay sealed on the server", r.body.capsule.every((c) => !c.released && !c.text) && !JSON.stringify(r.body).includes("SYNTHETIC valentine"));
await guest.page.screenshot({ path: SHOTS + "/mobile-13-letters.png" });
await click(guest, guest.page.getByRole("button", { name: "Close", exact: true }));
await sleep(800);
check("closing the mailbox stays on the island", await guest.page.getByRole("dialog", { name: "Our island" }).count() === 1);

// --- database outage in isolation
await db.query("alter table world_state rename to world_state_hidden");
r = await api(guest, "POST", { type: "wish", text: "during outage" }).catch(() => ({ status: 0 }));
await db.query("alter table world_state_hidden rename to world_state");
const after = await api(guest, "POST", { type: "wish", text: "after outage" });
check("database failure returns an error and recovers", r.status >= 500 && after.status === 200);

// --- sizes: journal fits and controls are 44px
await place(guest, 440, 440, "plaza");
for (const [w, h] of [[360, 800], [390, 844], [412, 915], [844, 390], [1366, 768], [1920, 1080]]) {
  await guest.page.setViewportSize({ width: w, height: h }); await sleep(900);
  await click(guest, guest.page.getByRole("button", { name: "Our night", exact: true }));
  await sleep(1500);
  const fit = await guest.page.evaluate(() => { const d = document.querySelector('[role="dialog"][aria-label="Our night"]'); const r = d.getBoundingClientRect(); const small = [...d.querySelectorAll("button")].filter((x) => x.getBoundingClientRect().height < 44).length; return { in: r.left >= 0 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, small }; });
  check(`journal fits ${w}x${h} with 44px targets`, fit.in && fit.small === 0, JSON.stringify(fit));
  await guest.page.screenshot({ path: `${SHOTS}/size-${w}x${h}-journal.png` });
  await click(guest, guest.page.getByRole("button", { name: "Close" }));
}
await guest.page.setViewportSize({ width: 390, height: 844 });
await place(guest, 4400 + 240, 420, "vista");
await click(guest, guest.page.getByRole("button", { name: "Watch on my own" }));
await guest.page.getByText("Chapter 2027 — Our story continues.").waitFor({ timeout: 60000 });
await guest.page.screenshot({ path: SHOTS + "/mobile-14-sunrise.png" });
check("first sunrise ends on the chapter title", true);
check("no page errors", errors.length === 0, errors.slice(0, 4).join(" | "));
console.log(`TOTAL ${results.filter((x) => x.ok).length}/${results.length}`);
await b.close(); await db.end(); process.exit(results.every((x) => x.ok) ? 0 : 1);
