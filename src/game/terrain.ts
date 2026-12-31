/** Island ground: painted once per pixel at load, plus a few small animated water frames. */
import type Phaser from "phaser";
import { hash2, MAP_H, MAP_W, TILE, type TileKind, type WorldMap } from "./map";
import { addTexture, canvas, contact, disc, dither, noise, R, rgb, type Ctx, type RGB } from "./pixels";

const W = MAP_W * TILE, H = MAP_H * TILE;
const KINDS: TileKind[] = ["grass", "path", "water", "bridge", "sand", "hill", "wood"];
const GRASS = 0, PATH = 1, WATER = 2, BRIDGE = 3, SAND = 4, HILL = 5, WOOD = 6;

const GRASS_RAMP = ["#3f8a60", "#4a986a", "#57a675", "#68b581"].map(rgb);
const HILL_RAMP = ["#5fa877", "#70b884", "#82c791", "#97d5a0"].map(rgb);
const SAND_RAMP = ["#d9c38c", "#e6d3a0", "#f0e0b4"].map(rgb);
const WATER_RAMP = ["#8fd3dc", "#62b4d6", "#4794cb", "#3a7ab8", "#30659f"].map(rgb);
const STONE = ["#dfcfab", "#d5c39c", "#e8dcbf", "#cdb98f"].map(rgb);
const MORTAR = rgb("#b5a279"), MOSS = rgb("#8fa06c"), STONE_HI = rgb("#f2e8cf"), STONE_LO = rgb("#bfac82");
const PLANK = ["#b27d4d", "#a87245", "#bb8857"].map(rgb), PLANK_LO = rgb("#7d5233"), PLANK_HI = rgb("#cf9d69"), WOOD_EDGE = rgb("#5f3d29");
const WET = rgb("#c4ab78"), BANK = rgb("#9b8258"), BANK_LO = rgb("#6f6250"), EDGE_GRASS = rgb("#2f7350"), EDGE_PATH = rgb("#a8946a");
const ZELLIGE = ["#2f6db0", "#f4efe2", "#3c9ea3", "#f4efe2", "#d9a24c", "#f4efe2"].map(rgb);

/** The golden inlays that lead from the bridge, around the fountain, to Midnight Hill. */
export const TRAIL: [number, number][] = [[29.5, 35], [29.5, 32], [29.5, 29], [27.5, 27], [27.5, 24], [27.5, 21], [29.5, 19], [29.5, 16], [29.5, 13], [29.5, 10], [29.5, 7], [29.5, 4.5]];
export const CASTLE_TRAIL: [number, number][] = [488, 504, 520, 536, 552, 568].map((x) => [x / TILE, 132 / TILE]);

const WATER_REGIONS = [
  { x: 0, y: 34 * TILE, w: W, h: 7 * TILE },
  { x: 5 * TILE, y: 3 * TILE, w: 6 * TILE, h: 6 * TILE },
];
export const WATER_FRAMES = 6;

