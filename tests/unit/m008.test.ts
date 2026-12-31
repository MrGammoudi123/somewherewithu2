import { describe, expect, it } from "vitest";
import { Trail } from "@/game/interp";
import { HIDDEN_GRACE_MS, IDLE_SUSPEND_MS, retryDelay, suspendReason } from "@/game/net";
import { applyBookshopOnce, atStation, emptyBookshop, readBookshop, tickBookshop, viewBookshop } from "@/lib/bookshop";
import { SHOP_SPOTS } from "@/game/gallery";
import { parsePrefs } from "@/lib/prefs";

const NOW = 1_800_000_000_000;
const spot = (id: string) => SHOP_SPOTS.find((s) => s.id === id)!;

describe("bookshop: one press, one effect (B-02)", () => {
  it("applies a re-delivered pick once, and two separate picks twice", () => {
    const s = emptyBookshop(NOW), ctx = { role: "host" as const, now: NOW };
    applyBookshopOnce(s, { type: "pick", item: "pen" }, "a", ctx);
    expect(applyBookshopOnce(s, { type: "pick", item: "pen" }, "a", ctx)).toEqual({ ok: true, event: "duplicate" });
    expect(s.hands.host?.items).toEqual(["pen"]);
    applyBookshopOnce(s, { type: "pick", item: "pen" }, "b", ctx);
    expect(s.hands.host?.items).toEqual(["pen", "pen"]);
  });
  it("keeps ids apart per player, bounded, stored, and never sent to the screens", () => {
    let s = emptyBookshop(NOW);
    applyBookshopOnce(s, { type: "pick", item: "pen" }, "same", { role: "host", now: NOW });
    applyBookshopOnce(s, { type: "pick", item: "pen" }, "same", { role: "guest", now: NOW });
    expect(s.hands.guest?.items).toEqual(["pen"]);
    for (let i = 0; i < 80; i++) applyBookshopOnce(s, { type: "pet_cat" }, `c${i}`, { role: "host", now: NOW });
    expect(s.seen!.length).toBe(40);
    s = readBookshop(JSON.parse(JSON.stringify(s)), NOW);
    expect(s.seen!.length).toBe(40);
    expect("seen" in viewBookshop(s)).toBe(false);
  });
  it("accepts a station action only near its station", () => {
    expect(atStation({ type: "checkout", customerId: "c-1", given: 0 }, spot("register"))).toBe(true);
    expect(atStation({ type: "checkout", customerId: "c-1", given: 0 }, spot("shelf-journal"))).toBe(false);
    expect(atStation({ type: "pick", item: "novel" }, spot("shelf-novel"))).toBe(true);
    expect(atStation({ type: "pick", item: "novel" }, spot("upgrades"))).toBe(false);
    expect(atStation({ type: "drop_hand" }, { x: 0, y: 0 })).toBe(true);
  });
  it("moves the first customer on with time alone (B-01)", () => {
    const s = emptyBookshop(NOW);
    expect(s.customers[0].phase).toBe("entering");
    for (let t = 0; t <= 30_000; t += 500) tickBookshop(s, NOW + t);
    expect(s.customers[0].phase).toBe("waiting");
  });
});

describe("a screen that stops asking", () => {
  const base = { hiddenMs: 0, untouchedMs: 0, watching: false, msToMidnight: null };
  it("rests a hidden tab after a grace period and a forgotten screen after ten minutes", () => {
    expect(suspendReason({ ...base, hiddenMs: HIDDEN_GRACE_MS - 1 })).toBeNull();
    expect(suspendReason({ ...base, hiddenMs: HIDDEN_GRACE_MS })).toBe("hidden");
    expect(suspendReason({ ...base, untouchedMs: IDLE_SUSPEND_MS })).toBe("idle");
    expect(suspendReason({ ...base, untouchedMs: IDLE_SUSPEND_MS, watching: true })).toBeNull();
  });
  it("never puts a waiting player to sleep around midnight", () => {
    expect(suspendReason({ ...base, untouchedMs: IDLE_SUSPEND_MS * 3, msToMidnight: 20 * 60_000 })).toBeNull();
    expect(suspendReason({ ...base, untouchedMs: IDLE_SUSPEND_MS * 3, msToMidnight: -60_000 })).toBeNull();
    expect(suspendReason({ ...base, untouchedMs: IDLE_SUSPEND_MS * 3, msToMidnight: -3_600_000 })).toBe("idle");
  });
  it("backs off without bound growth, and stays eager around midnight", () => {
    expect(retryDelay(1, false, 1)).toBe(600);
    expect(retryDelay(50, false, 1)).toBe(30_000);
    expect(retryDelay(50, true, 1)).toBe(2000);
  });
});

describe("drawing the other player", () => {
  it("walks evenly between received positions and never past the last one", () => {
    const t = new Trail();
    for (let i = 0; i <= 5; i++) t.push(i * 12, 0, i * 200);
    const xs = [0, 1, 2, 3].map((k) => t.at(1000 + k * 50)!.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeCloseTo(3, 1);
    expect(t.at(99_999)).toEqual({ x: 60, y: 0, moving: false });
  });
  it("does not stretch the first step over a long idle gap", () => {
    const t = new Trail();
    t.push(0, 0, 0);
    t.push(20, 0, 3000);
    expect(t.at(3000)!.x).toBe(0);
    expect(t.at(3000 + 600)!.x).toBe(20);
  });
});

describe("comfort preferences", () => {
  it("survives junk and follows the system's reduced-motion wish by default", () => {
    expect(parsePrefs("{oops")).toEqual({ largeText: false, calm: false, leftHanded: false });
    expect(parsePrefs(null, true).calm).toBe(true);
    expect(parsePrefs('{"calm":false,"largeText":true}', true)).toEqual({ largeText: true, calm: false, leftHanded: false });
  });
});
