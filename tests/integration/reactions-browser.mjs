// M007.4: every reaction, played by two independent authenticated browser sessions (desktop + phone layout)
// against a production build and a disposable localhost PostgreSQL schema.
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
const schema = "reactions_test_" + randomBytes(6).toString("hex");
const admin = new pg.Client({ connectionString: url.href });
url.searchParams.set("options", "-c search_path=" + schema);
const db = new pg.Client({ connectionString: url.href });
const secret = randomBytes(32).toString("hex"), codes = { host: randomBytes(12).toString("hex"), guest: randomBytes(12).toString("hex") };
const hash = (v) => createHash("sha256").update(secret + ":" + v.toUpperCase()).digest("hex");
const port = Number(process.env.SWY_TEST_PORT || 3327), base = "http://127.0.0.1:" + port, shots = process.env.SWY_SCREENSHOT_DIR;
const ID = { host: 17, guest: 29 }, other = (r) => (r === "host" ? "guest" : "host");
let child, browser, made = false;
const pass = (x) => console.log("PASS " + x), errors = [];
async function shutdown() { if (child && child.exitCode === null && child.signalCode === null) { const exit = once(child, "exit"); child.kill("SIGTERM"); await exit; } }
async function launch() {
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, DATABASE_URL: url.href, SESSION_SECRET: secret, INVITE_CODE_HOST: codes.host, INVITE_CODE_GUEST: codes.guest, COOKIE_SECURE: "false", MIDNIGHT_REHEARSAL: "false", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) return; } catch { /* starting */ } await sleep(200); }
  throw Error("Server failed to start");
}
async function until(fn, label, timeout = 15000) {
  const end = performance.now() + timeout;
  while (performance.now() < end) { try { const r = await fn(); if (r) return r; } catch { /* retry */ } await sleep(60); }
  throw Error("Timed out: " + label);
}
const state = async () => (await db.query("select value from world_state where key='m0074:reaction'")).rows[0]?.value;
const pres = async (role) => (await db.query("select * from presence where player_id=$1", [ID[role]])).rows[0];
const probe = (s) => s.page.evaluate(() => window.__swyProbe?.());
const snap = async (s, name) => shots && s.page.screenshot({ path: `${shots}/${name}.png` });
const btn = (s, name, exact = true) => s.page.getByRole("button", { name, exact });
// A real touch, sent once the button is at rest and really on top. Playwright's own wait counts animation
// frames and can starve under a software GPU; this checks the same facts on a timer.
const press = async (s, l) => {
  if (!s.touch) return l.click();
  await l.waitFor();
  let last = "";
  await until(async () => {
    const now = await l.evaluate((el) => {
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !el.disabled && el.contains(hit) ? [r.x, r.y, r.width, r.height].map(Math.round).join() : "";
    });
    const still = now !== "" && now === last;
    last = now;
    return still;
  }, "button at rest and on top");
  await l.tap({ force: true });
};
const api = (s, data) => s.ctx.request.post(base + "/api/world/interact", { data });
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
async function session(role, opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(role + ": " + e.message));
  await page.goto(base + "/?hour=19&probe");
  await page.getByLabel(T.gate.label).fill(codes[role]);
  await page.getByRole("button", { name: T.gate.open, exact: true }).click();
  await page.locator("canvas").first().waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: T.menu.label, exact: true }).waitFor();
  const s = { role, ctx, page, touch: !!opts.hasTouch };
  await until(async () => (await probe(s))?.at > 0, role + " is drawn");
  return s;
}
/** Puts a player somewhere as if they had walked there earlier, then reloads. Only between reactions. */
async function at(s, x, y, dir = "down") {
  await s.page.goto("about:blank");
  await db.query("update presence set x=$1,y=$2,dir=$3,pose='none' where player_id=$4", [x, y, dir, ID[s.role]]);
  await s.page.goto(base + "/?hour=19&probe");
  await s.page.locator("canvas").first().waitFor();
  await until(async () => (await probe(s))?.at > 0 && Date.now() - (await pres(s.role)).updated_at.getTime() < 1500, s.role + " online");
}
const both = async (hx, gx) => { await until(async () => !(await state())?.duet, "nothing running"); await Promise.all([at(h, ...hx), at(g, ...gx)]); await until(async () => (await probe(h)).mate && (await probe(g)).mate, "both visible"); };
async function open(s) { if (!(await s.page.getByRole("region", { name: T.react.open }).isVisible())) await press(s, btn(s, T.react.open)); await s.page.getByRole("region", { name: T.react.open }).waitFor(); }
const ask = async (s, kind) => { await open(s); const tile = btn(s, T.actions[kind]); await until(async () => (await tile.getAttribute("aria-disabled")) === "false", "close enough to ask"); await press(s, tile); };
const dialog = (s) => s.page.getByRole("alertdialog");
const answer = async (s, yes = true) => { await dialog(s).waitFor(); await press(s, btn(s, yes ? T.actions.yes : T.actions.no)); };
const playing = (kind, phase = "act") => until(async () => { const a = await probe(h), b = await probe(g); return a.kind === kind && b.kind === kind && a.phase === phase && b.phase === phase && [a, b]; }, `${kind} ${phase} on both screens`, 12000);
const free = (label = "both free", ms = 15000) => until(async () => (await probe(h)).phase === "free" && (await probe(g)).phase === "free", label, ms);
/** Both screens at one instant: how far apart is the animation, and do they agree where everybody is? */
async function compare() {
  const [a, b] = await Promise.all([probe(h), probe(g)]);
  if (!a.kind || a.kind !== b.kind || a.id !== b.id || a.phase === "link") return null;
  return { skew: Math.abs((a.t - a.at) - (b.t - b.at)), place: a.mate && b.mate && Math.abs(a.at - b.at) < 40 ? Math.max(near(a.me, b.mate), near(a.mate, b.me)) : 0, t: a.t };
}
async function measure(ms, every = 120) { const out = [], end = performance.now() + ms; while (performance.now() < end) { const c = await compare(); if (c) out.push(c); await sleep(every); } return out; }
const mid = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
/** Nobody is stuck: a key press (or the touch joystick) really moves them. */
async function walks(s, key = "ArrowDown") {
  const from = await probe(s);
  if (!s.touch) { await s.page.keyboard.down(key); await until(async () => near((await probe(s)).me, from.me) > 5, s.role + " walks again"); await s.page.keyboard.up(key); return; }
  const j = await s.page.getByLabel(T.joystick).boundingBox(), cdp = await s.ctx.newCDPSession(s.page), t = (type, dx, dy) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: j.x + j.width / 2 + dx, y: j.y + j.height / 2 + dy }] });
  const [dx, dy] = { ArrowDown: [0, 38], ArrowUp: [0, -38], ArrowLeft: [-38, 0], ArrowRight: [38, 0] }[key];
  await t("touchStart", 0, 0); await t("touchMove", dx, dy); await until(async () => near((await probe(s)).me, from.me) > 5, s.role + " walks again"); await t("touchEnd", 0, 0);
}
const KINDS = ["hug", "kiss", "flower", "laugh", "five", "comfort", "dance"];
const HOME = [[440, 470], [470, 474]];
let h, g;

