import { describe, expect, it } from "vitest";
import { applyCinema, emptyCinema, INTRO_MS, WATCH_SYNC_MS, type CinemaView } from "@/lib/cinema";
import { ClockEstimator, clockText, newMemory, phaseAt, planSync, screenBox, targetAt, TUNING, type Snapshot } from "@/lib/cinema-sync";
import { syncDelay } from "@/game/net";
import { blocked, pathToSeat, ROOMS, roomSpawn, type Point } from "@/game/rooms";

const snap = (p: Partial<Snapshot> = {}): Snapshot => ({ time: 10, duration: 120, paused: false, buffering: false, ended: false, rate: 1, ...p });
const T0 = 1_800_000_000_000;
const view = () => {
  const a = applyCinema(emptyCinema(), { cmd: { type: "select", filmId: "reel" }, cmdId: "aaaaaaaa-1", baseRev: 0 }, { role: "host", now: T0 });
  const b = applyCinema(a.state, { cmd: { type: "start", filmId: "reel" }, cmdId: "aaaaaaaa-2", baseRev: 1 }, { role: "host", now: T0 });
  return b.state as CinemaView;
};

describe("following the shared timeline", () => {
  it("knows the phase and waits until the agreed start instant", () => {
    const v = view();
    expect(phaseAt(null, T0)).toBe("lobby");
    expect(phaseAt(v, T0 + INTRO_MS - 1)).toBe("intro");
    expect(phaseAt(v, T0 + INTRO_MS)).toBe("playing");
    expect(phaseAt({ ...v, playing: false }, T0 + INTRO_MS)).toBe("paused");
    expect(targetAt(v, T0 + 100)).toEqual({ playing: false, position: 0 });
    expect(targetAt(v, T0 + INTRO_MS + 2500)).toEqual({ playing: true, position: 2.5 });
  });
  it("starts a paused player where the shared film is", () => {
    expect(planSync(snap({ paused: true, time: 0 }), { playing: true, position: 42 }, newMemory(), 1000, TUNING.file)).toEqual({ seek: 42, play: true });
    expect(planSync(snap({ paused: true, time: 42 }), { playing: true, position: 42.1 }, newMemory(), 1000, TUNING.file)).toEqual({ play: true });
  });
  it("pauses and lines up when the shared film is paused, without seeking again and again", () => {
    const m = newMemory();
    expect(planSync(snap({ time: 30 }), { playing: false, position: 25 }, m, 1000, TUNING.file)).toEqual({ pause: true, seek: 25 });
    expect(planSync(snap({ time: 30, paused: true }), { playing: false, position: 25 }, m, 1200, TUNING.file)).toEqual({});
    expect(planSync(snap({ time: 25.1, paused: true }), { playing: false, position: 25 }, m, 9000, TUNING.file)).toEqual({});
  });
  it("nudges small drift by 5 %, then returns to normal speed", () => {
    const m = newMemory(), t = { playing: true, position: 20 };
    expect(planSync(snap({ time: 20.4 }), t, m, 0, TUNING.file)).toEqual({ rate: 0.95 });
    expect(planSync(snap({ time: 19.6 }), t, m, 0, TUNING.file)).toEqual({ rate: 1.05 });
    expect(planSync(snap({ time: 20.08, rate: 0.95 }), t, m, 0, TUNING.file)).toEqual({}); // keeps going until settled
    expect(planSync(snap({ time: 20.02, rate: 0.95 }), t, m, 0, TUNING.file)).toEqual({ rate: 1 });
    expect(planSync(snap({ time: 20.4 }), t, m, 0, TUNING.youtube)).toEqual({}); // no fine speeds there
  });
  it("seeks once for large drift and backs off a struggling connection", () => {
    const m = newMemory(), t = { playing: true, position: 50 };
    expect(planSync(snap({ time: 45 }), t, m, 0, TUNING.file)).toEqual({ seek: 50.15 });
    expect(planSync(snap({ time: 45 }), t, m, 1000, TUNING.file)).toEqual({});
    for (const at of [3000, 6000, 9000]) expect(planSync(snap({ time: 45 }), t, m, at, TUNING.file).seek).toBeDefined();
    expect(planSync(snap({ time: 45 }), t, m, 12_000, TUNING.file)).toEqual({});
    expect(planSync(snap({ time: 45 }), t, m, 20_000, TUNING.file).seek).toBeDefined();
  });
  it("settles a lag YouTube cannot nudge away, once it plays steadily, and only twice", () => {
    const m = newMemory(), lag = (at: number) => planSync(snap({ time: 49.3 }), { playing: true, position: 50 }, m, at, TUNING.youtube);
    expect(lag(0)).toEqual({});
    expect(lag(3900)).toEqual({});
    expect(lag(4000)).toEqual({ seek: 50.3 });
    expect([lag(5000), lag(9000)]).toEqual([{}, {}]); // steady again only after the next 4 s
    expect(lag(13_000)).toEqual({ seek: 50.3 });
    for (const at of [18_000, 30_000, 60_000]) expect(lag(at)).toEqual({});
  });
  it("never fights buffering and lets the ending finish", () => {
    expect(planSync(snap({ time: 5, buffering: true }), { playing: true, position: 50 }, newMemory(), 0, TUNING.file)).toEqual({});
    expect(planSync(snap({ time: 119, duration: 120 }), { playing: true, position: 500 }, newMemory(), 0, TUNING.file)).toEqual({});
    expect(planSync(snap({ time: 120, ended: true, paused: true }), { playing: true, position: 500 }, newMemory(), 0, TUNING.file)).toEqual({});
    // a seek back after the end restarts it
    expect(planSync(snap({ time: 120, ended: true, paused: true }), { playing: true, position: 3 }, newMemory(), 0, TUNING.file)).toEqual({ seek: 3, play: true });
  });
});

