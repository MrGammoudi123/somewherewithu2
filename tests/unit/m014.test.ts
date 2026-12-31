import { describe, expect, it } from "vitest";
import { blocked, nearestFree } from "@/game/rooms";
import { buildMap, TILE } from "@/game/map";
import { MIDNIGHT_AT } from "@/lib/midnight";
import { FLOWER } from "@/m012/state";
import * as content from "@/m014/content";
import { ahead, findPath } from "@/m014/path";
import { apply, BOAT, capsuleDates, cleanWords, emptyProgress, revealed, REVEAL_FALLBACK_MS, FLOWER_AT, FLOWER_IDS, GIFT_AT, GIFT_IDS, islandOpen, STAR_IDS, SUMMIT, tunisMidnight, type Cmd, type Progress } from "@/m014/state";
import { viewFor as view } from "@/m014/view";

const NOW = MIDNIGHT_AT + 5000;
const { FLOWERS, STARS } = content;
const viewFor = (a: Omit<Parameters<typeof view>[0], "content">) => view({ ...a, content });
const run = (p: Progress, cmd: Cmd, role: "host" | "guest" = "guest", mate = emptyProgress(), now = NOW) => apply(p, cmd, { role, now, eligible: now >= MIDNIGHT_AT, mate });
const must = (p: Progress, cmd: Cmd, role: "host" | "guest" = "guest") => { const r = run(p, cmd, role); if (!r.ok) throw new Error(r.code); return r.state; };
const all = () => {
  let p = emptyProgress();
  for (const id of FLOWER_IDS) p = must(p, { type: "flower", id });
  for (const id of GIFT_IDS) p = must(p, { type: "gift", id });
  return p;
};

describe("M014 release gate", () => {
  it("refuses every command one millisecond before midnight in Tunis", () => {
    expect(MIDNIGHT_AT).toBe(Date.parse("2026-12-31T23:00:00Z"));
    expect(run(emptyProgress(), { type: "flower", id: "coffee" }, "guest", emptyProgress(), MIDNIGHT_AT - 1)).toEqual({ ok: false, code: "locked" });
  });
  it("sends no story text, progress, capsule or motif before midnight", () => {
    const words = { motif: "SECRET-MOTIF", letter: "SECRET-LETTER", capsule: { newyear: "SECRET-CAPSULE" } };
    const view = viewFor({ role: "guest", now: MIDNIGHT_AT - 1, eventAt: MIDNIGHT_AT, me: all(), mate: all(), words, motif: "SECRET-ENV" });
    expect(JSON.stringify(view)).not.toMatch(/SECRET|9ahwa|jawab|wsolt/i);
    expect(view.open).toBe(false);
    expect(view.draft).toBeUndefined();
  });
  it("sends only the text of things already discovered", () => {
    const view = viewFor({ role: "guest", now: NOW, eventAt: MIDNIGHT_AT, me: must(emptyProgress(), { type: "flower", id: "coffee" }), mate: emptyProgress(), words: { letter: "SECRET-LETTER", motif: "SECRET-MOTIF" } });
    expect(view.text.flowers.coffee?.line).toBe(FLOWERS.coffee.line);
    expect(Object.keys(view.text.flowers)).toEqual(["coffee"]);
    expect(JSON.stringify(view)).not.toContain("SECRET");
    expect(Object.keys(STARS)).toHaveLength(7);
  });
});

describe("M014 pacing", () => {
  it("lets the letter be the only surprise until it is closed, without ever locking anyone out", () => {
    const v = { open: true, eventAt: MIDNIGHT_AT, me: emptyProgress() };
    expect(revealed(v, NOW)).toBe(false);
    expect(revealed({ ...v, me: must(emptyProgress(), { type: "letter-seen" }) }, NOW)).toBe(true);
    expect(revealed(v, MIDNIGHT_AT + REVEAL_FALLBACK_MS + 1)).toBe(true);
    expect(revealed({ ...v, open: false, me: null }, NOW)).toBe(false);
  });
});