try {
  await admin.connect(); await admin.query("create schema " + schema); made = true; await db.connect(); await db.query("set timezone='UTC'");
  for (const s of readFileSync("netlify/database/migrations/0000_create_world_tables.sql", "utf8").split("--> statement-breakpoint")) await db.query(s); // no migration in this release
  const look = (o, hs) => ({ skin: "#f0c39a", hair: "#3b2a2a", hairStyle: hs, outfit: o });
  await db.query("insert into players(id,role,name,invite_hash,appearance,onboarded) values(17,'host','Iheb',$1,$2,true),(29,'guest','Maram',$3,$4,true)", [hash(codes.host), look("#4f7cd9", "short"), hash(codes.guest), look("#e0709a", "long")]);
  await db.query("insert into presence(player_id,x,y,dir) values(17,440,470,'down'),(29,470,474,'down')");
  await db.query("insert into world_state(key,value) values('existing-progress','{\"tree\":3}'),('m0072:home','{\"rug\":2}')");
  await db.query("insert into journal_entries(author_id,title,body) values(29,'Kept','Kept intact')");
  await db.query("insert into interactions(kind,from_id,to_id,status) values('hug',17,29,'accepted')");
  const before = (await db.query("select key,value from world_state order by key")).rows;
  await launch();
  for (const p of ["interact", "sync"]) assert.equal((await fetch(`${base}/api/world/${p}`, { method: "POST", body: "{}" })).status, 401);
  browser = await chromium.launch({ headless: true, executablePath: process.env.SWY_CHROMIUM_PATH || undefined, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  h = await session("host", { viewport: { width: 1000, height: 640 } });
  g = await session("guest", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const bad of [{}, { action: "request", kind: "slap" }, { action: "respond", id: "1", accept: true }, { action: "stop" }]) assert.equal((await api(h, bad)).status(), 400, JSON.stringify(bad));
  pass("no session is refused, malformed requests are refused, two separate sessions are in the world");

  // --- the menu on both layouts
  for (const s of [h, g]) {
    await open(s); await sleep(400); // the sheet slides in
    const box = await s.page.getByRole("region", { name: T.react.open }).boundingBox(), view = s.page.viewportSize();
    assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height, s.role + " menu fits the screen");
    for (const [name, keys] of [[T.react.together, Object.keys(T.actions).filter((k) => [...KINDS, "hands"].includes(k)).map((k) => T.actions[k])], [T.react.alone, Object.values(T.emotes)]]) {
      const group = s.page.getByRole("group", { name, exact: true });
      for (const k of keys) { const b = await group.getByRole("button", { name: k, exact: true }).boundingBox(); assert(b.width >= 44 && b.height >= 44, `${k} is a comfortable target: ${b.width}x${b.height}`); }
    }
    await snap(s, "menu-" + s.role); await press(s, btn(s, T.react.close)); await s.page.getByRole("region", { name: T.react.open }).waitFor({ state: "hidden" });
  }
  await h.page.keyboard.press("r"); await h.page.getByRole("region", { name: T.react.open }).waitFor(); await h.page.keyboard.press("Escape"); await h.page.getByRole("region", { name: T.react.open }).waitFor({ state: "hidden" });
  pass("one menu with 8 shared and 8 solo reactions fits desktop and phone, with 44 px targets, R and Esc");

  // --- every shared reaction, asked by each of them in turn
  const skews = [], places = [];
  for (const [i, kind] of KINDS.entries()) {
    const [from, to] = i % 2 ? [g, h] : [h, g];
    await both(...HOME);
    const jumps = []; let last = null;
    await ask(from, kind); await dialog(to).waitFor();
    assert.equal((await probe(from)).phase, "free", "nothing happens before the yes");
    await answer(to);
    await playing(kind);
    const duet = (await state()).duet, id = duet.id, total = duet.endAt - duet.startAt - duet.stage.walk;
    const shot = sleep(Math.max(0, duet.startAt + duet.stage.walk + { hug: 2400, kiss: 2200, flower: 2300, laugh: 2300, five: 520, comfort: 4300, dance: 17000 }[kind] - Date.now())).then(() => Promise.all([snap(h, kind + "-desktop"), snap(g, kind + "-phone")]));
    for (const c of await measure(Math.max(900, duet.endAt - Date.now() - 500))) { skews.push(c.skew); places.push(c.place); if (last && c.t < last) jumps.push([last, c.t]); last = c.t; }
    await shot;
    assert.deepEqual(jumps, [], kind + " never starts over");
    await free(kind + " ends on both screens");
    const s = await state(); assert.equal(s.seq, id); await until(async () => (await state()).last?.outcome === "done", kind + " closed on the server");
    for (const r of ["host", "guest"]) await until(async () => (await pres(r)).pose === (kind === "comfort" ? "sit" : "none"), `${r} after ${kind}`);
    const p = [await pres("host"), await pres("guest")]; assert(Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) > 9, "standing apart");
    await walks(h); await walks(g, "ArrowUp");
    console.log(`INFO ${kind}: ${(total / 1000).toFixed(1)} s`);
  }
  console.log(`INFO animation skew between the two screens: median ${mid(skews).toFixed(0)} ms, worst ${Math.max(...skews).toFixed(0)} ms over ${skews.length} samples; largest position difference ${Math.max(...places).toFixed(1)} px`);
  assert(mid(skews) <= 60 && Math.max(...skews) <= 160, "both screens show the same moment");
  assert(Math.max(...places) < 4, "both screens agree where everybody is");
  pass("hug, kiss, flower, laugh, high five, comfort and slow dance: asked by either, only after a yes, in step, and both walk freely afterwards");

  // --- no, never mind, too late
  await both(...HOME);
  await ask(h, "kiss"); await answer(g, false); await h.page.getByText(T.actions.later).waitFor(); assert.equal((await probe(h)).phase, "free");
  await ask(h, "kiss"); await dialog(g).waitFor(); await btn(h, T.react.cancel).click(); await dialog(g).waitFor({ state: "hidden" }); await g.page.getByText(T.react.calledOff("Iheb")).waitFor();
  assert.equal((await state()).last.outcome, "cancelled");
  await ask(h, "hug"); await dialog(g).waitFor();
  await db.query("update world_state set value = jsonb_set(value,'{ask,at}',to_jsonb(((value->'ask'->>'at')::bigint - 31000))) where key='m0074:reaction'"); // half a minute passes
  await until(async () => (await state()).last.outcome === "expired", "expired"); await dialog(g).waitFor({ state: "hidden" }); await h.page.getByText(T.react.expired("Maram")).waitFor();
  assert.equal((await state()).duet, null);
  pass("declining, cancelling and an unanswered invitation all end quietly, on both screens");

  // --- at the same moment
  await Promise.all([api(h, { action: "request", kind: "hug" }), api(g, { action: "request", kind: "hug" })]).then((rs) => rs.forEach((r) => assert.equal(r.status(), 200)));
  await playing("hug"); assert.equal(await dialog(g).count() + await dialog(h).count(), 0);
  const rows = (await db.query("select count(*)::int n from interactions where status='accepted' and kind='hug'")).rows[0].n; assert.equal(rows, 1 + 1 + 1, "one line for one hug"); // the old one, the first of this run, this one
  await btn(h, T.react.stop).click(); await free("stopped");
  const rs = await Promise.all([api(h, { action: "request", kind: "hug" }), api(g, { action: "request", kind: "dance" })]);
  assert.deepEqual(rs.map((r) => r.status()).sort(), [200, 409]); const loser = await rs.find((r) => r.status() === 409).json(); assert.equal(loser.code, "reactAnswer");
  const open1 = (await state()).ask, asker = open1.by === "host" ? h : g, asked = open1.by === "host" ? g : h;
  const same = { action: "respond", id: open1.id, accept: true, cmdId: "same-tap-twice" }, twice = await Promise.all([api(asked, same), api(asked, same)]);
  assert.deepEqual(twice.map((r) => r.status()), [200, 200]); assert.equal((await api(asked, { action: "respond", id: open1.id, accept: true })).status(), 409);
  assert.equal((await api(asker, { action: "respond", id: open1.id, accept: true })).status(), 409);
  assert.equal((await state()).duet.id, open1.id); await until(async () => (await probe(h)).phase === "act", "started once"); await btn(h, T.react.stop).click(); await free("stopped again");
  pass("the same wish at the same moment starts at once; two different ones: one is asked, the other waits; double taps count once");

  // --- distance
  await both([440, 470], [560, 470]);
  await open(h); await btn(h, T.actions.hug).click({ force: true }); await h.page.getByText(T.react.walk("Maram")).first().waitFor(); assert.equal((await api(h, { action: "request", kind: "hug" })).status(), 409);
  await both(...HOME); await ask(h, "hug"); await dialog(g).waitFor();
  await h.page.keyboard.down("ArrowLeft"); await until(async () => 470 - (await pres("host")).x > 70, "walked off"); await h.page.keyboard.up("ArrowLeft");
  await answer(g); await g.page.getByText(T.err.reactFar).waitFor(); assert((await state()).ask, "the invitation is still open");
  await h.page.keyboard.down("ArrowRight"); await until(async () => 470 - (await pres("host")).x < 40, "came back"); await h.page.keyboard.up("ArrowRight");
  await answer(g); await playing("hug");
  pass("too far away is explained, and the invitation waits until they are close again");

  // --- walking off, and Stop
  await walks(h, "ArrowUp"); await free("walking off ends it for both", 3000); await until(async () => (await state()).last.outcome === "stopped", "stopped on the server");
  await both(...HOME); await ask(g, "dance"); await answer(h); await playing("dance"); await sleep(2500);
  const t0 = performance.now(); await g.page.getByRole("button", { name: T.react.stop, exact: true }).tap(); await free("stop reaches the other screen", 3000);
  console.log(`INFO stop reached both screens in ${Math.round(performance.now() - t0)} ms`); await walks(g, "ArrowDown"); await walks(h, "ArrowDown");
  pass("a fresh step or the Stop button releases both at once");

  // --- refresh, a second tab and a lost connection in the middle of a dance
  await both(...HOME); await ask(h, "dance"); await answer(g); await playing("dance"); const id = (await state()).duet.id;
  await g.page.reload(); await g.page.locator("canvas").first().waitFor();
  await until(async () => (await probe(g))?.phase === "act", "back in the dance", 9000);
  { const m = await measure(1500); assert(m.length > 3 && mid(m.map((c) => c.skew)) <= 80, "in step after a refresh"); assert.equal((await probe(h)).id, id); }
  const tab = { ...g, page: await g.ctx.newPage() }; await tab.page.goto(base + "/?hour=19&probe"); await until(async () => (await probe(tab))?.phase === "act", "a late second tab joins mid-dance", 9000);
  // A tab that has just joined needs its first clock sample; wait for that, with the same tolerance.
  await until(async () => { const [a, b] = await Promise.all([probe(h), probe(tab)]); return Math.abs((a.t - a.at) - (b.t - b.at)) <= 120; }, "the late tab shows the same beat", 4000); await tab.page.close();
  // Since M008 one tab drives a player: the first screen says so, and takes the avatar back when asked.
  await press(g, btn(g, T.away.elsewhere.action)); await g.page.getByText(T.away.elsewhere.title).waitFor({ state: "detached" });
  await free("the first dance ends by itself", 24000);
  await ask(g, "dance"); await answer(h); await playing("dance"); const next = (await state()).duet.id; assert(next > id);
  await g.ctx.setOffline(true); await sleep(5000); { const m = await measure(600); assert(m.length && mid(m.map((c) => c.skew)) <= 80, "still in step without a network"); }
  await g.ctx.setOffline(false); await until(async () => Date.now() - (await pres("guest")).updated_at.getTime() < 1000, "reconnected", 4000); await sleep(500);
  assert.equal((await probe(g)).id, next); assert.equal((await state()).duet?.id, next, "a short gap does not end it"); { const m = await measure(800); assert(m.length && mid(m.map((c) => c.skew)) <= 80, "in step after the gap"); }
  await free("the second dance ends by itself", 24000); await walks(h); await walks(g);
  pass("a refresh, a late tab and five seconds without a network all land on the right beat, without starting over");

  // --- hand in hand
  await both([199, 390], [216, 392]); await ask(g, "hands"); await answer(h); await playing("hands", "link");
  await until(async () => (await pres("guest")).pose === "link-a" && (await pres("host")).pose === "link-b", "she leads");
  await sleep(600); { const [a, b] = await Promise.all([probe(h), probe(g)]); assert(near(a.me, b.mate) < 6 && near(a.mate, b.me) < 6 && near(a.me, a.mate) < 15, "hand in hand on both screens"); }
  const y0 = (await probe(h)).me[1]; await h.page.keyboard.down("ArrowDown"); await until(async () => (await state()).duet.lead === "host" && (await probe(h)).me[1] - y0 > 20, "he takes the lead by walking"); await sleep(300); await snap(g, "hands-phone"); await snap(h, "hands-desktop"); await h.page.keyboard.up("ArrowDown");
  await until(async () => { const [a, b] = await Promise.all([probe(h), probe(g)]); return near(a.me, a.mate) < 15 && near(b.me, b.mate) < 15 && near(a.me, b.mate) < 6; }, "she comes along");
  await h.page.keyboard.down("ArrowUp"); await btn(h, T.cafe.enter, false).waitFor(); await h.page.keyboard.up("ArrowUp"); await h.page.keyboard.press("e");
  await until(async () => (await pres("host")).zone === "cafe-in" && (await pres("guest")).zone === "cafe-in", "through the café door together"); await until(async () => { const a = await probe(h), b = await probe(g); return a.phase === "link" && b.phase === "link" && a.mate && near(a.me, a.mate) < 15 && b.mate && near(b.me, b.mate) < 15; }, "still hand in hand inside"); await sleep(400); await snap(h, "hands-cafe");
  await press(g, btn(g, T.actions.release)); await free("released", 3000); await walks(h, "ArrowUp"); await walks(g, "ArrowUp");
  pass("holding hands: either one leads by walking, a door takes both through, either lets go");

  // --- a longer loss
  await ask(h, "hands"); await answer(g); await playing("hands", "link");
  await g.ctx.setOffline(true); await until(async () => (await probe(h)).phase === "free", "released after she disappears", 14000); await h.page.getByText(T.react.lost("Maram")).waitFor(); await walks(h, "ArrowUp");
  await until(async () => (await probe(g)).phase === "free", "her own screen lets go too", 14000);
  await g.ctx.setOffline(false); await until(async () => Date.now() - (await pres("guest")).updated_at.getTime() < 1200, "back online"); assert.equal((await state()).duet, null); await walks(g, "ArrowUp"); assert.equal((await probe(g)).phase, "free");
  pass("a long disconnect frees the one who stays, explains it, and the other one returns unstuck");

  // --- on my own, and the way from sad to comfort
  await both(...HOME);
  for (const [i, k] of [...Object.keys(T.emotes).filter((x) => x !== "sad"), "sad"].entries()) {
    const s = k === "sad" || i % 2 ? g : h, seen = s === h ? g : h;
    await open(s); await press(s, s.page.getByRole("group", { name: T.react.alone, exact: true }).getByRole("button", { name: T.emotes[k], exact: true }));
    await until(async () => (await pres(s.role)).emote === k, "solo " + k); assert.equal((await state()).ask, null, "no permission needed");
    await sleep(k === "sad" ? 100 : 700); if (k !== "sad") await snap(seen, "solo-" + k);
  }
  await h.page.getByText(T.react.sad("Maram", "guest")).waitFor(); await snap(h, "sad-nudge"); await btn(h, T.actions.comfort).click(); await answer(g); await playing("comfort"); await free("comfort ends"); await until(async () => (await pres("guest")).pose === "sit" && (await pres("host")).pose === "sit", "they stay sitting together");
  pass("solo reactions need no answer; a sad face offers Comfort to the other one");

  // --- on a bench
  const bench = [[393, 349], [407, 349]]; // plaza, two places side by side
  await both([bench[0][0] - 24, 372], [bench[1][0], 366]); await press(g, btn(g, T.actions.sit)); await until(async () => (await pres("guest")).pose === "sit" && (await pres("guest")).x === bench[1][0], "she sits on the bench");
  await ask(h, "comfort"); await answer(g); const c = await playing("comfort"); assert((await state()).duet.stage.seat.q === true, "she stays seated"); assert(near(c[1].me, bench[1]) < 1.5, "she did not have to get up"); await sleep(3600); await snap(h, "comfort-bench");
  await free("comfort on the bench ends"); await until(async () => (await pres("host")).pose === "sit" && Math.abs((await pres("host")).x - bench[0][0]) < 1 && Math.abs((await pres("guest")).x - bench[1][0]) < 1, "side by side on the bench");
  await ask(g, "comfort"); await answer(h); await playing("comfort"); { const { stage } = (await state()).duet; assert(stage.seat.p && stage.seat.q && stage.walk === 0, "both simply stay where they sit"); }
  await sleep(1500); await btn(h, T.react.stop).click(); await free("stopped on the bench", 3000); await sleep(700);
  for (const r of ["host", "guest"]) { const p = await pres(r); assert.equal(p.pose, "sit", r + " keeps the seat"); assert(Math.abs(p.x - bench[r === "host" ? 0 : 1][0]) < 1, r + " is in the same place"); }
  await walks(h); await walks(g);
  pass("comfort on a bench: whoever sits there stays seated, the other one joins, Stop keeps both seated, and both can get up again");

  // --- she changes her look while he is there
  await both(...HOME); await db.query("update players set appearance = appearance || '{\"outfit\":\"#52a672\",\"accessory\":\"scarf\"}' where id=29"); await sleep(1800);
  assert((await probe(h)).mate, "still visible in new clothes"); await ask(h, "five"); await answer(g); await playing("five"); await sleep(700); await snap(h, "new-look"); await free("high five in new clothes");
  pass("a new look is picked up by the walking sprite and by the reactions");

  // --- nothing else was touched
  const after = (await db.query("select key,value from world_state where key = any($1) order by key", [before.map((r) => r.key)])).rows; assert.deepEqual(after, before);
  assert.equal((await db.query("select body from journal_entries")).rows[0].body, "Kept intact");
  assert.deepEqual((await db.query("select table_name from information_schema.tables where table_schema=$1 order by 1", [schema])).rows.map((r) => r.table_name), ["interactions", "journal_entries", "messages", "players", "presence", "sessions", "world_state"]);
  assert.equal((await db.query("select count(*)::int n from interactions where status='pending'")).rows[0].n, 0); assert.equal((await db.query("select value->>'n' n from world_state where key='m0072:flowers'")).rows[0].n, "1");
  const clock = await (await h.ctx.request.get(base + "/api/world/midnight")).json(); assert.equal(clock.eventAt, Date.parse("2027-01-01T00:00:00+01:00"));
  let n = 0; const count = (r) => { if (r.url().includes("/api/")) n++; }; h.page.on("request", count); g.page.on("request", count); await sleep(24000); n = 0; await sleep(10000); console.log(`INFO ${n} API requests from both idle clients in 10 s`); assert(n <= 30, "idle request budget");
  assert.deepEqual(errors, []);
  pass("earlier rows, journal and the midnight date untouched, no new table, idle traffic unchanged, no page errors");
  console.log("ALL M007.4 REACTION CHECKS PASSED");
} catch (e) { console.error(e.stack?.split("\n").slice(0, 7).join("\n"), errors.slice(0, 5)); console.error("probes", JSON.stringify(await Promise.all([h, g].map((s) => s && probe(s).catch(() => null)))), "state", JSON.stringify(await state().catch(() => null))?.slice(0, 700)); await snap(h, "failure-host").catch(() => {}); await snap(g, "failure-guest").catch(() => {}); process.exitCode = 1; }
finally {
  await browser?.close(); await shutdown(); await db.end().catch(() => {});
  if (made) await admin.query("drop schema " + schema + " cascade"); await admin.end().catch(() => {});
}