/** A crude player: advances while playing, honours speed, and takes a moment after a seek. */
function simulate(startAt: number, offset: number, seconds: number, stall: (ms: number) => boolean = () => false, started = false) {
  let time = offset, rate = 1, paused = !started, buffering = 0, seeks = 0;
  const m = newMemory();
  for (let ms = 0; ms < seconds * 1000; ms += 200) {
    const target = { playing: true, position: startAt + ms / 1000 };
    const plan = planSync({ time, duration: 600, paused, buffering: buffering > 0, ended: false, rate }, target, m, ms, TUNING.file);
    if (plan.seek !== undefined) { time = plan.seek; buffering = 200; seeks++; }
    if (plan.rate !== undefined) rate = plan.rate;
    if (plan.play) paused = false;
    if (plan.pause) paused = true;
    if (buffering > 0) buffering -= 200;
    else if (!paused && !stall(ms)) time += 0.2 * rate;
  }
  return { drift: time - (startAt + seconds - 0.2), seeks };
}

describe("no constant seeking", () => {
  it("converges from a late start with a single seek", () => {
    const r = simulate(30, 0, 20);
    expect(Math.abs(r.drift)).toBeLessThan(0.3);
    expect(r.seeks).toBeLessThanOrEqual(1);
  });
  it("absorbs a half-second offset while playing without seeking at all", () => {
    const r = simulate(30, 29.5, 20, () => false, true);
    expect(Math.abs(r.drift)).toBeLessThan(0.3);
    expect(r.seeks).toBe(0);
  });
  it("keeps corrections rare on a connection that stalls every few seconds", () => {
    const r = simulate(30, 30, 60, (ms) => ms % 8000 < 1600);
    expect(r.seeks).toBeLessThanOrEqual(8);
  });
});

describe("server clock estimate", () => {
  it("is null until measured, then trusts the quickest round trip", () => {
    const c = new ClockEstimator();
    expect(c.now(0)).toBeNull();
    // server is 1,000,000 ms ahead; 100 ms each way, 20 ms of server work
    c.add(0, 1_000_100, 1_000_120, 220);
    expect(c.now(500)).toBe(1_000_500);
    // a slow, lopsided sample does not move the estimate
    c.add(1000, 1_002_600, 1_002_620, 2700);
    expect(c.now(3000)).toBe(1_003_000);
    c.add(Number.NaN, 1, 2, 3);
    expect(c.now(3000)).toBe(1_003_000);
  });
});

