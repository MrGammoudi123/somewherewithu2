/**
 * World map for "Somewhere With You" — the Island of Lanterns.
 * Pure data + helpers (no Phaser imports) so it can be unit tested and shared
 * with the server later (authoritative collision).
 */

export const TILE = 16;
export const MAP_W = 60;
export const MAP_H = 44;

export type TileKind =
  | "grass"
  | "flowers"
  | "path"
  | "water"
  | "bridge"
  | "sand"
  | "hill"
  | "wood";

export type ObjectKind =
  | "tree"
  | "sakura"
  | "pine"
  | "fountain"
  | "lamp"
  | "bench"
  | "building"
  | "hedge"
  | "rock"
  | "bush"
  | "plot"
  | "sign"
  | "reed"
  | "jasmine"
  | "picnic"
  | "boat";

export type MapObject = {
  kind: ObjectKind;
  tx: number; // tile origin x
  ty: number; // tile origin y (top-left of the footprint)
  w: number; // footprint tiles
  h: number;
  variant?: string; // building style
  label?: string;
};

export type Zone = {
  id: string; // display names live in src/i18n/tn.ts
  x0: number;
  y0: number;
  x1: number;
  y1: number; // inclusive tile rect
};

export const ZONES: Zone[] = [
  { id: "arrival", x0: 24, y0: 31, x1: 35, y1: 43 },
  { id: "plaza", x0: 21, y0: 18, x1: 38, y1: 30 },
  { id: "cafe", x0: 4, y0: 17, x1: 19, y1: 28 },
  { id: "cinema", x0: 40, y0: 17, x1: 56, y1: 28 },
  { id: "garden", x0: 3, y0: 3, x1: 19, y1: 14 },
  { id: "home", x0: 40, y0: 3, x1: 56, y1: 14 },
  { id: "pier", x0: 44, y0: 29, x1: 54, y1: 39 },
  { id: "gallery", x0: 64, y0: 0, x1: 80, y1: 12 },
  { id: "hill", x0: 22, y0: 1, x1: 37, y1: 12 },
];

export const SPAWNS = {
  host: { tx: 29.5, ty: 33 }, // waiting at the north end of the bridge
  guest: { tx: 29.5, ty: 41 }, // arriving from the south shore
};

export const HILL_SUMMIT = { tx: 29.5, ty: 4.5 };

export type WorldMap = {
  ground: TileKind[][];
  objects: MapObject[];
  solid: boolean[][];
};

function fillRect(g: TileKind[][], x0: number, y0: number, x1: number, y1: number, k: TileKind) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y]?.[x] !== undefined) g[y][x] = k;
}

/** Deterministic pseudo random so every client builds the identical world. */
export function hash2(x: number, y: number, seed = 7): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1597334677)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 10000) / 10000;
}

