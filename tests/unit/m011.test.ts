import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyBookshop, applyBookshopOnce, emptyBookshop, tickBookshop } from "@/lib/bookshop";
import { countdownText, estimatedNow, MIDNIGHT_AT, remainingSeconds, revealPhase, skyReached } from "@/lib/midnight";
import { RELEASE } from "@/manual/release";
import { galleryUnlocked, midnightState } from "@/lib/midnight-server";
import { CONFIRM_TIMEOUT_MS, confirmDelay, Confirmer } from "@/m011/confirm";
import { ageEventIn, AWAKE_BEFORE_MS, eventAlarm, laggingSample } from "@/m011/event";
import { atCounter } from "@/m011/register";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const live = (serverNow: number) => ({ serverNow, eventAt: MIDNIGHT_AT, realAt: MIDNIGHT_AT, mode: "live" as const, lit: { host: false, guest: false } });

describe("release timing table", () => {
  afterEach(() => vi.useRealTimers());
  const req = new Request("https://example.com/api/world/midnight");
  const table: [string, number, boolean][] = [
    ["T-24h", -DAY, false], ["T-30m", -30 * MIN, false], ["T-10m", -10 * MIN, false], ["T-60s", -MIN, false],
    ["T-2.5s", -2500, false], ["T-1ms", -1, false], ["T", 0, true], ["T+1ms", 1, true], ["T+1.5s", 1500, true],
    ["T+16s", 16_000, true], ["T+1m", MIN, true], ["T+1h", HOUR, true], ["T+1d", DAY, true],
  ];
  it.each(table)("%s: server gate open = %s", (_label, offset, open) => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT_AT + offset);
    expect(galleryUnlocked(req)).toBe(false);
    expect(midnightState(req, []).eventAt).toBeNull();
    const rows = [{key: RELEASE, value: MIDNIGHT_AT}];
    expect(galleryUnlocked(req,rows)).toBe(open);
    const s = midnightState(req, rows);
    expect(s.serverNow >= s.eventAt!).toBe(open);
    // The pill reads 00:00 only once the target has really passed.
    expect(remainingSeconds(MIDNIGHT_AT, s.serverNow) === 0).toBe(open);
    expect(revealPhase(offset)).toBe(offset < 0 ? "waiting" : offset < 1500 ? "quiet" : offset < 16_000 ? "fireworks" : "memory");
  });
  it("is Tunis midnight whatever the device zone or date says", () => {
    expect(new Date(MIDNIGHT_AT).toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Tunis", dateStyle: "short", timeStyle: "medium" }).format(MIDNIGHT_AT)).toBe("01/01/2027, 00:00:00");
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT_AT + DAY); // a phone a day ahead
    // The screen's estimate only uses the server sample and a monotonic clock.
    expect(estimatedNow({ serverNow: MIDNIGHT_AT - HOUR, receivedAt: 10 }, 1010)).toBe(MIDNIGHT_AT - HOUR + 1000);
    expect(countdownText(3599)).toBe("00:59:59");
  });
  it("lets the offline sky open a second late, never early", () => {
    const s = { serverNow: MIDNIGHT_AT - 5000, eventAt: MIDNIGHT_AT };
    expect(skyReached(s, MIDNIGHT_AT)).toBe(false);
    expect(skyReached(s, MIDNIGHT_AT + 999)).toBe(false);
    expect(skyReached(s, MIDNIGHT_AT + 1000)).toBe(true);
  });
});

