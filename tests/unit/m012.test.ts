import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { blocked } from "@/game/rooms";
import { m012 } from "@/m012/link";
import { checkPhoto, jpegSize, PHOTO_CHARS } from "@/m012/photo-rules";
import { privateLines } from "@/m012/server";
import { apply, AWAY_MS, emptyLive, FLOWER, FLOWER_COOLDOWN, HOME_TABLE, observe, readLive, studying, type Cmd, type Ctx, type Evidence, type Live, type Place } from "@/m012/state";

const T0 = Date.UTC(2027, 0, 2, 10);
const at = (zone: string, x = 0, y = 0, online = true): Place => ({ zone, x, y, online });
const ctx = (over: Partial<Ctx> = {}): Ctx => ({ now: T0, me: at("cafe-in"), partner: at("cafe-in"), eligible: true, ...over });
function run(s: Live, cmd: Cmd, role: "host" | "guest", c = ctx()) {
  const out = apply(s, cmd, role, c);
  if (!out.ok) throw new Error(out.code);
  return out;
}
const gift = (id: string, kind: "coffee" | "pizza" | "note" = "coffee"): Cmd => ({ type: "gift", id, kind, noted: kind === "note" });

describe("gifts", () => {
  it("applies one preparation once, however often it is delivered", () => {
    const a = run(emptyLive(T0), gift("gift-000001"), "host");
    const b = run(a.state, gift("gift-000001"), "host");
    expect(b.event).toBe("duplicate");
    expect(b.state.gifts).toHaveLength(1);
    expect(b.state.rev).toBe(a.state.rev);
  });
  it("waits for an offline partner and is collected exactly once, only by them", () => {
    let s = run(emptyLive(T0), gift("gift-000001"), "host", ctx({ partner: at("", 0, 0, false) })).state;
    expect(s.gifts[0].together).toBe(false);
    s = readLive(JSON.parse(JSON.stringify(s)), T0 + 1); // survives storage
    const home = ctx({ now: T0 + 9e6, me: at("home-in") });
    expect(apply(s, { type: "collect", id: "gift-000001" }, "host", home)).toEqual({ ok: false, code: "notyours" });
    const first = run(s, { type: "collect", id: "gift-000001" }, "guest", home);
    const again = run(first.state, { type: "collect", id: "gift-000001" }, "guest", home);
    expect(again.event).toBe("duplicate");
    expect(again.state.memories.filter((m) => m.id === "care")).toHaveLength(1);
    expect(run(first.state, { type: "thank", id: "gift-000001" }, "guest", home).state.gifts[0].thanked).toBe(T0 + 9e6);
  });
  it("keeps both of two simultaneous gifts and refuses a fourth without replacing anything", () => {
    let s = run(emptyLive(T0), gift("gift-000001"), "host").state;
    s = run(s, gift("gift-000002"), "guest").state;
    expect(s.gifts.map((g) => g.from)).toEqual(["host", "guest"]);
    s = run(s, gift("gift-000003"), "host").state;
    s = run(s, gift("gift-000004"), "host").state;
    expect(apply(s, gift("gift-000005"), "host", ctx())).toEqual({ ok: false, code: "full" });
    expect(s.gifts).toHaveLength(4);
  });
  it("needs the right room, and real words for a note", () => {
    expect(apply(emptyLive(T0), gift("gift-000001"), "host", ctx({ me: at("plaza") }))).toEqual({ ok: false, code: "place" });
    expect(apply(emptyLive(T0), { type: "gift", id: "gift-000001", kind: "note", noted: false }, "host", ctx())).toEqual({ ok: false, code: "bad" });
  });
  it("never prunes an unopened gift", () => {
    let s = run(emptyLive(T0), gift("gift-000001"), "host").state;
    s = run(s, gift("gift-000002"), "guest", ctx({ now: T0 + 400 * 86_400_000 })).state;
    expect(s.gifts).toHaveLength(2);
  });
});