export function buildMap(): WorldMap {
  const g: TileKind[][] = Array.from({ length: MAP_H }, () => Array<TileKind>(MAP_W).fill("grass"));
  const objects: MapObject[] = [];

  // scattered flowers
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) if (hash2(x, y) > 0.93) g[y][x] = "flowers";

  // --- river across the south, with the island's arrival bridge
  fillRect(g, 0, 36, MAP_W - 1, 39, "water");
  fillRect(g, 0, 35, MAP_W - 1, 35, "sand");
  fillRect(g, 0, 40, MAP_W - 1, 40, "sand");
  fillRect(g, 28, 35, 31, 40, "bridge");
  fillRect(g, 0, 41, MAP_W - 1, MAP_H - 1, "grass");
  fillRect(g, 26, 41, 33, 43, "path");

  // --- main avenue: bridge -> plaza -> hill
  fillRect(g, 28, 31, 31, 34, "path");
  fillRect(g, 28, 8, 31, 30, "path");
  // plaza
  fillRect(g, 22, 19, 37, 29, "path");
  // hill (a gently terraced rise)
  fillRect(g, 23, 2, 36, 12, "hill");
  fillRect(g, 28, 2, 31, 12, "path");
  fillRect(g, 26, 3, 33, 5, "path");

  // branch roads
  fillRect(g, 12, 23, 21, 24, "path"); // west to cafe
  fillRect(g, 38, 23, 47, 24, "path"); // east to cinema
  fillRect(g, 11, 12, 12, 23, "path"); // cafe road north to garden
  fillRect(g, 11, 9, 19, 10, "path"); // garden interior path
  fillRect(g, 47, 12, 48, 23, "path"); // cinema road north to home
  fillRect(g, 38, 9, 47, 10, "path"); // home entrance

  // quiet pier: a lane down from the cinema road, then planks out over the water
  fillRect(g, 48, 25, 49, 34, "path");
  fillRect(g, 47, 35, 50, 38, "wood");

  // garden pond & lawn
  fillRect(g, 6, 4, 9, 7, "water");
  fillRect(g, 14, 5, 17, 7, "flowers");
  for (let y = 3; y <= 13; y++) for (let x = 3; x <= 19; x++) if (g[y][x] === "grass" && hash2(x, y, 3) > 0.55) g[y][x] = "flowers";
  // home yard
  fillRect(g, 42, 11, 54, 12, "wood");

  const solid: boolean[][] = Array.from({ length: MAP_H }, () => Array<boolean>(MAP_W).fill(false));
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (g[y][x] === "water") solid[y][x] = true;

  const add = (o: MapObject, blocks = true) => {
    objects.push(o);
    if (!blocks) return;
    for (let y = o.ty; y < o.ty + o.h; y++) for (let x = o.tx; x < o.tx + o.w; x++) if (solid[y]) solid[y][x] = true;
  };

  // --- buildings (door is the bottom-centre tile and stays walkable)
  const building = (tx: number, ty: number, w: number, h: number, variant: string, label: string) => {
    objects.push({ kind: "building", tx, ty, w, h, variant, label });
    for (let y = ty; y < ty + h; y++)
      for (let x = tx; x < tx + w; x++) {
        const isDoor = y === ty + h - 1 && x === tx + Math.floor(w / 2);
        if (!isDoor) solid[y][x] = true;
      }
  };
  building(8, 18, 8, 5, "cafe", "Midnight Café");
  building(43, 18, 9, 5, "cinema", "Private Cinema");
  building(44, 4, 7, 6, "home", "Our Home");
  // path tiles in front of doors
  fillRect(g, 11, 23, 12, 24, "path");
  fillRect(g, 47, 23, 48, 24, "path");
  fillRect(g, 47, 10, 48, 10, "path");

  // --- plaza fountain (centre), benches, lamps
  add({ kind: "fountain", tx: 28, ty: 23, w: 4, h: 3 });
  for (const [bx, by] of [[24, 21], [34, 21], [24, 27], [34, 27]]) add({ kind: "bench", tx: bx, ty: by, w: 2, h: 1 });
  for (const [lx, ly] of [[22, 19], [37, 19], [22, 29], [37, 29], [27, 31], [32, 31], [27, 34], [32, 34], [27, 12], [32, 12], [27, 7], [32, 7]]) add({ kind: "lamp", tx: lx, ty: ly, w: 1, h: 1 });
  // bridge lanterns
  for (const ly of [36, 39]) {
    add({ kind: "lamp", tx: 27, ty: ly, w: 1, h: 1 });
    add({ kind: "lamp", tx: 32, ty: ly, w: 1, h: 1 });
  }

  // --- garden: hedges with an opening, sakura, benches
  for (let x = 3; x <= 19; x++) {
    if (x < 10 || x > 12) add({ kind: "hedge", tx: x, ty: 14, w: 1, h: 1 });
    add({ kind: "hedge", tx: x, ty: 2, w: 1, h: 1 });
  }
  for (let y = 3; y <= 13; y++) {
    add({ kind: "hedge", tx: 2, ty: y, w: 1, h: 1 });
    add({ kind: "hedge", tx: 20, ty: y, w: 1, h: 1 });
  }
  add({ kind: "plot", tx: 14, ty: 8, w: 2, h: 1 }); // the shared tree (M007.2)
  add({ kind: "sakura", tx: 4, ty: 10, w: 2, h: 1 });
  add({ kind: "sakura", tx: 17, ty: 4, w: 2, h: 1 });
  add({ kind: "bench", tx: 6, ty: 9, w: 2, h: 1 });

  // --- cinema / cafe / home decorations
  add({ kind: "lamp", tx: 10, ty: 24, w: 1, h: 1 });
  add({ kind: "lamp", tx: 14, ty: 24, w: 1, h: 1 });
  add({ kind: "lamp", tx: 46, ty: 24, w: 1, h: 1 });
  add({ kind: "lamp", tx: 50, ty: 24, w: 1, h: 1 });
  add({ kind: "bush", tx: 43, ty: 10, w: 1, h: 1 });
  add({ kind: "bush", tx: 51, ty: 10, w: 1, h: 1 });

  add({ kind: "jasmine", tx: 42, ty: 9, w: 1, h: 1 });
  add({ kind: "jasmine", tx: 52, ty: 9, w: 1, h: 1 });

  // --- pier, signposts and a picnic in the west meadow
  add({ kind: "lamp", tx: 46, ty: 34, w: 1, h: 1 });
  add({ kind: "lamp", tx: 51, ty: 34, w: 1, h: 1 });
  add({ kind: "bench", tx: 52, ty: 32, w: 2, h: 1 });
  add({ kind: "boat", tx: 51, ty: 37, w: 2, h: 1 });
  add({ kind: "sign", tx: 20, ty: 25, w: 1, h: 1, variant: "cafe" });
  add({ kind: "sign", tx: 39, ty: 25, w: 1, h: 1, variant: "cinema" });
  add({ kind: "sign", tx: 50, ty: 26, w: 1, h: 1, variant: "pier" });
  add({ kind: "sign", tx: 13, ty: 16, w: 1, h: 1, variant: "garden" });
  add({ kind: "sign", tx: 46, ty: 14, w: 1, h: 1, variant: "home" });
  add({ kind: "picnic", tx: 9, ty: 31, w: 3, h: 2 }, false);
  for (const [rx, ry] of [[3, 35], [9, 35], [17, 35], [22, 35], [37, 35], [42, 35], [55, 35], [5, 40], [14, 40], [21, 40], [38, 40], [45, 40], [53, 40]]) add({ kind: "reed", tx: rx, ty: ry, w: 1, h: 1 }, false);

  // --- hill: summit lanterns + pines framing the view
  add({ kind: "lamp", tx: 26, ty: 3, w: 1, h: 1 });
  add({ kind: "lamp", tx: 33, ty: 3, w: 1, h: 1 });
  add({ kind: "bench", tx: 28, ty: 2, w: 2, h: 1 });
  add({ kind: "bench", tx: 30, ty: 2, w: 2, h: 1 });

  // Library facade at the eastern edge of Midnight Hill; the door is used from outside.
  fillRect(g, 29, 7, 36, 8, "path");
  for (let y = 4; y <= 6; y++) for (let x = 34; x <= 36; x++) solid[y][x] = true;

  // --- forest ring around the island (kept off the paths)
  const keepClear = (x: number, y: number) => x >= 7 && x <= 13 && y >= 29 && y <= 34; // picnic lawn
  const protectedTile = (x: number, y: number) => keepClear(x, y) || g[y][x] === "path" || g[y][x] === "bridge" || g[y][x] === "wood" || solid[y][x];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const edge = x < 2 || x > MAP_W - 3 || y < 1;
      const r = hash2(x, y, 11);
      const zoneTile = ZONES.some((z) => x >= z.x0 - 1 && x <= z.x1 + 1 && y >= z.y0 - 1 && y <= z.y1 + 1);
      if (g[y][x] === "water" || g[y][x] === "sand" || g[y][x] === "bridge") continue;
      if (protectedTile(x, y)) continue;
      if ((edge && r > 0.35) || (!zoneTile && r > 0.9 && y < 35)) {
        const kind: ObjectKind = r > 0.96 ? "sakura" : r > 0.62 ? "pine" : "tree";
        const w = kind === "sakura" ? 2 : 1;
        if (x + w > MAP_W || solid[y][x + (w - 1)] || (w === 2 && protectedTile(x + 1, y))) continue;
        add({ kind, tx: x, ty: y, w, h: 1 });
      }
    }
  }
  // small rocks along the shoreline
  for (let x = 2; x < MAP_W - 2; x += 5) {
    const y = 41 + Math.floor(hash2(x, 2) * 2);
    if (!solid[y][x] && g[y][x] === "grass" && !(x > 24 && x < 35)) add({ kind: "rock", tx: x, ty: y, w: 1, h: 1 });
  }

  // keep the spawn plaza open
  return { ground: g, objects, solid };
}