export function makeGround(scene: Phaser.Scene, map: WorldMap) {
  const tiles = new Uint8Array(MAP_W * MAP_H);
  map.ground.forEach((row, y) => row.forEach((k, x) => (tiles[y * MAP_W + x] = k === "flowers" ? GRASS : KINDS.indexOf(k))));
  const tileAt = (px: number, py: number) => {
    const tx = Math.max(0, Math.min(MAP_W - 1, Math.floor(px / TILE))), ty = Math.max(0, Math.min(MAP_H - 1, Math.floor(py / TILE)));
    return tiles[ty * MAP_W + tx];
  };

  // --- 1. which material is each pixel? Borders are voted and wobbled, so no tile corner survives.
  const K = new Uint8Array(W * H);
  const votes = new Float32Array(KINDS.length);
  const RING = [[5, 0], [-5, 0], [0, 5], [0, -5], [3.6, 3.6], [-3.6, 3.6], [3.6, -3.6], [-3.6, -3.6]];
  for (let ty = 0; ty < MAP_H; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      const k = tiles[ty * MAP_W + tx];
      let uniform = true;
      for (let j = -1; j <= 1 && uniform; j++) for (let i = -1; i <= 1; i++) if (tileAt((tx + i) * TILE, (ty + j) * TILE) !== k) uniform = false;
      for (let y = ty * TILE; y < (ty + 1) * TILE; y++)
        for (let x = tx * TILE; x < (tx + 1) * TILE; x++) {
          let best = k;
          if (!uniform && k !== BRIDGE && k !== WOOD) {
            const cx = x + (noise(x, y, 9, 21) - 0.5) * 5, cy = y + (noise(x, y, 9, 22) - 0.5) * 5;
            votes.fill(0);
            const c = tileAt(cx, cy);
            votes[c === BRIDGE || c === WOOD ? k : c] += 1.5;
            for (const [ox, oy] of RING) {
              const s = tileAt(cx + ox, cy + oy);
              votes[s === BRIDGE || s === WOOD ? k : s]++;
            }
            for (let i = 0; i < votes.length; i++) if (votes[i] > votes[best]) best = i;
          }
          K[y * W + x] = best;
        }
    }

  // --- 2. distance to the shoreline (both sides), for depth, foam and wet sand
  const D = new Uint8Array(W * H).fill(60);
  const isW = (i: number) => K[i] === WATER || K[i] === BRIDGE || K[i] === WOOD;
  const relax = (i: number, j: number) => {
    const d = isW(i) === isW(j) ? D[j] + 1 : 1;
    if (d < D[i]) D[i] = d;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x) relax(i, i - 1); if (y) relax(i, i - W); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (x < W - 1) relax(i, i + 1); if (y < H - 1) relax(i, i + W); }

  // --- 3. colour
  const [cv, c] = canvas(W, H);
  const img = c.createImageData(W, H);
  const put = (i: number, t: RGB) => { const o = i * 4; img.data[o] = t[0]; img.data[o + 1] = t[1]; img.data[o + 2] = t[2]; img.data[o + 3] = 255; };
  const tone = (ramp: RGB[], v: number, x: number, y: number) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v * ramp.length + dither(x, y) * 0.9)))];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, k = K[i];
      const up = y ? K[i - W] : k, down = y < H - 1 ? K[i + W] : k;
      if (k === GRASS || k === HILL) {
        const v = noise(x, y, 34, 31) * 0.72 + noise(x, y, 9, 32) * 0.28;
        put(i, tone(k === HILL ? HILL_RAMP : GRASS_RAMP, v, x, y));
        if (down !== k && down !== HILL) put(i, EDGE_GRASS); // soft lip over paths and sand
        else if (k === HILL && y < H - 6 && K[i + W * 5] === GRASS) put(i, K[i + W] === HILL && K[i + W * 4] === HILL ? HILL_RAMP[0] : EDGE_GRASS);
        else {
          // short grass blades, two pixels tall
          const h = hash2(x, y >> 1, 40);
          if (h > 0.972) put(i, k === HILL ? HILL_RAMP[y & 1 ? 1 : 3] : GRASS_RAMP[y & 1 ? 1 : 3]);
          else if (h < 0.022) put(i, k === HILL ? HILL_RAMP[0] : GRASS_RAMP[0]);
        }
      } else if (k === PATH) {
        const ex = (x + 0.5 - 480) / 66, ey = (y + 0.5 - 394) / 47, e = Math.sqrt(ex * ex + ey * ey);
        if (e > 0.82 && e < 1.2) {
          // zellige ring around the fountain
          const band = e > 1.15 || e < 0.87;
          const a = (Math.atan2(ey, ex) / Math.PI + 1) * 36;
          const cell = Math.floor(a), f = a - cell;
          put(i, band ? ZELLIGE[0] : f < 0.12 ? MORTAR : ZELLIGE[(cell + (e > 1.01 ? 1 : 0)) % ZELLIGE.length]);
          continue;
        }
        const row = Math.floor(y / 8), off = Math.floor(hash2(row, 3, 50) * 13);
        const cell = Math.floor((x + off) / 13), lx = x + off - cell * 13, ly = y - row * 8;
        const wide = hash2(cell, row, 53) > 0.82; // some stones merge with their neighbour
        if (ly === 0 || (lx === 0 && !wide) || (lx === 1 && ly === 1 && !wide)) put(i, noise(x, y, 12, 54) > 0.74 ? MOSS : MORTAR);
        else if (ly === 1) put(i, STONE_HI);
        else if (ly === 7 || (lx === 12 && !wide)) put(i, STONE_LO);
        else put(i, STONE[Math.floor(hash2(cell, row, 52) * STONE.length)]);
        if (up === GRASS || up === HILL) put(i, EDGE_PATH);
        else if (down === GRASS || down === HILL || down === SAND) put(i, EDGE_PATH);
      } else if (k === SAND) {
        const d = D[i];
        if (d <= 3) put(i, WET);
        else if (d <= 6 && dither(x, y) > -0.1) put(i, SAND_RAMP[0]);
        else put(i, tone(SAND_RAMP, noise(x, y, 18, 33) * 0.9 + 0.05, x, y));
        if (hash2(x, y, 41) > 0.988) put(i, SAND_RAMP[0]);
      } else if (k === WATER) {
        const l1 = y > 0 && !isW(i - W), l2 = y > 1 && !isW(i - W * 2), l3 = y > 2 && !isW(i - W * 3);
        if (l1 || l2) put(i, BANK);
        else if (l3) put(i, BANK_LO);
        else put(i, tone(WATER_RAMP, Math.min(0.99, D[i] / 34 + (noise(x, y, 22, 34) - 0.45) * 0.45), x, y));
      } else {
        // bridge and pier planks: long boards with staggered joints, nail heads and worn centres
        const row = Math.floor(y / 5), ly = y - row * 5;
        const joint = (x + Math.floor(hash2(row, 7, 60) * 40)) % 40;
        if (ly === 4 || joint === 0) put(i, PLANK_LO);
        else if (ly === 0) put(i, PLANK_HI);
        else put(i, PLANK[Math.floor(hash2(Math.floor((x + row * 17) / 40), row, 61) * PLANK.length)]);
        if (ly === 2 && (joint === 2 || joint === 38)) put(i, PLANK_LO);
        if (k === WOOD && [up, down, x ? K[i - 1] : k, x < W - 1 ? K[i + 1] : k].some((q) => q === GRASS)) put(i, WOOD_EDGE);
      }
    }
  c.putImageData(img, 0, 0);

  // --- 4. hand-placed character: flowers, tufts, pebbles, railings, inlays, shadows
  decorate(c, map);
  addTexture(scene, "ground", cv);

  // --- 5. animated water: foam breathing on the shore and drifting glints
  WATER_REGIONS.forEach((r, ri) => {
    for (let f = 0; f < WATER_FRAMES; f++) {
      const [wc, w] = canvas(r.w, r.h);
      const wi = w.createImageData(r.w, r.h);
      for (let y = 0; y < r.h; y++)
        for (let x = 0; x < r.w; x++) {
          const gx = r.x + x, gy = r.y + y, i = gy * W + gx;
          if (K[i] !== WATER) continue;
          const d = D[i], o = (y * r.w + x) * 4;
          const reach = 4.2 + 1.9 * Math.sin((f / WATER_FRAMES) * Math.PI * 2 + gx * 0.045 + noise(gx, gy, 26, 70) * 5);
          let a = 0;
          if (d > 3 || gy < 100) {
            if (Math.abs(d - reach) < 0.8) a = 215;
            else if (d < reach) a = 70;
          }
          const row = Math.floor(gy / 7), shift = Math.floor(hash2(row, 1, 71) * 60) + f * (row & 1 ? 1 : -1);
          const cell = Math.floor((gx + shift) / 30), lx = (((gx + shift) % 30) + 30) % 30;
          if (gy - row * 7 === 3 && d > 9 && hash2(cell, row, 72) > 0.52) {
            const len = 3 + Math.floor(hash2(cell, row, 73) * 7), grow = Math.abs(((f + cell) % WATER_FRAMES) - 3);
            if (lx >= 6 && lx < 6 + len - grow) a = 105;
          }
          if (a) { wi.data[o] = 226; wi.data[o + 1] = 246; wi.data[o + 2] = 250; wi.data[o + 3] = a; }
        }
      w.putImageData(wi, 0, 0);
      addTexture(scene, `water-${ri}-${f}`, wc);
    }
  });
  return WATER_REGIONS;
}