describe("the flower and the butterfly", () => {
  const here = at("garden", FLOWER.x, FLOWER.y + 10);
  it("needs both to be really there", () => {
    expect(apply(emptyLive(T0), { type: "flower" }, "host", ctx({ me: here, partner: at("garden", FLOWER.x, FLOWER.y, false) }))).toEqual({ ok: false, code: "alone" });
    expect(apply(emptyLive(T0), { type: "flower" }, "host", ctx({ me: at("plaza", 400, 400), partner: here }))).toEqual({ ok: false, code: "far" });
  });
  it("starts once for two requests, remembers once, and can be replayed later", () => {
    const c = ctx({ me: here, partner: here });
    const a = run(emptyLive(T0), { type: "flower" }, "host", c), b = run(a.state, { type: "flower" }, "guest", c);
    expect([a.event, b.event]).toEqual(["started", "duplicate"]);
    const later = run(b.state, { type: "flower" }, "guest", ctx({ now: T0 + 900 + FLOWER_COOLDOWN + 1, me: here, partner: here }));
    expect(later.event).toBe("started");
    expect(later.state.memories.filter((m) => m.id === "flower")).toEqual([{ id: "flower", at: T0, shared: true }]);
  });
  it("stands on ground that can be walked on", () => {
    for (const dx of [-20, 0, 20]) expect(blocked({ x: FLOWER.x + dx, y: FLOWER.y + 14 })).toBe(false);
    expect(blocked({ x: HOME_TABLE.standX, y: HOME_TABLE.standY })).toBe(false);
  });
});

describe("the first sunrise", () => {
  const hill = ctx({ me: at("vista"), partner: at("vista") });
  it("is refused until the server says the year has changed", () => {
    for (const type of ["sunrise-ready", "sunrise-solo"] as const) expect(apply(emptyLive(T0), { type }, "host", { ...hill, eligible: false })).toEqual({ ok: false, code: "locked" });
  });
  it("starts only when both have said yes, with one shared time", () => {
    const a = run(emptyLive(T0), { type: "sunrise-ready" }, "host", hill);
    expect(a.event).toBe("waiting");
    expect(a.state.memories).toHaveLength(0);
    const b = run(a.state, { type: "sunrise-ready" }, "guest", { ...hill, now: T0 + 4000 });
    expect(b.event).toBe("started");
    expect(b.state.sunrise).toEqual({ ready: {}, start: T0 + 5500 });
    expect(b.state.memories).toEqual([{ id: "sunrise", at: T0 + 4000, shared: true }]);
  });
  it("does not count a stale or departed partner", () => {
    const a = run(emptyLive(T0), { type: "sunrise-ready" }, "host", hill).state;
    expect(run(a, { type: "sunrise-ready" }, "guest", { ...hill, now: T0 + 200_000 }).event).toBe("waiting");
    expect(run(a, { type: "sunrise-ready" }, "guest", { ...hill, partner: at("vista", 0, 0, false) }).event).toBe("waiting");
  });
  it("records watching alone as alone", () => {
    expect(run(emptyLive(T0), { type: "sunrise-solo" }, "guest", { ...hill, partner: at("", 0, 0, false) }).state.memories)
      .toEqual([{ id: "sunrise-solo", at: T0, shared: false, by: "guest" }]);
  });
});

describe("study and welcome home", () => {
  it("recovers a timer from its start time alone", () => {
    const s = run(emptyLive(T0), { type: "study", minutes: 25, kind: "focus" }, "guest", ctx({ me: at("gallery") })).state;
    const back = readLive(JSON.parse(JSON.stringify(s)), T0);
    expect(studying(back.study.guest, T0 + 24 * 60_000)).toBe(true);
    expect(studying(back.study.guest, T0 + 25 * 60_000)).toBe(false);
  });
  it("welcomes a real absence, not a refresh", () => {
    const a = run(emptyLive(T0), { type: "arrive" }, "guest");
    expect(a.awayMs).toBeNull();
    const refresh = run(a.state, { type: "arrive" }, "guest", ctx({ now: T0 + 5000 }));
    expect(refresh.state.arrived.guest).toBeUndefined();
    const tomorrow = run(refresh.state, { type: "arrive" }, "guest", ctx({ now: T0 + 5000 + AWAY_MS }));
    expect(tomorrow.state.arrived.guest).toBe(T0 + 5000 + AWAY_MS);
  });
});

