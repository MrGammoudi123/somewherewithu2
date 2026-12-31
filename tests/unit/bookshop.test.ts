import { describe, expect, it } from "vitest";
import {
  GALLERY,
  GALLERY_EXIT,
  GALLERY_FRAMES,
  galleryActionAt,
  galleryCollides,
  inGallery,
  SHOP_DEMO_SPAWN,
  SHOP_SPOTS,
  SHOP_WAYPOINTS,
} from "@/game/gallery";
import { actionAt, blocked, ROOMS, type Point } from "@/game/rooms";
import {
  aiBookshopGoal,
  applyBookshop,
  calcOrderTotal,
  customerPayment,
  emptyBookshop,
  formatDT,
  ITEM_BY_ID,
  npcVisual,
  shopLevel,
  tickBookshop,
  UPGRADES,
} from "@/lib/bookshop";

function walkableInBookshop(from: Point): (p: Point, r: number) => boolean {
  const seen = new Set<string>();
  const hits: Point[] = [];
  const stack: Point[] = [{ x: Math.round(from.x), y: Math.round(from.y) }];
  while (stack.length) {
    const p = stack.pop()!;
    const k = `${p.x},${p.y}`;
    if (seen.has(k) || blocked(p)) continue;
    seen.add(k);
    hits.push(p);
    for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
      stack.push({ x: p.x + dx, y: p.y + dy });
    }
  }
  return (p, r) => hits.some((h) => Math.hypot(h.x - p.x, h.y - p.y) <= r);
}

describe("M008 bookshop geometry & reachability", () => {
  it("keeps demo spawns, spots, frames, seats, and exit collision-free and reachable", () => {
    expect(inGallery(SHOP_DEMO_SPAWN.host)).toBe(true);
    expect(inGallery(SHOP_DEMO_SPAWN.guest)).toBe(true);
    expect(galleryCollides(SHOP_DEMO_SPAWN.host)).toBe(false);
    expect(galleryCollides(SHOP_DEMO_SPAWN.guest)).toBe(false);

    const canWalk = walkableInBookshop(GALLERY_EXIT);
    for (const f of GALLERY_FRAMES) {
      expect(galleryCollides(f), f.id).toBe(false);
      expect(canWalk(f, 20), f.id).toBe(true);
      expect(galleryActionAt(f)).toBe(f.id);
    }
    for (const s of SHOP_SPOTS) {
      expect(galleryCollides(s), s.id).toBe(false);
      expect(canWalk(s, s.r * 0.8), s.id).toBe(true);
      expect(actionAt(s)).toEqual({ kind: "spot", id: s.id });
    }
    for (const seat of ROOMS.gallery.seats) {
      expect(blocked(seat), seat.id).toBe(false);
      expect(canWalk(seat, 16), seat.id).toBe(true);
    }
  });

  it("keeps every NPC waypoint walkable inside the bookshop floor", () => {
    const canWalk = walkableInBookshop(GALLERY_EXIT);
    const allPts: Point[] = [
      SHOP_WAYPOINTS.door,
      SHOP_WAYPOINTS.entry,
      ...Object.values(SHOP_WAYPOINTS.browse),
      ...SHOP_WAYPOINTS.wait,
      ...SHOP_WAYPOINTS.register,
    ];
    for (const p of allPts) {
      expect(inGallery(p)).toBe(true);
      expect(galleryCollides(p)).toBe(false);
      expect(canWalk(p, 8)).toBe(true);
    }
    // Center island stays solid as designed
    expect(galleryCollides({ x: GALLERY.x + 136, y: 120 })).toBe(true);
  });
});

