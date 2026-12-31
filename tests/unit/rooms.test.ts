import { HEARTBEAT_MS, PARTNER_TIMEOUT_MS } from "@/lib/world";
import { describe, expect, it } from "vitest";
import { linkTarget, shootingStar, STAR_EVERY, STAR_MS } from "@/game/couple";
import { reachable, SPAWNS, TILE } from "@/game/map";
import { syncDelay } from "@/game/net";
import { actionAt, blocked, islandMap, islandSeats, isSeat, nearestFree, pairAnchor, roomAt, ROOM_IDS, ROOMS, roomSpawn, seatNear, TREE_PLOT, type Point } from "@/game/rooms";

/** Walks the floor in 4 px steps with the real feet hitbox. */
function walkable(from: Point): (p: Point, r: number) => boolean {
  const seen = new Set<string>(), hits: Point[] = [], stack = [{ x: Math.round(from.x), y: Math.round(from.y) }];
  while (stack.length) {
    const p = stack.pop()!, k = `${p.x},${p.y}`;
    if (seen.has(k) || blocked(p)) continue;
    seen.add(k); hits.push(p);
    for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) stack.push({ x: p.x + dx, y: p.y + dy });
  }
  return (p, r) => hits.some((h) => Math.hypot(h.x - p.x, h.y - p.y) <= r);
}

describe("rooms", () => {
  it("are disjoint from each other and from the island", () => {
    for (const a of ROOM_IDS) for (const b of ROOM_IDS) if (a !== b) { const p = ROOMS[a], q = ROOMS[b]; expect(p.x + p.w <= q.x || q.x + q.w <= p.x).toBe(true); }
    for (const id of ROOM_IDS) expect(ROOMS[id].x).toBeGreaterThanOrEqual(60 * TILE);
  });
  it("have reachable doors on the island and separate free spawns inside", () => {
    const land = reachable(islandMap(), SPAWNS.guest);
    for (const id of ROOM_IDS) {
      const r = ROOMS[id], d = nearestFree(r.door);
      expect(blocked(r.door), id + " door").toBe(false);
      expect(land.has(`${Math.floor(d.x / TILE)},${Math.floor(d.y / TILE)}`), id + " reachable").toBe(true);
      expect(actionAt(r.door)).toEqual({ kind: "enter", room: id });
      const h = roomSpawn(r, "host"), g = roomSpawn(r, "guest");
      expect(h).not.toEqual(g);
      for (const p of [h, g]) { expect(roomAt(p)?.id).toBe(id); expect(blocked(p), id + " spawn").toBe(false); }
    }
  });
  it("let a player walk from the door to every spot, seat and exit", () => {
    for (const id of ROOM_IDS) {
      const r = ROOMS[id], can = walkable(roomSpawn(r, "host"));
      expect(can(r.exit, r.exitR), id + " exit").toBe(true);
      for (const s of r.spots) expect(can(s, s.r * 0.75), `${id} ${s.id}`).toBe(true);
      for (const s of r.seats) { expect(can(s, 24), `${id} seat ${s.id}`).toBe(true); expect(blocked(nearestFree(s.stand)), s.id).toBe(false); }
    }
  });
  it("offer two seats side by side, and never the one already taken", () => {
    for (const s of [...islandSeats(), ...ROOM_IDS.flatMap((i) => ROOMS[i].seats)]) {
      expect(isSeat(s)).toBe(true);
      expect(seatNear(s)?.id).toBe(s.id);
      expect(seatNear(s, s)?.id).not.toBe(s.id);
      expect(blocked(nearestFree(s))).toBe(false); // refresh while seated never traps anyone
    }
  });
  it("keep the shared tree reachable", () => {
    expect(walkable({ x: 200, y: 200 })({ x: TREE_PLOT.x, y: TREE_PLOT.y + 10 }, 20)).toBe(true);
  });
});

describe("couple movement", () => {
  it("finds an anchor where both fit, even next to walls", () => {
    for (const p of [ROOMS["cafe-in"].exit, ROOMS.vista.seats[0], { x: 200, y: 376 }, ROOMS.gallery.exit, { x: ROOMS["home-in"].x + 20, y: 100 }]) {
      const a = pairAnchor(p);
      expect(blocked({ x: a.x - 10, y: a.y })).toBe(false);
      expect(blocked({ x: a.x + 10, y: a.y })).toBe(false);
      expect(roomAt(a)).toBe(roomAt(p));
    }
  });
  it("places the follower beside or behind the leader, never in a wall", () => {
    const p = { x: 472, y: 440 };
    expect(linkTarget(p, "up")).toEqual({ x: 11, y: 0 });
    expect(linkTarget(p, "right")).toEqual({ x: -13, y: 0 }); // one step more air when walking in line (M007.4)
    const wall = { x: ROOMS["cafe-in"].x + 285, y: 150 }, o = linkTarget(wall, "down");
    expect(blocked({ x: wall.x + o.x, y: wall.y + o.y })).toBe(false);
  });
  it("shows both players the same shooting star", () => {
    const now = 1_800_000_000_000 - (1_800_000_000_000 % STAR_EVERY);
    expect(shootingStar(now + 200).id).toBe(shootingStar(now + STAR_MS).id);
    expect(shootingStar(now + STAR_MS + 1).k).toBe(-1);
  });
});

describe("network pacing", () => {
  const base = { moving: false, partnerOnline: true, hidden: false, quietMs: 0 };
  it("is fast while moving and quiet when nothing happens, always inside the presence window", () => {
    // M008 budget: 5 Hz movement (interpolated on screen), 3 s when two people are settled.
    expect(syncDelay({ ...base, moving: true })).toBe(200);
    expect(syncDelay({ ...base, moving: true, partnerOnline: false })).toBe(1000);
    expect(syncDelay(base)).toBe(350);
    expect(syncDelay({ ...base, quietMs: 60_000 })).toBe(3000);
    expect(2 * (3_600_000 / syncDelay({ ...base, quietMs: 60_000 }))).toBeLessThanOrEqual(2400);
    expect(syncDelay({ ...base, partnerOnline: false, quietMs: 60_000 })).toBe(3000);
    // every pace, including the heartbeat that skips unchanged writes, stays inside the presence window
    expect(syncDelay({ ...base, quietMs: 60_000 }) + HEARTBEAT_MS).toBeLessThan(PARTNER_TIMEOUT_MS - 2000);
  });
});
