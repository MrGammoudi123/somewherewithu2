import { describe, expect, it } from "vitest";
import { buildMap, collides, HILL_SUMMIT, MAP_H, MAP_W, reachable, SPAWNS, TILE, zoneAt } from "../../src/game/map";

const map = buildMap();

describe("world map", () => {
  it("has the expected dimensions", () => {
    expect(map.ground.length).toBe(MAP_H);
    expect(map.ground[0].length).toBe(MAP_W);
  });

  it("is deterministic (all clients build the same world)", () => {
    const again = buildMap();
    expect(JSON.stringify(again.solid)).toBe(JSON.stringify(map.solid));
    expect(again.objects.length).toBe(map.objects.length);
  });

  it("never spawns a player inside a wall", () => {
    for (const s of Object.values(SPAWNS)) {
      expect(collides(map, s.tx * TILE, s.ty * TILE)).toBe(false);
    }
  });

  it("lets the arriving player reach all seven locations (no broken collision)", () => {
    const seen = reachable(map, SPAWNS.guest);
    const targets: Record<string, [number, number]> = {
      "arrival bridge (host side)": [SPAWNS.host.tx, SPAWNS.host.ty],
      plaza: [24, 24],
      "cafe door": [12, 23],
      "cinema door": [47, 23],
      "garden gate": [11, 12],
      "garden pond side": [11, 6],
      "home door": [47, 10],
      "midnight hill summit": [HILL_SUMMIT.tx, HILL_SUMMIT.ty],
    };
    for (const [name, [tx, ty]] of Object.entries(targets)) {
      expect(seen.has(`${Math.floor(tx)},${Math.floor(ty)}`), `${name} unreachable`).toBe(true);
    }
  });

  it("host and guest spawn on the two sides of the bridge", () => {
    expect(zoneAt(Math.floor(SPAWNS.host.tx), Math.floor(SPAWNS.host.ty))?.id).toBe("arrival");
    expect(SPAWNS.guest.ty).toBeGreaterThan(SPAWNS.host.ty);
  });

  it("keeps water impassable", () => {
    expect(collides(map, 5 * TILE, 37 * TILE)).toBe(true);
  });
});