describe("video placement", () => {
  const screen = { x: 200, y: 50, w: 576, h: 324 }, desk = { w: 1100, h: 720 };
  it("sits exactly on the in-world screen when there is room", () => {
    expect(screenBox(screen, desk, 600, false)).toEqual(screen);
  });
  it("shrinks rather than slide under the controls", () => {
    const b = screenBox(screen, desk, 300, false)!;
    expect(b.y + b.h).toBeLessThanOrEqual(294);
    expect(b.w / b.h).toBeCloseTo(16 / 9, 1);
  });
  it("expands to the free space above the controls, keeping 16:9", () => {
    const b = screenBox(screen, desk, 560, true)!;
    expect(b.y).toBeGreaterThanOrEqual(52);
    expect(b.y + b.h).toBeLessThanOrEqual(554);
    expect(b.w).toBeGreaterThan(screen.w);
    expect(b.w / b.h).toBeCloseTo(16 / 9, 1);
    expect(screenBox(null, { w: 390, h: 844 }, 500, true)!.w).toBe(382);
  });
  it("stays on a narrow phone and keeps YouTube at least 200 px tall", () => {
    const narrow = screenBox({ x: -12, y: 64, w: 384, h: 216 }, { w: 360, h: 740 }, 520, false, 200)!;
    expect(narrow.x).toBeGreaterThanOrEqual(0);
    expect(narrow.x + narrow.w).toBeLessThanOrEqual(360);
    expect(narrow.h).toBeGreaterThanOrEqual(200);
    expect(screenBox(null, desk, 600, false)).toBeNull();
  });
  it("prints film time", () => {
    expect([clockText(0), clockText(75.9), clockText(3661), clockText(-3), clockText(Number.NaN)]).toEqual(["0:00", "1:15", "1:01:01", "0:00", "0:00"]);
  });
});

describe("pace in front of the screen", () => {
  it("asks often enough for a partner's pause to arrive quickly, without busy polling", () => {
    const calm = { moving: false, partnerOnline: true, hidden: false, quietMs: 60_000 };
    expect(syncDelay({ ...calm, watching: true })).toBe(WATCH_SYNC_MS);
    expect(syncDelay({ ...calm, quietMs: 0, watching: true })).toBe(350);
    expect(syncDelay({ ...calm, partnerOnline: false, watching: true })).toBe(WATCH_SYNC_MS);
    expect(syncDelay({ ...calm, hidden: true, watching: true })).toBe(3000);
    expect(syncDelay(calm)).toBe(3000); // M008: idle together settles to 3 s
  });
});

describe("walking to your seat", () => {
  const room = ROOMS["cinema-in"];
  // sampled far finer than a walking step, exactly as the server would judge each position
  const clearLine = (a: Point, b: Point) => Array.from({ length: 400 }, (_, i) => ({ x: a.x + ((b.x - a.x) * (i + 1)) / 400, y: a.y + ((b.y - a.y) * (i + 1)) / 400 })).every((p) => !blocked(p));
  it("finds a clear path to every seat from the door, the popcorn, the films and the front", () => {
    const from: Point[] = [roomSpawn(room, "host"), roomSpawn(room, "guest"), { x: room.x + 260, y: 186 }, { x: room.x + 56, y: 180 }, { x: room.x + 60, y: 156 }, { x: room.x + 250, y: 157 }, { x: room.x + 160, y: 230 }];
    for (const seat of room.seats) for (const p of from) {
      const path = pathToSeat(p, seat);
      expect(path, `${seat.id} from ${p.x},${p.y}`).not.toBeNull();
      expect(path![path!.length - 1]).toEqual(seat.stand);
      expect(path!.every((q, i) => clearLine(i ? path![i - 1] : p, q))).toBe(true);
    }
  });
});