describe("urgent confirmation", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] }));
  afterEach(() => vi.useRealTimers());
  function rig(latency: number, status = 200) {
    const log = { calls: 0, open: 0, most: 0, accepted: 0, hidden: false };
    const c = new Confirmer({
      request: (signal) => new Promise((resolve, reject) => {
        log.calls++; log.most = Math.max(log.most, ++log.open);
        const t = setTimeout(() => { log.open--; resolve({ status, state: status === 200 ? live(MIDNIGHT_AT - 1) : undefined }); }, latency);
        signal.addEventListener("abort", () => { clearTimeout(t); log.open--; reject(new Error("aborted")); });
      }),
      accept: () => { log.accepted++; },
      now: () => performance.now(),
      hidden: () => log.hidden,
    });
    return { c, log };
  }
  it.each([150, 500, 2000, 5000])("never overlaps at %ims latency", async (latency) => {
    const { c, log } = rig(latency);
    c.urge(true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(log.most).toBe(1);
    expect(log.accepted).toBeGreaterThan(0);
    c.dispose();
  });
  it("times out a hung request and keeps trying, more slowly", async () => {
    const { c, log } = rig(10 * MIN);
    c.urge(true);
    await vi.advanceTimersByTimeAsync(CONFIRM_TIMEOUT_MS + 600);
    expect(log.calls).toBe(2);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(log.most).toBe(1);
    expect(log.calls).toBeLessThan(45);
    c.dispose();
  });
  it("backs off under 5xx without a retry storm", async () => {
    const { c, log } = rig(100, 500);
    c.urge(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(log.calls).toBeLessThanOrEqual(10);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(log.calls).toBeLessThan(100);
    c.dispose();
  });
  it.each([8_000, 30_000])("recovers at once after a %ims interruption", async (gap) => {
    const { c, log } = rig(100, 500);
    c.urge(true);
    await vi.advanceTimersByTimeAsync(gap);
    const before = log.calls;
    c.reconcile();
    expect(log.calls).toBe(before + 1);
    c.dispose();
  });
  it("stops on confirmation, on dispose, on 401 and while hidden", async () => {
    const a = rig(100);
    a.c.urge(true); await vi.advanceTimersByTimeAsync(2000);
    a.c.urge(false); await vi.advanceTimersByTimeAsync(200);
    const stopped = a.log.calls;
    await vi.advanceTimersByTimeAsync(MIN);
    expect(a.log.calls).toBe(stopped);
    a.c.dispose(); a.c.reconcile(true);
    expect(a.log.calls).toBe(stopped);

    const b = rig(100, 401);
    b.c.urge(true); await vi.advanceTimersByTimeAsync(MIN);
    expect(b.log.calls).toBe(1);

    const h = rig(100);
    h.c.urge(true); h.log.hidden = true;
    await vi.advanceTimersByTimeAsync(MIN);
    expect(h.log.calls).toBe(1);
    h.log.hidden = false; h.c.reconcile();
    expect(h.log.calls).toBe(2);
    h.c.dispose();
  });
  it("replaces a stale request on recovery and ignores its late answer", async () => {
    const { c, log } = rig(20_000);
    c.urge(true);
    await vi.advanceTimersByTimeAsync(3000);
    c.reconcile();
    expect([log.calls, log.open]).toEqual([2, 1]);
    c.dispose();
    expect(log.open).toBe(0);
  });
  it("is quick around zero and calm later", () => {
    expect([0, 20_000, 2 * MIN, HOUR].map((t) => confirmDelay(t, 0))).toEqual([500, 2000, 5000, 15000]);
    expect(confirmDelay(0, 20)).toBe(8000);
  });
});

describe("stale samples", () => {
  const prev = { ...live(MIDNIGHT_AT - 20_000), receivedAt: 0 };
  it("rejects a delayed answer but always takes the first confirmation", () => {
    expect(laggingSample(prev, live(MIDNIGHT_AT - 19_000), 6000)).toBe(true);
    expect(laggingSample(prev, live(MIDNIGHT_AT - 14_100), 6000)).toBe(false);
    expect(laggingSample(prev, live(MIDNIGHT_AT), 40_000)).toBe(false);
    expect(laggingSample(null, live(0), 0)).toBe(false);
  });
});

describe("waking an idle screen for midnight", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] }));
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it("arms only before the window", () => {
    expect(eventAlarm(null, () => {})).toBeUndefined();
    expect(eventAlarm(AWAKE_BEFORE_MS, () => {})).toBeUndefined();
    expect(eventAlarm(-DAY, () => {})).toBeUndefined();
    expect(ageEventIn(HOUR, 1000, 61_000)).toBe(HOUR - MIN);
  });
  it("survives waits longer than one timer can hold", async () => {
    const wake = vi.fn();
    eventAlarm(40 * DAY, wake);
    await vi.advanceTimersByTimeAsync(39 * DAY);
    expect(wake).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(DAY);
    expect(wake).toHaveBeenCalledOnce();
  });
  async function idleRun(hidden: boolean) {
    const doc = { hidden: false, addEventListener() {}, removeEventListener() {} };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
    const START = performance.now(), EVENT = 50 * MIN;
    const log = { calls: 0, statuses: [] as string[] };
    vi.stubGlobal("fetch", async () => { log.calls++; return Response.json({ t: 0, partner: null, messages: [], rev: 0, midnight: { serverNow: performance.now() - START, eventAt: EVENT, realAt: EVENT, mode: "live", lit: {} } }); });
    const { NetClient } = await import("@/game/net");
    const stub = { apply: () => false, view: null, clock: { add() {} }, duet: null };
    const bridge = { local: { x: 0, y: 0, moving: false, zone: "hill" }, partner: null, cinema: stub, reaction: stub, bookshop: stub, onMidnight() {}, syncClock() {}, setWorld() {}, worldRev: 0 };
    const net = new NetClient(bridge as never, { onStatus: (s) => log.statuses.push(s), onMessages() {}, onUnauthorized() {} });
    net.start();
    await vi.advanceTimersByTimeAsync(11 * MIN);
    const paused = log.calls;
    await vi.advanceTimersByTimeAsync(8 * MIN);
    expect(log.calls).toBe(paused); // still resting at T-31m
    doc.hidden = hidden;
    await vi.advanceTimersByTimeAsync(3 * MIN);
    const woke = log.calls - paused;
    net.stop();
    return { woke, statuses: log.statuses };
  }
  it("resumes the sync when the window opens", async () => {
    const r = await idleRun(false);
    expect(r.woke).toBeGreaterThan(10);
    expect(r.statuses).toContain("paused");
    expect(r.statuses.at(-1)).toBe("online");
  });
});