describe("memories from evidence", () => {
  const nothing: Evidence = { now: T0, online: { host: true, guest: true }, zone: { host: "plaza", guest: "plaza" }, eligible: true, eventAt: T0 - 1, lanterns: { host: null, guest: null }, treePlantedAt: null, served: null, dancingSince: null, filmSince: null, saleAt: null };
  const inCafe = { host: "cafe-in", guest: "cafe-in" };
  it("writes nothing on an ordinary tick", () => expect(observe(emptyLive(T0 - 1000), nothing, "host")).toBeNull());
  it("counts coffee only when new since M012 and both were there", () => {
    const s = emptyLive(T0 - 1000), served = { recipe: "coffee" as const, at: T0 - 500 };
    expect(observe(s, { ...nothing, zone: inCafe, served: { ...served, at: T0 - 5000 } }, "host")).toBeNull();
    expect(observe(s, { ...nothing, served }, "host")).toBeNull();
    expect(observe(s, { ...nothing, zone: inCafe, online: { host: true, guest: false }, served }, "host")).toBeNull();
    const first = observe(s, { ...nothing, zone: inCafe, served }, "host")!;
    expect(first.memories).toEqual([{ id: "coffee", at: T0 - 500, shared: true }]);
    expect(observe(first, { ...nothing, zone: inCafe, served }, "guest")).toBeNull();
  });
  it("calls it New Year only on the night itself, on the hill", () => {
    const hill = { ...nothing, zone: { host: "hill", guest: "vista" } };
    expect(observe(emptyLive(T0 - 1000), hill, "host")!.memories.map((m) => m.id)).toEqual(["new-year"]);
    expect(observe(emptyLive(T0 - 1000), { ...hill, eventAt: T0 - 90 * 86_400_000 }, "host")).toBeNull();
    expect(observe(emptyLive(T0 - 1000), { ...hill, eligible: false }, "host")).toBeNull();
  });
  it("backfills only dated evidence and says so", () => {
    const s = observe(emptyLive(T0), { ...nothing, lanterns: { host: T0 - 9000, guest: T0 - 4000 } }, "host")!;
    expect(s.memories).toEqual([{ id: "lanterns", at: T0 - 4000, shared: true, backfill: true }]);
  });
  it("never calls a solo visit shared, and waits a minute for a film", () => {
    expect(observe(emptyLive(T0 - 1e6), { ...nothing, zone: { host: "gallery", guest: "plaza" } }, "host")).toBeNull();
    const film = { ...nothing, zone: { host: "cinema-in", guest: "cinema-in" } };
    expect(observe(emptyLive(T0 - 1e6), { ...film, filmSince: T0 - 10_000 }, "host")).toBeNull();
    expect(observe(emptyLive(T0 - 1e6), { ...film, filmSince: T0 - 61_000 }, "host")!.memories[0].id).toBe("film");
  });
});

describe("privacy and limits", () => {
  const jpeg = (w: number, h: number, pad = 0) => "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), Buffer.alloc(pad)]).toString("base64");
  it("reads the real size from the picture and enforces it", () => {
    expect(jpegSize(jpeg(640, 360))).toEqual({ w: 640, h: 360 });
    expect(checkPhoto({ id: "photo-000001", image: jpeg(640, 360) }).ok).toBe(true);
    expect(checkPhoto({ id: "photo-000001", image: jpeg(1920, 1080) })).toEqual({ ok: false, code: "large" });
    expect(checkPhoto({ id: "photo-000001", image: jpeg(10, 10, PHOTO_CHARS) })).toEqual({ ok: false, code: "large" });
    expect(checkPhoto({ id: "photo-000001", image: "data:image/svg+xml;base64,AAAA" })).toEqual({ ok: false, code: "bad" });
  });
  it("uses the private lines only from the server environment", () => {
    expect(privateLines(JSON.stringify({ flower: "synthetic line" })).flower).toBe("synthetic line");
    expect(privateLines("not json").flower.length).toBeGreaterThan(3);
    for (const file of ["src/m012/words.ts", "src/m012/M012.tsx", "src/m012/stage.ts"]) expect(readFileSync(file, "utf8")).not.toContain("SWY_M012_PRIVATE_LINES");
  });
  it("ignores an older sync answer", () => {
    const owner = {}, s = emptyLive(T0);
    m012.apply(owner, { ...s, rev: 4 });
    m012.apply(owner, { ...s, rev: 3 });
    expect(m012.rev(owner)).toBe(4);
  });
});

describe("integration script", () => {
  it("changes nothing on an already connected tree", () => {
    expect(execFileSync("node", ["scripts/apply-m012.mjs"], { encoding: "utf8" })).toContain("already connected");
  });
});