export function zoneAt(tx: number, ty: number): Zone | undefined {
  // earlier entries in ZONES win (arrival before plaza etc.)
  return ZONES.find((z) => tx >= z.x0 && tx <= z.x1 && ty >= z.y0 && ty <= z.y1);
}

export function isSolidAt(map: WorldMap, px: number, py: number): boolean {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
  return map.solid[ty][tx];
}

/** Feet hitbox (8x5) collision test used by the player controller. */
export function collides(map: WorldMap, x: number, y: number): boolean {
  const hw = 4;
  return (
    isSolidAt(map, x - hw, y - 4) ||
    isSolidAt(map, x + hw - 0.01, y - 4) ||
    isSolidAt(map, x - hw, y + 0.5) ||
    isSolidAt(map, x + hw - 0.01, y + 0.5)
  );
}

/** Flood-fill reachability over walkable tiles — used by QA tests. */
export function reachable(map: WorldMap, from: { tx: number; ty: number }): Set<string> {
  const seen = new Set<string>();
  const stack = [[Math.floor(from.tx), Math.floor(from.ty)]];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    const key = `${x},${y}`;
    if (seen.has(key) || x < 0 || y < 0 || x >= MAP_W || y >= MAP_H || map.solid[y][x]) continue;
    seen.add(key);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return seen;
}