const NOW = 1_800_000_000_000;
function readyToServe() {
  const s = emptyBookshop(NOW);
  for (let t = 0; t <= 30_000; t += 250) tickBookshop(s, NOW + t);
  const c = s.customers[0], now = NOW + 30_000;
  s.hands.guest = { items: [...c.items], wrapped: c.wantWrap, bow: c.bow };
  expect(applyBookshop(s, { type: "serve", customerId: c.id }, { role: "guest", now }).ok).toBe(true);
  return { s, c, now, arrives: c.path[c.path.length - 1].at };
}

describe("register", () => {
  it("opens only when the customer arrives", () => {
    const { s, c, now, arrives } = readyToServe();
    expect(arrives - now).toBeGreaterThan(500);
    const cmd = { type: "checkout" as const, customerId: c.id, given: c.paid - c.total };
    expect(applyBookshop(s, cmd, { role: "host", now })).toEqual({ ok: false, error: "walking" });
    expect([s.served, s.cash]).toEqual([0, emptyBookshop(NOW).cash]);
    expect(applyBookshop(s, cmd, { role: "host", now: arrives }).ok).toBe(true);
    expect(s.served).toBe(1);
  });
  it("never traps a customer after a long disconnect or an empty path", () => {
    const { c, arrives } = readyToServe();
    expect(atCounter(c, arrives + DAY)).toBe(true);
    expect(atCounter({ path: [], phaseAt: NOW }, NOW)).toBe(true);
  });
  it("counts one sale for two cashiers and one for a re-delivered press", () => {
    const { s, c, arrives } = readyToServe();
    const cmd = { type: "checkout" as const, customerId: c.id, given: 0 };
    expect(applyBookshopOnce(s, cmd, "a", { role: "host", now: arrives }).ok).toBe(true);
    const cash = s.cash;
    expect(applyBookshopOnce(s, cmd, "b", { role: "guest", now: arrives })).toEqual({ ok: false, error: "missing" });
    expect(applyBookshopOnce(s, cmd, "a", { role: "host", now: arrives + 9000 })).toEqual({ ok: true, event: "duplicate" });
    expect([s.served, s.cash]).toEqual([1, cash]);
  });
});

describe("post-restore hooks (scripts/apply-m011.mjs)", () => {
  const files = ["src/components/Midnight.tsx", "src/game/net.ts", "src/lib/bookshop.ts", "src/components/Bookshop.tsx", "src/app/api/world/memories/route.ts", "src/components/Memories.tsx"];
  function copy() {
    const dir = mkdtempSync(join(tmpdir(), "m011-"));
    for (const f of files) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), readFileSync(f)); }
    return dir;
  }
  const run = (dir: string) => spawnSync(process.execPath, ["scripts/apply-m011.mjs"], { env: { ...process.env, SWY_M011_ROOT: dir }, encoding: "utf8" });
  it("is a no-op on committed sources", () => {
    const out = execFileSync(process.execPath, ["scripts/apply-m011.mjs"], { env: { ...process.env, SWY_M011_ROOT: copy() }, encoding: "utf8" });
    expect(out).toContain("already connected");
  });
  it("stops the build and writes nothing when a restored file no longer matches", () => {
    const dir = copy();
    writeFileSync(join(dir, "src/game/net.ts"), "export {};\n");
    const midnight = "// restored version without any anchor\n";
    writeFileSync(join(dir, "src/components/Midnight.tsx"), midnight);
    const r = run(dir);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("Nothing was changed");
    expect(readFileSync(join(dir, "src/components/Midnight.tsx"), "utf8")).toBe(midnight);
  });
});
