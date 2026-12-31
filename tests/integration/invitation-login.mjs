// Run only against an explicitly supplied disposable localhost PostgreSQL database.
// Creates its own random schema; never targets the app's DATABASE_URL.
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import net from "node:net";
import pg from "pg";

const rawURL = process.env.SWY_TEST_DATABASE_URL;
assert(rawURL, "Set SWY_TEST_DATABASE_URL to a disposable local PostgreSQL database");
const dbURL = new URL(rawURL);
assert(["localhost", "127.0.0.1", "[::1]"].includes(dbURL.hostname), "Local PostgreSQL only");
assert.equal(dbURL.pathname, "/arena_test", "Use a dedicated database named arena_test");
const schema = "invitation_test_" + randomBytes(8).toString("hex");
dbURL.searchParams.set("options", "-c search_path=" + schema);
const admin = new pg.Client({ connectionString: rawURL });
const db = new pg.Client({ connectionString: dbURL.href });
const random = () => randomBytes(24).toString("hex");
const secret = random();
const oldCodes = { host: random(), guest: random() };
const newCodes = { host: random(), guest: random() };
const existingToken = randomBytes(32).toString("hex");
const hash = (v) => createHash("sha256").update(secret + ":" + v.trim().toUpperCase()).digest("hex");
const appDir = process.cwd();
let server;
let logs = "";
let base;
const pass = (name) => console.log("PASS " + name);
const query = async (sql, args) => (await db.query(sql, args)).rows;
const tables = ["presence", "messages", "interactions", "journal_entries", "world_state"];
const profileQuery = "select id,role,name,appearance,onboarded,created_at from players order by id";
const snapshot = async () => {
  const result = { players: await query(profileQuery) };
  for (const table of tables) result[table] = await query("select * from " + table + (table === "world_state" ? " where key not like 'm008:%'" : "") + " order by 1");
  return result;
};
async function start(codes) {
  // Allocate a free local port; no public listener.
  const portProbe = net.createServer();
  portProbe.listen(0, "127.0.0.1");
  await once(portProbe, "listening");
  const port = portProbe.address().port;
  await new Promise((resolve) => portProbe.close(resolve));
  base = "http://127.0.0.1:" + port;
  logs = "";
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: appDir,
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: dbURL.href, SESSION_SECRET: secret, INVITE_CODE_HOST: codes.host,
      INVITE_CODE_GUEST: codes.guest, PLAYER_HOST_NAME: "Do not overwrite host",
      PLAYER_GUEST_NAME: "Do not overwrite guest", COOKIE_SECURE: "false" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (chunk) => { logs += String(chunk); });
  server.stderr.on("data", (chunk) => { logs += String(chunk); });
  for (let i = 0; i < 150; i++) {
    if (server.exitCode !== null) break;
    try { if ((await fetch(base + "/api/health")).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("Local Next.js server did not become healthy");
}
async function stop() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const done = once(server, "exit");
    server.kill("SIGTERM");
    await done;
  }
  server = undefined;
}
function checkLogPrivacy(expected) {
  for (const value of [secret, ...Object.values(oldCodes), ...Object.values(newCodes), existingToken,
    ...Object.values(oldCodes).map(hash), ...Object.values(newCodes).map(hash), hash(existingToken)]) {
    assert(!logs.toUpperCase().includes(value.toUpperCase()), "Secret or hash in runtime log");
  }
  for (const token of expected) assert(logs.includes(token), "Expected redacted diagnostic missing: " + token);
}
async function request(path, { code, cookie, method = "GET", data, ip } = {}) {
  return fetch(base + path, { method, headers: {
    ...(cookie ? { cookie } : {}),
    ...(ip ? { "x-forwarded-for": ip } : {}),
    ...(method === "POST" ? { "content-type": "application/json" } : {}),
  }, ...(method === "POST" ? { body: JSON.stringify(data ?? { code }) } : {}) });
}
async function login(code, expectedId, role) {
  const response = await request("/api/auth/login", { code, method: "POST" });
  assert.equal(response.status, 200, role + " login status");
  const set = response.headers.get("set-cookie");
  assert(set?.includes("HttpOnly") && set.includes("SameSite=lax"), "Session cookie protections");
  const cookie = set.split(";")[0];
  const me = await request("/api/me", { cookie });
  assert.equal(me.status, 200);
  const info = await me.json();
  assert.equal(info.me.id, expectedId);
  assert.equal(info.me.role, role);
  assert(!("inviteHash" in info.me) && !("invite_hash" in info.me));
  return cookie;
}
let created = false;
try {
  await admin.connect();
  await admin.query("create schema " + schema);
  created = true;
  await db.connect();
  await db.query(`
    create table players (id serial primary key, role text not null unique, name text not null,
      invite_hash text not null, appearance jsonb not null, onboarded boolean not null default false,
      created_at timestamp not null default now());
    create table sessions (id serial primary key, token_hash text not null unique, player_id integer not null,
      expires_at timestamp not null, created_at timestamp not null default now());
    create table presence (player_id integer primary key, x double precision not null, y double precision not null,
      dir text not null default 'down', moving boolean not null default false, pose text not null default 'none',
      zone text not null default 'arrival', emote text, emote_at timestamp, updated_at timestamp not null default now());
    create table messages (id serial primary key, player_id integer not null, text text not null, created_at timestamp not null default now());
    create table interactions (id serial primary key, kind text not null, from_id integer not null, to_id integer not null,
      status text not null default 'pending', anchor_x double precision, anchor_y double precision,
      created_at timestamp not null default now(), resolved_at timestamp);
    create table journal_entries (id serial primary key, author_id integer not null, title text not null, body text not null,
      created_at timestamp not null default now());
    create table world_state (key text primary key, value jsonb not null, updated_at timestamp not null default now());
  `);
  await query("insert into players(id,role,name,invite_hash,appearance,onboarded) values (17,'host','Saved Host',$1,$2,true),(29,'guest','Saved Guest',$3,$4,true)",
    [hash(oldCodes.host), { skin:"#ab9876",hair:"#123456",hairStyle:"short",outfit:"#778899" },
     hash(oldCodes.guest), { skin:"#abcdef",hair:"#543210",hairStyle:"bun",outfit:"#998877" }]);
  await query("insert into presence(player_id,x,y,dir,pose,zone) values (17,456,789,'left','sit','garden'),(29,321,654,'up','none','arrival')");
  await query("insert into messages(player_id,text) values (17,'saved chat host'),(29,'saved chat guest')");
  await query("insert into journal_entries(author_id,title,body) values (17,'Old entry','First memory'),(29,'Another entry','Second memory')");
  await query("insert into interactions(kind,from_id,to_id,status,anchor_x,anchor_y) values ('hug',17,29,'accepted',456,789)");
  await query("insert into world_state(key,value) values ('progress','{\"tree\":3,\"unlocked\":true}')");
  await query("insert into sessions(token_hash,player_id,expires_at) values ($1,17,now() + interval '1 day')", [hash(existingToken)]);
  const original = await snapshot();
  const oldSessions = await query("select * from sessions order by id");

  // Missing or duplicate config must fail before any existing rows are changed.
  const originalHashes = await query("select role,invite_hash from players order by role");
  await start({ host: newCodes.host, guest: newCodes.host });
  const unavailable = await request("/api/auth/login", { code: newCodes.host, method: "POST" });
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await query("select role,invite_hash from players order by role"), originalHashes);
  assert.deepEqual(await snapshot(), original);
  assert.deepEqual(await query("select * from sessions order by id"), oldSessions);
  checkLogPrivacy(["distinct: false", "reconciliation failed"]);
  pass("duplicate configuration fails closed; no data or hash changes");
  await stop();

  // Simulate a mid-transaction error after the host update. Both hashes must roll back.
  await query(`create function block_guest_invite_update() returns trigger language plpgsql as $$
    begin
      if new.role = 'guest' and new.invite_hash <> old.invite_hash then
        raise exception 'synthetic update failure';
      end if;
      return new;
    end; $$`);
  await query("create trigger block_guest_update before update on players for each row execute function block_guest_invite_update()");
  await start(newCodes);
  assert.equal((await request("/api/auth/login", { code: newCodes.host, method: "POST" })).status, 503);
  assert.deepEqual(await query("select role,invite_hash from players order by role"), originalHashes);
  assert.deepEqual(await snapshot(), original);
  checkLogPrivacy(["reconciliation failed"]);
  pass("database failure on second role rolls back the first hash update");
  await stop();
  await query("drop trigger block_guest_update on players");
  await query("drop function block_guest_invite_update()");

  // Launch with new runtime settings against the already-populated database.
  await start(newCodes);
  // M008: an anonymous page view does no database work; rotation is applied by the first sign-in attempt.
  assert.equal((await request("/")).status, 200);
  assert.deepEqual(await query("select role,invite_hash from players order by role"), originalHashes);
  assert.equal((await request("/api/auth/login", { code: random(), method: "POST", ip: "192.0.2.77" })).status, 401);
  assert.deepEqual(await query("select role,invite_hash from players order by role"), [
    { role:"guest", invite_hash:hash(newCodes.guest) }, { role:"host", invite_hash:hash(newCodes.host) },
  ]);
  assert.deepEqual(await snapshot(), original);
  assert.deepEqual(await query("select * from sessions order by id"), oldSessions);
  checkLogPrivacy(["configured: true", "distinct: true", "host: 'rotated'", "guest: 'rotated'"]);
  pass("both stale hashes rotated by role; all seven tables preserve preexisting data (except invite_hash)");
  const oldSessionResponse = await request("/api/me", { cookie: "swy_session=" + existingToken });
  assert.equal(oldSessionResponse.status, 200);
  assert.equal((await oldSessionResponse.json()).me.id, 17);
  pass("preexisting session still authenticates with unchanged SESSION_SECRET");
  const hostCookie = await login(" " + newCodes.host.toUpperCase() + " ", 17, "host");
  const guestCookie = await login(newCodes.guest, 29, "guest");
  assert.notEqual(hostCookie, guestCookie);
  pass("host and guest log in separately with correct IDs and distinct protected cookies");
  for (const [cookie, expected] of [[hostCookie, true], [guestCookie, false]]) {
    const journal = await request("/api/journal", { cookie });
    assert.equal(journal.status, 200);
    const body = await journal.json();
    assert.equal(body.entries.length, 2);
    assert.equal(body.entries.find((e) => e.title === "Old entry").mine, expected);
  }
  pass("both sessions can read saved journal with correct authorship");
  for (const code of [oldCodes.host, oldCodes.guest, random()]) {
    const r = await request("/api/auth/login", { code, method: "POST" });
    assert.equal(r.status, 401);
    assert.equal(r.headers.get("set-cookie"), null);
  }
  assert.equal((await request("/api/me")).status, 401);
  pass("both old invitations and invalid code rejected; no session; unauthenticated profile rejected");
  assert.deepEqual(await snapshot(), original);
  assert.deepEqual(await query("select * from sessions where id=$1",[oldSessions[0].id]), oldSessions);
  pass("profiles, positions, chat, interactions, journal, world state and existing session unchanged after login tests");
  // Verify unchanged configuration causes no writes to player rows (including MVCC version).
  const versions = await query("select role, xmin::text from players order by role");
  await stop();
  await start(newCodes);
  assert.equal((await request("/api/auth/login", { code: random(), method: "POST", ip: "192.0.2.78" })).status, 401);
  assert.deepEqual(await query("select role, xmin::text from players order by role"), versions);
  checkLogPrivacy(["host: 'matched'", "guest: 'matched'"]);
  pass("restart with same configuration is idempotent and logs only safe status");
  for (let i = 0; i < 8; i++) {
    assert.equal((await request("/api/auth/login", { code: random(), method: "POST", ip: "192.0.2.10" })).status, 401);
  }
  assert.equal((await request("/api/auth/login", { code: newCodes.host, method: "POST", ip: "192.0.2.10" })).status, 429);
  pass("eight-failure rate limit retained (ninth attempt returns 429)");
  await stop();
  console.log("ALL INVITATION HTTP INTEGRATION CHECKS PASSED");
} finally {
  await stop();
  await db.end().catch(() => {});
  // Drop ONLY the random schema created inside this disposable local test database.
  if (created) await admin.query("drop schema " + schema + " cascade");
  await admin.end().catch(() => {});
}