describe("M008 bookshop rules, economy & NPC lifecycle", () => {
  it("formats Tunisian dinars cleanly and always generates payable cash >= total", () => {
    expect(formatDT(500)).toBe("500m");
    expect(formatDT(8000)).toBe("8 DT");
    expect(formatDT(12500)).toBe("12.500 DT");
    expect(calcOrderTotal(["novel", "pen"], true)).toBe(8500 + 4500 + 2000);
    for (let total = 2500; total <= 35000; total += 1500) {
      for (let seed = 1; seed <= 6; seed++) {
        expect(customerPayment(total, seed)).toBeGreaterThanOrEqual(total);
      }
    }
  });

  it("plays a full cooperative Maram -> Iheb order lifecycle and unlocks an upgrade", () => {
    const t0 = 1_700_000_000_000;
    const state = emptyBookshop(t0);
    expect(state.customers.length).toBe(1);
    const c = state.customers[0];

    // Customer finishes walking in & browsing
    tickBookshop(state, t0 + 10_000);
    expect(c.phase).toBe("waiting");
    const vis = npcVisual(c, t0 + 10_500);
    expect(inGallery(vis)).toBe(true);

    // Maram welcomes customer
    expect(applyBookshop(state, { type: "welcome", customerId: c.id }, { role: "guest", now: t0 + 11_000 }).ok).toBe(true);
    expect(c.welcomed).toBe(true);

    // Maram picks up requested item(s)
    for (const item of c.items) {
      expect(applyBookshop(state, { type: "pick", item }, { role: "guest", now: t0 + 12_000 }).ok).toBe(true);
    }
    expect(state.hands.guest?.items).toEqual(c.items);

    // Maram wraps at desk if requested
    expect(applyBookshop(state, { type: "wrap", bow: "rose" }, { role: "guest", now: t0 + 13_000 }).ok).toBe(true);
    expect(state.hands.guest?.wrapped).toBe(true);

    // Maram drops parcel on counter for Iheb
    expect(applyBookshop(state, { type: "serve", customerId: c.id }, { role: "guest", now: t0 + 14_000 }).ok).toBe(true);
    expect(c.phase).toBe("at_register");
    expect(state.hands.guest).toBeNull();
    expect(state.parcels.length).toBe(1);

    // Iheb rings up with exact change!
    const exactChange = c.paid - c.total;
    const cashBefore = state.cash;
    const out = applyBookshop(state, { type: "checkout", customerId: c.id, given: exactChange }, { role: "host", now: t0 + 16_000 });
    expect(out).toEqual({ ok: true, event: "exact" });
    expect(state.cash).toBeGreaterThan(cashBefore + c.total);
    expect(state.served).toBe(1);
    expect(state.exactStreak).toBe(1);
    expect(state.parcels.length).toBe(0);
    expect(c.phase).toBe("happy_leaving");

    // Buy the first visible upgrade (Fairy String Lights = 12 DT)
    const lights = UPGRADES[0];
    expect(state.cash).toBeGreaterThanOrEqual(lights.cost);
    expect(applyBookshop(state, { type: "buy_upgrade", id: lights.id }, { role: "guest", now: t0 + 17_000 }).ok).toBe(true);
    expect(state.upgrades).toContain("lights");
    // Cannot buy expensive upgrade without funds
    expect(applyBookshop(state, { type: "buy_upgrade", id: "bunting" }, { role: "host", now: t0 + 17_500 }).ok).toBe(false);
    expect(shopLevel(0)).toBe(1);
    expect(shopLevel(3)).toBe(2);
    expect(shopLevel(22)).toBe(5);
  });

  it("rejects mismatched drops and provides valid AI partner goals for both solo roles", () => {
    const t0 = 1_700_000_000_000;
    const state = emptyBookshop(t0);
    tickBookshop(state, t0 + 10_000);
    const c = state.customers[0];
    const wrongItem = (Object.keys(ITEM_BY_ID) as (keyof typeof ITEM_BY_ID)[]).find((id) => !c.items.includes(id))!;

    applyBookshop(state, { type: "pick", item: wrongItem }, { role: "guest", now: t0 + 10_500 });
    const bad = applyBookshop(state, { type: "serve", customerId: c.id }, { role: "guest", now: t0 + 10_600 });
    expect(bad.ok).toBe(false);

    // Clear hand and verify AI Maram welcomes waiting customer
    applyBookshop(state, { type: "drop_hand" }, { role: "guest", now: t0 + 10_700 });
    const maramGoal = aiBookshopGoal(state, "guest", t0 + 10_800);
    expect(maramGoal?.action?.type).toBe("welcome");
    expect(inGallery(maramGoal!.target)).toBe(true);

    // AI Iheb always stays near the brass register
    const ihebGoal = aiBookshopGoal(state, "host", t0 + 10_800);
    expect(inGallery(ihebGoal!.target)).toBe(true);
    expect(galleryCollides(ihebGoal!.target)).toBe(false);
  });

  it("pets Biscuit the shop cat and records opening Maram's keepsake letter", () => {
    const t0 = 1_700_000_000_000;
    const state = emptyBookshop(t0);
    expect(applyBookshop(state, { type: "pet_cat" }, { role: "guest", now: t0 + 500 }).ok).toBe(true);
    expect(state.catPettedAt).toBe(t0 + 500);
    expect(applyBookshop(state, { type: "open_note" }, { role: "guest", now: t0 + 600 }).ok).toBe(true);
    expect(state.noteOpened).toBe(true);
  });
});
