import { describe, expect, it } from "vitest";
import { applyAct, emptyWorld, gardenFlowers, KEYS, pointsToNext, readWorld, TOGETHER_MS, treeStage, tunisDay, viewFor, type Act, type Role, type World } from "@/lib/activities";

const DAY = 86_400_000, T0 = Date.parse("2026-12-24T12:00:00+01:00");
const run = (w: World, role: Role, act: Act, now = T0, near = true) => applyAct(w, act, { role, now, near: () => near, deckSize: 14 });

describe("café", () => {
  const cook = () => { const w = emptyWorld(); run(w, "host", { type: "cafe.start", recipe: "pizza" }); return w; };
  it("needs two people for every paired step", () => {
    const w = cook();
    expect(run(w, "host", { type: "cafe.task", step: 0, side: "a" })).toMatchObject({ ok: true });
    expect(run(w, "host", { type: "cafe.task", step: 0, side: "b" })).toEqual({ ok: false, error: "otherSide" });
    expect(run(w, "host", { type: "cafe.task", step: 0, side: "a" })).toMatchObject({ event: "same" });
    expect(w.cafe.step).toBe(0);
    run(w, "guest", { type: "cafe.task", step: 0, side: "b" });
    expect(w.cafe).toMatchObject({ step: 1, a: null, b: null });
    expect(run(w, "guest", { type: "cafe.task", step: 0, side: "b" })).toEqual({ ok: false, error: "stale" });
  });
  it("serves only when both press within the window, exactly once", () => {
    const w = cook();
    for (const step of [0, 1]) { run(w, "host", { type: "cafe.task", step, side: "a" }); run(w, "guest", { type: "cafe.task", step, side: "b" }); }
    expect(run(w, "host", { type: "cafe.together" }, T0)).toMatchObject({ event: "pressed" });
    expect(run(w, "guest", { type: "cafe.together" }, T0 + TOGETHER_MS + 1)).toMatchObject({ event: "pressed" });
    expect(w.cafe.served).toBeNull();
    expect(run(w, "host", { type: "cafe.together" }, T0 + TOGETHER_MS + 900)).toMatchObject({ event: "served" });
    expect(w.cafe).toMatchObject({ recipe: null, made: { pizza: 1, coffee: 0 }, served: { recipe: "pizza" } });
    expect(run(w, "guest", { type: "cafe.together" }, T0 + TOGETHER_MS + 950)).toMatchObject({ ok: false });
    expect(w.cafe.made.pizza).toBe(1);
  });
  it("rejects anyone who is not at the counter", () => {
    expect(run(emptyWorld(), "host", { type: "cafe.start", recipe: "coffee" }, T0, false)).toEqual({ ok: false, error: "far" });
  });
});

describe("question cards", () => {
  it("hides the partner's answer until both have answered", () => {
    const w = emptyWorld();
    run(w, "guest", { type: "deck.answer", round: 0, text: "  secret   answer " });
    expect(viewFor(w, "host").deck).toMatchObject({ mine: null, theirs: null, theirsReady: true });
    expect(JSON.stringify(viewFor(w, "host"))).not.toContain("secret");
    run(w, "host", { type: "deck.answer", round: 0, text: "mine" });
    expect(viewFor(w, "host").deck).toMatchObject({ mine: "mine", theirs: "secret answer" });
    expect(run(w, "guest", { type: "deck.answer", round: 0, text: "changed" })).toMatchObject({ ok: false });
  });
  it("advances once when both press next, and wraps over custom questions", () => {
    const w = emptyWorld();
    run(w, "host", { type: "deck.next", round: 0 }); run(w, "guest", { type: "deck.next", round: 0 });
    expect(w.deck).toMatchObject({ i: 1, round: 1, answers: {} });
    run(w, "host", { type: "deck.add", text: "Q1" }); run(w, "host", { type: "deck.add", text: "Q1" });
    expect(w.deck.custom).toEqual(["Q1"]);
    w.deck.i = 13; run(w, "host", { type: "deck.next", round: 1 }); expect(w.deck.i).toBe(14);
    run(w, "guest", { type: "deck.remove", text: "Q1" }); expect(w.deck).toMatchObject({ i: 0, custom: [] });
  });
});

describe("shared tree", () => {
  it("is planted by two different people", () => {
    const w = emptyWorld();
    expect(run(w, "host", { type: "garden.seed" })).toEqual({ ok: false, error: "stale" });
    run(w, "host", { type: "garden.dig" });
    expect(run(w, "host", { type: "garden.seed" })).toEqual({ ok: false, error: "otherSeed" });
    expect(run(w, "guest", { type: "garden.seed" })).toMatchObject({ event: "planted" });
    expect(treeStage(w.garden)).toBe(1);
  });
  it("grows once per person per Tunis day, faster together, and blooms by 31 December", () => {
    const w = emptyWorld();
    run(w, "host", { type: "garden.dig" }); run(w, "guest", { type: "garden.seed" });
    for (let d = 0; d < 8; d++) {
      expect(run(w, "host", { type: "garden.water" }, T0 + d * DAY)).toMatchObject({ event: "watered" });
      expect(run(w, "host", { type: "garden.water" }, T0 + d * DAY + 5)).toEqual({ ok: false, error: "watered" });
      expect(run(w, "guest", { type: "garden.water" }, T0 + d * DAY + 10)).toMatchObject({ event: "both" });
    }
    expect(tunisDay(T0 + 7 * DAY)).toBe("2026-12-31");
    expect(w.garden.points).toBe(24);
    expect(treeStage(w.garden)).toBe(5);
    expect(pointsToNext(w.garden)).toBe(0);
  });
  it("uses the date in Tunis, not UTC", () => {
    expect(tunisDay(Date.parse("2026-12-31T22:59:59Z"))).toBe("2026-12-31");
    expect(tunisDay(Date.parse("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
  });
  it("grows one flower per ten shared minutes, up to a full bed", () => {
    expect([0, 9, 10, 95, 10_000].map(gardenFlowers)).toEqual([0, 0, 1, 9, 24]);
  });
});

describe("home and storage", () => {
  it("accepts only known decoration", () => {
    const w = emptyWorld();
    expect(run(w, "guest", { type: "home.set", slot: "rug", value: 2 })).toMatchObject({ ok: true });
    expect(w.home.rug).toBe(2);
    for (const bad of [{ slot: "rug", value: 9 }, { slot: "__proto__", value: 1 }, { slot: "rug", value: 0.5 }]) expect(run(w, "guest", { type: "home.set", ...bad } as Act)).toMatchObject({ ok: false });
  });
  it("reads missing or partial rows as safe defaults and namespaces every key", () => {
    expect(readWorld([])).toEqual(emptyWorld());
    expect(readWorld([{ key: KEYS.garden, value: { points: 5 } }, { key: "progress", value: { tree: 3 } }]).garden).toMatchObject({ points: 5, dug: null, today: {} });
    expect(Object.values(KEYS).every((k) => k.startsWith("m0072:"))).toBe(true);
  });
});