describe("M014 progress", () => {
  it("is idempotent: a retry neither duplicates nor re-stamps", () => {
    const once = must(emptyProgress(), { type: "gift", id: "teddy" });
    const again = run(once, { type: "gift", id: "teddy" }, "guest", emptyProgress(), NOW + 9000);
    expect(again).toEqual({ ok: true, state: once, changed: false });
  });
  it("keeps the rose and the key for last", () => {
    expect(run(emptyProgress(), { type: "flower", id: "rose" })).toEqual({ ok: false, code: "early" });
    expect(run(emptyProgress(), { type: "gift", id: "key" })).toEqual({ ok: false, code: "early" });
    const p = all();
    expect(Object.keys(p.flowers)).toHaveLength(7);
    expect(Object.keys(p.gifts)).toHaveLength(7);
  });
  it("lets only Maram unwrap, never blocks the host's own discoveries, and shares the island", () => {
    expect(run(emptyProgress(), { type: "gift", id: "teddy" }, "host")).toEqual({ ok: false, code: "herOnly" });
    let host = emptyProgress();
    for (const id of FLOWER_IDS) host = must(host, { type: "flower", id }, "host");
    for (const id of STAR_IDS) host = must(host, { type: "star", id }, "host");
    expect(islandOpen(host, emptyProgress())).toBe(false);
    expect(run(host, { type: "island", spot: "table" }, "host", all()).ok).toBe(true);
  });
  it("wears nothing before the gift is opened and rejects junk", () => {
    expect(run(emptyProgress(), { type: "toggle", what: "crown", on: true })).toEqual({ ok: false, code: "early" });
    for (const bad of [null, {}, { type: "flower", id: "__proto__" }, { type: "island", spot: "moon" }]) expect(run(emptyProgress(), bad as Cmd)).toEqual({ ok: false, code: "bad" });
  });
});

describe("M014 letters through time", () => {
  it("uses Tunis midnight and rejects impossible dates", () => {
    expect(tunisMidnight("02-14")).toBe(Date.parse("2027-02-13T23:00:00Z"));
    expect(tunisMidnight("02-30")).toBeNull();
    expect(tunisMidnight("13-01")).toBeNull();
    expect(capsuleDates({}).birthday).toBeNull();
  });
  it("releases each letter and the partner's wish only on its day", () => {
    const words = cleanWords({ capsule: { valentine: "v", yearend: "y" }, dates: { birthday: "99-99" }, extra: "x" });
    expect(words).not.toHaveProperty("extra");
    expect(words.dates?.birthday).toBeUndefined();
    const mate = { ...emptyProgress(), wish: "HIS-WISH" };
    const at = (iso: string) => viewFor({ role: "guest", now: Date.parse(iso), eventAt: MIDNIGHT_AT, me: emptyProgress(), mate, words });
    const before = at("2027-02-13T22:59:59Z"), after = at("2027-02-13T23:00:00Z");
    expect(before.capsule.find((c) => c.id === "valentine")?.text).toBe("");
    expect(after.capsule.find((c) => c.id === "valentine")?.text).toBe("v");
    expect(JSON.stringify(after)).not.toContain("HIS-WISH");
    expect(at("2027-12-30T23:00:00Z").wishes.theirs).toBe("HIS-WISH");
  });
});

describe("M014 places and the guide", () => {
  const map = buildMap();
  const places = [...Object.values(FLOWER_AT), ...Object.values(GIFT_AT), SUMMIT, BOAT];
  it("puts every discovery within reach of a walkable spot, clear of the M012 flower", () => {
    for (const p of places) {
      const free = nearestFree(p);
      expect(blocked(free)).toBe(false);
      expect(Math.hypot(free.x - p.x, free.y - p.y), JSON.stringify(p)).toBeLessThan(18);
    }
    for (const p of Object.values(FLOWER_AT)) expect(Math.hypot(p.x - FLOWER.x, p.y - FLOWER.y)).toBeGreaterThan(40);
  });
  it("finds a route from the hill to every discovery without crossing solid tiles", () => {
    const from = { x: 29.5 * TILE, y: 8 * TILE };
    for (const to of places) {
      const path = findPath(map.solid, TILE, from, to);
      for (const s of path.slice(1)) expect(map.solid[Math.floor(s.y / TILE)][Math.floor(s.x / TILE)]).toBe(false);
      const end = path[path.length - 1];
      expect(Math.hypot(end.x - to.x, end.y - to.y), JSON.stringify(to)).toBeLessThan(40);
      expect(ahead(path, from, 1e9)).toEqual(end);
    }
  });
});