function flower(c: Ctx, x: number, y: number, col: string) {
  R(c, "#2f7350", x + 1, y + 3, 1, 2);
  R(c, col, x + 1, y, 1, 3);
  R(c, col, x, y + 1, 3, 1);
  R(c, "#f5c95c", x + 1, y + 1, 1, 1);
}

function decorate(c: Ctx, map: WorldMap) {
  const PETALS = ["#ffb6d3", "#fff4d6", "#ffffff", "#c9b6ff", "#ff9a8a"];
  for (let ty = 0; ty < MAP_H; ty++)
    for (let tx = 0; tx < MAP_W; tx++) {
      const k = map.ground[ty][tx], x = tx * TILE, y = ty * TILE;
      const h = (i: number) => hash2(tx, ty, 200 + i);
      if (k === "flowers") {
        // each patch keeps one main colour, so meadows read as planted rather than as noise
        const main = Math.floor(noise(x, y, 60, 90) * PETALS.length);
        for (let i = 0; i < 4; i++) flower(c, x + 1 + Math.floor(h(i) * 12), y + 1 + Math.floor(h(i + 10) * 10), PETALS[h(i + 20) > 0.7 ? (main + 1) % PETALS.length : main]);
      }
      if (map.solid[ty][tx]) continue;
      const meadow = noise(x, y, 48, 91);
      if ((k === "grass" || k === "hill") && h(1) < meadow * 0.62) {
        // tuft: three blades with a lit tip
        const px = x + 2 + Math.floor(h(2) * 9), py = y + 3 + Math.floor(h(3) * 8);
        const dark = k === "hill" ? "#5fa877" : "#35805a", lit = k === "hill" ? "#b3e6b2" : "#86cd98";
        R(c, dark, px, py + 1, 1, 3); R(c, dark, px + 2, py, 1, 4); R(c, dark, px + 4, py + 1, 1, 3);
        R(c, lit, px + 2, py, 1, 1); R(c, lit, px, py + 1, 1, 1);
      }
      if (k === "grass" && h(4) > 0.93 && meadow > 0.62) {
        const px = x + 1 + Math.floor(h(12) * 7), py = y + 1 + Math.floor(h(13) * 9); // mushroom pair
        R(c, "#f3e6cf", px + 1, py + 2, 2, 3); R(c, "#d9605e", px, py, 4, 2); R(c, "#ffffff", px + 1, py, 1, 1);
        R(c, "#f3e6cf", px + 6, py + 3, 1, 2); R(c, "#d9605e", px + 5, py + 2, 3, 1);
      }
      if (k === "grass" && h(5) > 0.97) { const px = x + 2 + Math.floor(h(14) * 9), py = y + 3 + Math.floor(h(15) * 9); R(c, "#8d8aa0", px, py + 1, 4, 2); R(c, "#b9b6ca", px, py, 3, 1); }
      if (k === "sand" && h(6) > 0.72) {
        const px = x + 3 + Math.floor(h(7) * 9), py = y + 5 + Math.floor(h(8) * 5);
        R(c, "#fbeede", px, py, 3, 2); R(c, "#e0a48f", px + 1, py, 1, 2);
      }
    }

  // bridge: side rails, posts and rope; the pier only gets posts
  const rail = (x: number, y0: number, y1: number) => {
    R(c, "#5f3d29", x, y0, 3, y1 - y0);
    R(c, "#8d5d3b", x, y0, 1, y1 - y0);
    for (let y = y0; y < y1; y += 16) { R(c, "#4b2f22", x - 1, y - 3, 5, 7); R(c, "#d49f68", x - 1, y - 4, 5, 2); }
  };
  rail(28 * TILE, 35 * TILE + 4, 41 * TILE - 2);
  rail(32 * TILE - 3, 35 * TILE + 4, 41 * TILE - 2);
  for (const x of [47 * TILE, 51 * TILE - 4]) for (let y = 36 * TILE; y <= 38 * TILE + 8; y += 20) { R(c, "#4b2f22", x, y - 5, 4, 9); R(c, "#d49f68", x, y - 6, 4, 2); }
  R(c, "#5f3d29", 47 * TILE, 39 * TILE - 3, 4 * TILE, 3);

  // golden inlays: a small eight-point star set into the paving
  for (const [tx, ty] of [...TRAIL, ...CASTLE_TRAIL]) {
    const x = Math.round(tx * TILE), y = Math.round(ty * TILE);
    for (let i = 4; i >= 0; i--) { R(c, i === 4 ? "#b99a63" : "#dcae5c", x - i, y - (4 - i), i * 2 + 1, (4 - i) * 2 + 1); }
    R(c, "#b99a63", x - 2, y - 2, 1, 1); R(c, "#b99a63", x + 2, y - 2, 1, 1); R(c, "#b99a63", x - 2, y + 2, 1, 1); R(c, "#b99a63", x + 2, y + 2, 1, 1);
    R(c, "#fff0b8", x, y - 1, 1, 3); R(c, "#fff0b8", x - 1, y, 3, 1);
  }

  // contact shadows and fallen blossom
  for (const o of map.objects) {
    const cx = o.tx * TILE + (o.w * TILE) / 2, by = (o.ty + o.h) * TILE;
    if (o.kind === "building") { R(c, "rgba(24,28,58,.22)", o.tx * TILE - 2, by - 1, o.w * TILE + 5, 4); continue; }
    if (o.kind === "tree" || o.kind === "pine" || o.kind === "sakura") contact(c, cx + 1, by - 2, o.kind === "sakura" ? 15 : 10, 4.5, 0.24);
    if (o.kind === "lamp" || o.kind === "sign") contact(c, cx + 1, by - 1, 6, 2.6);
    if (o.kind === "rock" || o.kind === "bush" || o.kind === "jasmine") contact(c, cx, by - 1, 8, 3);
    if (o.kind === "sakura")
      for (let i = 0; i < 16; i++) {
        const a = hash2(o.tx, i, 210) * 6.3, d = 6 + hash2(o.ty, i, 211) * 24;
        R(c, i % 3 ? "#ffc4da" : "#f59dbd", cx + Math.cos(a) * d, by + Math.sin(a) * d * 0.55, i % 2 ? 2 : 1, 1);
      }
  }
  // lily pads
  for (const [x, y] of [[112, 84], [138, 106], [124, 118]]) {
    disc(c, "#2f7f5c", x, y, 5, 3); disc(c, "#54a878", x - 1, y - 1, 3, 1.6);
    R(c, "#ffd1e2", x + 1, y - 2, 3, 2); R(c, "#ffffff", x + 2, y - 3, 1, 2);
  }
}
