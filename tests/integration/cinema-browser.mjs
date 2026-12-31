// M007.3: two real, independently authenticated browser sessions use the Midnight Cinema together.
// Disposable localhost PostgreSQL only. The guest runs in a browser with a strict autoplay policy,
// like a phone. SWY_SCREENSHOT_DIR saves evidence; SWY_YOUTUBE=1 also plays the official YouTube
// sample (needs internet).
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
const schema = "cinema_test_" + randomBytes(6).toString("hex");
const admin = new pg.Client({ connectionString: url.href });
url.searchParams.set("options", "-c search_path=" + schema);
const db = new pg.Client({ connectionString: url.href });
const secret = randomBytes(32).toString("hex"), codes = { host: randomBytes(12).toString("hex"), guest: randomBytes(12).toString("hex") };
const hash = (v) => createHash("sha256").update(secret + ":" + v.toUpperCase()).digest("hex");
const port = Number(process.env.SWY_TEST_PORT || 3320), base = "http://127.0.0.1:" + port, shots = process.env.SWY_SCREENSHOT_DIR;
const MX = 5600, INTRO_MS = 6500, TOL = 0.5; // cinema room origin and opening length, as in src/
const reel = readFileSync("public/cinema/lantern-reel.webm");
let child, browser, strict, made = false;
const errors = [];
const pass = (x) => console.log("PASS " + x);
const note = (x) => console.log("     " + x);

async function shutdown() { if (child && child.exitCode === null && child.signalCode === null) { const exit = once(child, "exit"); child.kill("SIGTERM"); await exit; } }
async function launch() {
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, DATABASE_URL: url.href, SESSION_SECRET: secret, INVITE_CODE_HOST: codes.host, INVITE_CODE_GUEST: codes.guest, COOKIE_SECURE: "false", MIDNIGHT_REHEARSAL: "false", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) return; } catch { /* starting */ } await sleep(200); }
  throw Error("Server failed to start");
}
async function until(fn, label, timeout = 15000) {
  const end = performance.now() + timeout;
  let last;
  while (performance.now() < end) { try { const r = await fn(); if (r) return r; } catch (e) { last = e; } await sleep(100); }
  throw Error("Timed out: " + label + (last ? " (" + last.message + ")" : ""));
}
const cinema = async () => (await db.query("select value from world_state where key='m0073:cinema'")).rows[0]?.value;
const pres = async (role) => (await db.query("select * from presence where player_id=$1", [role === "host" ? 17 : 29])).rows[0];
/** Puts a player somewhere as if they had walked there, then loads the game again. */
async function moveTo(s, x, y) {
  await s.page.goto("about:blank");
  await sleep(1200); // let any request already in flight land first
  await db.query("update presence set x=$1,y=$2,pose='none' where player_id=$3", [x, y, s.role === "host" ? 17 : 29]);
  await s.page.goto(base + "/?hour=21");
  await s.page.locator("canvas").first().waitFor();
  await btn(s, T.menu.label).waitFor();
}
const snap = async (s, name) => shots && s.page.screenshot({ path: `${shots}/${name}.png` });
const controls = (s) => s.page.getByRole("region", { name: T.cinema.controls });
const inBar = (s, name) => controls(s).getByRole("button", { name, exact: true });
const btn = (s, name, exact = true) => s.page.getByRole("button", { name, exact });
const video = (s) => s.page.evaluate(() => {
  const v = document.querySelector(".cine-screen video");
  return v ? { t: v.currentTime, paused: v.paused, muted: v.muted, rate: v.playbackRate, ready: v.readyState, at: Date.now() } : null;
});
/** Where the server says the film is at a given wall-clock moment (same machine clock). */
const expected = (c, at) => (c.playing ? c.position + Math.max(0, at - c.at) / 1000 : c.position);
async function inStep(s, label, timeout = 8000, tol = TOL) {
  let seen;
  return until(async () => {
    const c = await cinema(), v = await video(s);
    seen = c && v ? { video: +v.t.toFixed(2), server: +expected(c, v.at).toFixed(2), paused: v.paused, playing: c.playing } : null;
    return v && c && v.paused === !c.playing && Math.abs(v.t - expected(c, v.at)) <= tol && v;
  }, `${label} in step ${JSON.stringify(seen)}`, timeout);
}
/** Drift between the two screens, sampled at (almost) the same moment. */
async function gap(a, b) {
  const [x, y] = await Promise.all([video(a), video(b)]);
  return Math.abs((x.t - x.at / 1000) - (y.t - y.at / 1000));
}
const api = (s, cmd, baseRev, cmdId = "test-" + randomBytes(8).toString("hex")) => s.ctx.request.post(base + "/api/world/cinema", { data: { cmd, cmdId, baseRev } });
const phase = (s) => controls(s).getAttribute("data-phase");

async function session(from, role, opts) {
  const ctx = await from.newContext(opts);
  // count seeks on the film, to prove there is no constant seeking
  await ctx.addInitScript(() => { window.__seeks = 0; document.addEventListener("seeking", () => window.__seeks++, true); });
  // a direct video link, served locally with range support
  await ctx.route("https://media.swy.test/**", (route) => {
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? "");
    const from = range ? Number(range[1]) : 0, to = range && range[2] ? Number(range[2]) : reel.length - 1;
    return route.fulfill({ status: range ? 206 : 200, body: reel.subarray(from, to + 1), contentType: "video/webm",
      headers: { "accept-ranges": "bytes", ...(range ? { "content-range": `bytes ${from}-${to}/${reel.length}` } : {}) } });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(role + ": " + e.message));
  await page.goto(base + "/?hour=21");
  await page.getByLabel(T.gate.label).fill(codes[role]);
  await btn({ page }, T.gate.open).click();
  await page.locator("canvas").first().waitFor({ timeout: 30000 });
  await btn({ page }, T.menu.label).waitFor();
  return { role, ctx, page };
}

try {
  await admin.connect(); await admin.query("create schema " + schema); made = true; await db.connect();
  await db.query("set timezone='UTC'");
  // The untouched first migration is the whole schema: the cinema adds no table and no column.
  for (const s of readFileSync("netlify/database/migrations/0000_create_world_tables.sql", "utf8").split("--> statement-breakpoint")) await db.query(s);
  const look = (o, h) => ({ skin: "#f0c39a", hair: "#3b2a2a", hairStyle: h, outfit: o });
  await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(17,'host','Iheb',$1,$2,true),(29,'guest','Maram',$3,$4,true)", [hash(codes.host), look("#4f7cd9", "short"), hash(codes.guest), look("#e0709a", "long")]);
  await db.query("insert into presence(player_id,x,y,dir,zone) values(17,750,390,'up','cinema'),(29,772,392,'up','cinema')");
  await db.query("insert into world_state(key,value) values('existing-progress','{\"tree\":3}'),('m0072:home','{\"rug\":2}')");
  await db.query("insert into journal_entries(author_id,title,body) values(29,'Prior memory','Kept intact')");
  const before = (await db.query("select key,value from world_state where key in ('existing-progress','m0072:home') order by key")).rows;
  await launch();

  const args = ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
  browser = await chromium.launch({ headless: true, executablePath: process.env.SWY_CHROMIUM_PATH || undefined, args: [...args, "--autoplay-policy=no-user-gesture-required"] });
  strict = await chromium.launch({ headless: true, executablePath: process.env.SWY_CHROMIUM_PATH || undefined, args: [...args, "--autoplay-policy=document-user-activation-required"] });

  // --- the door and the authorization rules
  assert.equal((await fetch(base + "/api/world/cinema", { method: "POST", body: "{}" })).status, 401);
  const h = await session(browser, "host", { viewport: { width: 1100, height: 720 } });
  const g = await session(strict, "guest", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  assert.equal((await api(h, { type: "select", filmId: "reel" }, 0)).status(), 409, "outside the room");
  assert.equal((await h.ctx.request.post(base + "/api/world/cinema", { data: { cmd: { type: "explode" }, cmdId: "x", baseRev: -1 } })).status(), 400);
  assert.equal(await cinema(), undefined, "nothing written by refused requests");
  pass("unauthenticated (401), malformed (400) and from-outside (409) commands are refused and write nothing");

  await btn(h, T.cinema.enter, false).waitFor(); await snap(h, "01-island-door");
  await h.page.keyboard.press("e");
  await btn(g, T.cinema.enter, false).tap();
  await until(async () => (await pres("host")).zone === "cinema-in" && (await pres("guest")).zone === "cinema-in", "both inside");
  await until(async () => (await h.page.getByRole("status").filter({ hasText: T.status.here("Maram") }).count()) > 0, "partner visible");
  await sleep(900); await snap(h, "02-lobby");
  pass("both walk in through the real door: host with E, guest with a tap");

  // --- links are validated by the server
  for (const bad of ["http://media.example.org/a.mp4", "javascript:alert(1)", "https://192.168.0.9/a.mp4", "https://example.org/page.html"]) {
    const r = await api(h, { type: "add", url: bad }, 0);
    assert.equal(r.status(), 409, bad); assert.equal((await r.json()).code, "cinemaLink", bad);
  }
  await inBar(h, T.cinema.films).click();
  await h.page.getByRole("dialog").getByLabel(T.cinema.addUrl).fill("http://media.example.org/film.mp4");
  await h.page.getByRole("dialog").getByRole("button", { name: T.cinema.add }).click();
  await h.page.getByText(T.err.cinemaLink).first().waitFor();
  await h.page.keyboard.press("Escape");
  pass("insecure, private-network and non-video links are refused by the server and explained in English");

  // --- choosing together
  await inBar(g, T.cinema.films).tap();
  await sleep(400); await snap(g, "03-picker-mobile");
  await g.page.getByRole("dialog").getByRole("button", { name: T.cinema.pick }).first().tap();
  await until(async () => (await cinema())?.film?.id === "reel", "picked");
  await h.page.getByText(T.cinema.did.select("Maram", T.cinema.reelTitle)).waitFor();
  await until(async () => (await controls(h).innerText()).includes(`${T.cinema.picked}: ${T.cinema.reelTitle}`), "host sees the pick");
  pass("the guest picks; the host sees the same film and who picked it");

  // --- seats
  await btn(h, T.actions.sit).click(); await btn(g, T.actions.sit).tap();
  await until(async () => (await pres("host")).pose === "sit" && (await pres("guest")).pose === "sit", "both seated");
  await sleep(600);
  { const a = await pres("host"), b = await pres("guest"); assert.deepEqual([a.x, a.y, b.x, b.y], [MX + 149, 182, MX + 171, 182], "side by side on the love sofa"); assert.equal(a.dir, "up"); assert.equal(b.dir, "up"); }
  await inBar(h, T.cinema.start).waitFor();
  await snap(h, "04-seated"); await snap(g, "04-seated-mobile");
  pass("Sit walks each of them to the love sofa: side by side, facing the screen");

  // --- the opening
  await inBar(h, T.cinema.start).click();
  const c0 = await until(async () => { const c = await cinema(); return c?.show && c; }, "started");
  assert.equal(c0.at - c0.startedAt, INTRO_MS);
  await until(async () => (await phase(g)) === "intro", "guest sees the opening");
  await sleep(1700); await snap(h, "05-curtains");
  await until(async () => Date.now() > c0.startedAt + 4200, "title card");
  assert.equal(await phase(h), "intro");
  assert.equal((await video(h)).paused, true, "no film during the opening");
  await snap(h, "06-now-showing"); await snap(g, "06-now-showing-mobile");
  await until(async () => (await video(h))?.paused === false && (await video(g))?.paused === false, "both playing", 12000);
  const startedWithin = Date.now() - c0.at;
  await sleep(1500);
  await inStep(h, "host"); await inStep(g, "guest");
  note(`both players running ${startedWithin} ms after the shared start instant; screens ${(await gap(h, g)).toFixed(3)} s apart`);
  assert.equal((await video(g)).muted, false, "the guest tapped before, so sound plays");
  pass("lights, curtains and 'Now showing… Iheb & Maram', then both films start together");

  // --- steady playback without constant seeking
  await h.page.evaluate(() => (window.__seeks = 0)); await g.page.evaluate(() => (window.__seeks = 0));
  let worst = 0, worstServer = 0;
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    worst = Math.max(worst, await gap(h, g));
    const c = await cinema(), v = await video(g);
    worstServer = Math.max(worstServer, Math.abs(v.t - expected(c, v.at)));
  }
  const seeks = [await h.page.evaluate(() => window.__seeks), await g.page.evaluate(() => window.__seeks)];
  note(`20 s of playback: largest gap between screens ${worst.toFixed(3)} s, to server ${worstServer.toFixed(3)} s, seeks host ${seeks[0]} guest ${seeks[1]}`);
  assert(worst <= TOL && worstServer <= TOL, "within tolerance");
  assert(seeks[0] <= 1 && seeks[1] <= 1, "no constant seeking");
  await snap(h, "07-playing"); await snap(g, "07-playing-mobile");
  pass("steady playback stays within 0.5 s with at most one seek per screen in 20 s");

  // --- pause and play from either side
  const latency = async (press, other, want) => { const t0 = Date.now(); await press(); await until(async () => (await video(other)).paused === want, "remote " + want, 4000); return Date.now() - t0; };
  const l1 = await latency(() => inBar(g, T.cinema.pause).tap(), h, true);
  await inStep(h, "host paused", 4000, 0.3); await inStep(g, "guest paused", 4000, 0.3);
  assert((await gap(h, g)) <= 0.3);
  await h.page.getByText(T.cinema.did.pause("Maram")).waitFor();
  await snap(h, "08-partner-paused");
  const l2 = await latency(() => inBar(h, T.cinema.play).click(), g, false);
  await sleep(1200); await inStep(h, "host"); await inStep(g, "guest");
  note(`remote pause arrived in ${l1} ms, remote play in ${l2} ms`);
  assert(l1 < 2000 && l2 < 2500, "quick enough");
  pass("pause by the guest and play by the host reach the other screen within seconds");

  // --- seek
  const rev0 = (await cinema()).rev;
  await inBar(h, T.cinema.forward).click();
  await until(async () => (await cinema()).rev > rev0, "seek stored");
  await sleep(1500); await inStep(h, "host after +10"); await inStep(g, "guest after +10");
  const slider = g.page.getByRole("slider", { name: T.cinema.seek });
  await slider.fill("70"); await slider.press("ArrowRight"); // commit like a finger lifting
  await until(async () => Math.abs((await cinema()).position - 71) < 1.01, "slider seek stored");
  await sleep(1800); await inStep(h, "host after slider"); await inStep(g, "guest after slider");
  await h.page.keyboard.press("j");
  await until(async () => (await cinema()).action === "seek" && (await cinema()).by === "host", "keyboard seek");
  await sleep(1500); await inStep(g, "guest after J");
  pass("seeking with +10, the slider and the J key moves both screens to the same moment");

  // --- simultaneous and duplicate commands
  let c = await cinema();
  await Promise.all([inBar(h, T.cinema.pause).click(), inBar(g, T.cinema.pause).tap()]);
  await until(async () => !(await cinema()).playing, "paused once");
  await sleep(900);
  assert.equal((await cinema()).rev, c.rev + 1, "two presses, one change");
  await sleep(600); await inStep(h, "host"); await inStep(g, "guest");
  c = await cinema();
  const [ra, rb] = await Promise.all([api(h, { type: "seek", filmId: "reel", position: 30 }, c.rev), api(g, { type: "seek", filmId: "reel", position: 90 }, c.rev)]);
  assert.deepEqual([ra.status(), rb.status()].sort(), [200, 409], "one wins, one is told it was stale");
  const winner = ra.status() === 200 ? 30 : 90;
  assert.equal((await cinema()).position, winner);
  assert.equal((await (ra.status() === 409 ? ra : rb).json()).code, "cinemaStale");
  await sleep(1500); await inStep(h, "host"); await inStep(g, "guest");
  c = await cinema();
  const id = "duplicate-" + randomBytes(6).toString("hex");
  assert.equal((await api(h, { type: "play", filmId: "reel" }, c.rev, id)).status(), 200);
  const played = await cinema();
  assert.equal((await api(h, { type: "play", filmId: "reel" }, c.rev, id)).status(), 200);
  assert.equal((await api(h, { type: "seek", filmId: "reel", position: 5 }, c.rev, id)).status(), 200, "same id is the same request");
  assert.equal((await cinema()).rev, played.rev, "retries change nothing");
  await sleep(1500); await inStep(h, "host"); await inStep(g, "guest");
  pass("simultaneous pause is one change, simultaneous seeks resolve to one winner, retries are ignored");

  // --- reactions and chat during the film
  await h.page.getByPlaceholder(T.chat.ph).fill("Chouf el fwenes!"); await h.page.keyboard.press("Enter");
  await g.page.getByText("Chouf el fwenes!").waitFor();
  await g.page.getByRole("button", { name: T.react.open, exact: true }).tap(); // M007.4: one menu for all reactions
  await g.page.getByRole("button", { name: T.emotes.heart, exact: true }).tap();
  await until(async () => (await pres("guest")).emote === "heart", "reaction sent");
  await sleep(700); await snap(h, "09-chat-and-reaction"); await snap(g, "09-chat-mobile");
  pass("chat and reactions keep working beside the film");

  // --- expanded and full screen
  const boxes = async (s) => s.page.evaluate(() => {
    const r = (q) => document.querySelector(q)?.getBoundingClientRect();
    const v = r(".cine-screen"), bar = r(".cine-bar"), chat = r(".hud-chat");
    return { v: [v.left, v.top, v.right, v.bottom], barTop: bar.top, chatTop: chat.top, w: v.width, W: innerWidth, H: innerHeight };
  });
  const world = await boxes(h);
  assert(world.v[3] <= world.barTop + 1, "controls never cover the film");
  await inBar(h, T.cinema.expand).click(); await sleep(500);
  const big = await boxes(h);
  assert(big.w > world.w * 1.2 && big.v[3] <= big.barTop + 1 && big.v[1] >= 40, "expanded, still clear of controls " + JSON.stringify(big));
  await snap(h, "10-expanded");
  await inBar(g, T.cinema.expand).tap(); await sleep(500);
  const phone = await boxes(g);
  assert(phone.v[0] >= 0 && phone.v[2] <= phone.W && phone.v[3] <= phone.barTop + 1, "phone expanded fits");
  await snap(g, "10-expanded-mobile");
  await inBar(g, T.cinema.shrink).tap(); await inBar(h, T.cinema.shrink).click(); await sleep(300);
  await inBar(h, T.cinema.fullscreen).click();
  await until(() => h.page.evaluate(() => !!document.fullscreenElement), "full screen");
  await sleep(600); await snap(h, "11-fullscreen");
  await inBar(h, T.cinema.exitFullscreen).click();
  await until(() => h.page.evaluate(() => !document.fullscreenElement), "left full screen");
  pass("on-screen, expanded and full-screen views never put controls over the film");

  // --- refresh
  const show = (await cinema()).showNo;
  await h.page.reload(); await h.page.locator("canvas").first().waitFor();
  await inStep(h, "host after refresh", 12000);
  await until(async () => (await pres("host")).pose === "sit" && (await pres("host")).x === MX + 149, "back in the same seat");
  assert.equal((await cinema()).showNo, show, "not restarted");
  pass("after a refresh the host is back in the same seat, at the right moment, without restarting");

  // Playwright's evaluate counts as a user gesture, so the page is left completely alone first.
  await g.page.reload();
  await sleep(7000);
  const quiet = await video(g);
  assert(quiet && !quiet.paused && quiet.muted, "strict autoplay: picture first, sound after one tap " + JSON.stringify(quiet));
  await inStep(g, "guest after refresh (muted)", 8000);
  await inBar(g, T.cinema.sound).waitFor();
  await snap(g, "12-tap-for-sound-mobile");
  await inBar(g, T.cinema.sound).tap();
  await until(async () => !(await video(g)).muted, "sound on");
  await sleep(1200); await inStep(g, "guest with sound");
  pass("a browser that blocks sound still shows the film in step; one tap turns sound on");

  // --- reconnect
  await g.ctx.setOffline(true);
  await sleep(1500);
  c = await cinema();
  assert.equal((await api(h, { type: "seek", filmId: "reel", position: 20 }, c.rev)).status(), 200);
  await sleep(4000);
  await g.ctx.setOffline(false);
  await inStep(g, "guest after reconnect", 10000);
  await inStep(h, "host unaffected", 4000);
  pass("after 5 s offline, the guest catches the partner's seek and lines up again");

  // --- leaving and arriving late
  await inBar(g, T.cinema.leave).tap();
  await until(async () => (await pres("guest")).zone === "cinema" && (await pres("guest")).y > 360, "guest back at the door");
  const left = await cinema();
  await sleep(4000);
  assert.equal((await cinema()).rev, left.rev, "leaving changes nothing for the other");
  assert.equal((await video(h)).paused, false);
  await inStep(h, "host keeps watching");
  await sleep(300); await snap(g, "13-marquee-mobile");
  await btn(g, T.cinema.enter, false).tap();
  await inStep(g, "late arrival", 12000);
  assert.equal((await cinema()).showNo, show);
  pass("leaving returns to the island without touching the partner; coming back late joins mid-film");

  // --- popcorn, the exit door, and ending the show
  await btn(g, T.actions.sit).tap();
  await until(async () => (await pres("guest")).pose === "sit", "guest seated again", 20000);
  await btn(h, T.actions.stand).click();
  await moveTo(h, MX + 260, 186);
  await btn(h, T.cinema.popcorn, false).click();
  await until(async () => (await pres("host")).emote === "popcorn", "popcorn");
  await sleep(800); await snap(h, "14-popcorn");
  await inBar(h, T.cinema.end).click();
  await until(async () => !(await cinema()).show, "show ended");
  await until(async () => (await phase(g)) === "lobby", "guest sees lights up");
  await g.page.getByText(T.cinema.did.stop("Iheb")).waitFor();
  assert.equal(await g.page.locator(".cine-screen").evaluate((e) => getComputedStyle(e).visibility), "hidden");
  pass("popcorn is shared; ending the show brings the house lights back for both");

  // --- a direct link, the end of a film, and watching again
  const added = await api(h, { type: "add", url: "https://media.swy.test/films/our-clip.webm", title: "Test clip" }, (await cinema()).rev);
  assert.equal(added.status(), 200);
  await inBar(h, T.cinema.films).click();
  await h.page.getByRole("dialog").getByRole("listitem").filter({ hasText: "Test clip" }).getByRole("button", { name: T.cinema.pick }).click();
  await until(async () => (await cinema()).film?.title === "Test clip", "link picked");
  await btn(h, T.actions.sit).click();
  await until(async () => (await pres("host")).pose === "sit", "host seated", 20000);
  await inBar(h, T.cinema.start).click();
  await until(async () => (await video(h))?.paused === false && (await video(g))?.paused === false, "link plays for both", 14000);
  await sleep(1500); await inStep(h, "host link"); await inStep(g, "guest link");
  c = await cinema();
  await api(h, { type: "seek", filmId: c.film.id, position: 117 }, c.rev);
  await inBar(h, T.cinema.again).waitFor({ timeout: 10000 });
  await inBar(g, T.cinema.again).waitFor({ timeout: 10000 });
  await snap(h, "15-ended");
  await inBar(g, T.cinema.again).tap();
  await until(async () => (await video(h)).paused === false && (await video(h)).t < 8, "watching again", 10000);
  await sleep(1000); await inStep(h, "host again"); await inStep(g, "guest again");
  pass("a direct https link plays in step; the end is shown to both and either can watch it again");

  // --- an empty cinema pauses itself, once
  await inBar(g, T.cinema.leave).tap(); await inBar(h, T.cinema.leave).click();
  await until(async () => (await pres("host")).zone !== "cinema-in" && (await pres("guest")).zone !== "cinema-in", "room empty");
  c = await cinema();
  const pausedAt = expected(c, c.seenAt);
  await db.query("update world_state set value = jsonb_set(jsonb_set(value,'{seenAt}',to_jsonb(($1::bigint - 60000))),'{at}',to_jsonb(($2::bigint - 60000))) where key='m0073:cinema'", [c.seenAt, c.at]);
  await until(async () => !(await cinema()).playing, "idle pause", 8000);
  const idle = await cinema();
  assert.equal(idle.action, "idle"); assert(Math.abs(idle.position - pausedAt) < 1, `kept the place: ${idle.position} vs ${pausedAt}`);
  await sleep(2500); assert.equal((await cinema()).rev, idle.rev, "paused once");
  pass("an empty cinema pauses itself once, keeping the place");

  // --- the rest of the island is intact
  const clock = await (await h.ctx.request.get(base + "/api/world/midnight")).json();
  assert.equal(clock.eventAt, Date.parse("2027-01-01T00:00:00+01:00"));
  assert.equal(clock.mode, "live");
  assert.deepEqual((await db.query("select key,value from world_state where key in ('existing-progress','m0072:home') order by key")).rows, before);
  assert.equal((await db.query("select body from journal_entries where author_id=29")).rows[0].body, "Kept intact");
  assert.deepEqual((await db.query("select table_name from information_schema.tables where table_schema=$1 order by 1", [schema])).rows.map((r) => r.table_name),
    ["interactions", "journal_entries", "messages", "players", "presence", "sessions", "world_state"]);
  pass("midnight target unchanged, earlier data untouched, no new table");

  if (process.env.SWY_YOUTUBE === "1") {
    await moveTo(h, MX + 149, 196); await moveTo(g, MX + 171, 196);
    await inBar(h, T.cinema.end).click(); // the paused test clip is still up
    await inBar(h, T.cinema.films).click();
    await h.page.getByRole("dialog").getByRole("listitem").filter({ hasText: T.cinema.sampleTitle }).getByRole("button", { name: T.cinema.pick }).click();
    await until(async () => (await cinema()).film?.id === "yt:aqz-KE-bpKQ", "sample picked");
    await btn(h, T.actions.sit).click(); await btn(g, T.actions.sit).tap();
    await until(async () => (await pres("host")).pose === "sit" && (await pres("guest")).pose === "sit", "seated", 20000);
    await inBar(h, T.cinema.start).click();
    const yt = async (s) => {
      const frame = s.page.frames().find((f) => f.url().includes("youtube-nocookie.com/embed/aqz-KE-bpKQ"));
      return frame ? frame.evaluate(() => { const v = document.querySelector("video"); return v ? { t: v.currentTime, paused: v.paused, muted: v.muted, at: Date.now() } : null; }) : null;
    };
    await until(async () => { const a = await yt(h), b = await yt(g); return a && b && !a.paused && !b.paused && a.t > 2 && b.t > 2; }, "both YouTube players running", 40000);
    await sleep(12_000); // long enough for the one settling correction
    const [a, b] = await Promise.all([yt(h), yt(g)]);
    const c = await cinema(), da = a.t - expected(c, a.at), db_ = b.t - expected(c, b.at);
    note(`YouTube: host ${da.toFixed(2)} s, guest ${db_.toFixed(2)} s from the server, ${Math.abs(da - db_).toFixed(2)} s apart; guest muted=${b.muted}`);
    assert(Math.abs(da) <= 1 && Math.abs(db_) <= 1 && Math.abs(da - db_) <= 0.8, "YouTube in step");
    await snap(h, "16-youtube"); await snap(g, "16-youtube-mobile");
    const sizes = await Promise.all([h, g].map((s) => s.page.locator(".cine-screen").boundingBox()));
    for (const s of sizes) assert(s.width >= 200 && s.height >= 200, "YouTube player at least 200×200: " + JSON.stringify(s));
    await inBar(g, T.cinema.pause).tap();
    await until(async () => (await yt(h)).paused && (await yt(g)).paused, "both paused", 8000);
    await btn(h, T.menu.label).click();
    await until(() => h.page.locator(".cine-screen").evaluate((e) => getComputedStyle(e).visibility === "hidden"), "nothing ever covers YouTube", 3000);
    await btn(h, T.menu.label).click();
    await inBar(h, T.cinema.play).click();
    await until(async () => !(await yt(h)).paused && !(await yt(g)).paused, "both resumed", 10000);
    pass("the official YouTube player stays in step, is never covered, and is large enough");
  }

  assert.deepEqual(errors, []);
  pass("no page errors in either browser");
} finally {
  await browser?.close(); await strict?.close(); await shutdown();
  await db.end().catch(() => undefined);
  if (made) await admin.query("drop schema " + schema + " cascade");
  await admin.end();
}
