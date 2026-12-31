/** The private cinema, drawn in code at the same 16 px scale as the rest of the island. */
import type Phaser from "phaser";
import { hash2 } from "./map";
import { addTexture, canvas, contact, disc, dither, outline, R, rgb, shade, type Ctx } from "./pixels";
import { CINEMA_ROWS, CINEMA_SCREEN, ROOMS } from "./rooms";

const INK = rgb("#1b0d24");
const GOLD = "#d9a24c", GOLD_LIT = "#f0c46e", GOLD_DARK = "#8a5a2c";
const VELVET = "#8e2340", VELVET_LIT = "#b83553", VELVET_DARK = "#5e1730";
const WOOD = "#6a3d2c", WOOD_LIT = "#94643f", DARK = "#241420";

/** Vertical folds, lit from the left. */
function pleats(c: Ctx, x: number, y: number, w: number, h: number, base: string, period: number) {
  const tones = [-0.34, -0.14, 0, 0.12, 0.26, 0.1, -0.02, -0.18, -0.28].map((k) => shade(base, k));
  for (let i = 0; i < w; i++) R(c, tones[Math.floor(((i % period) / period) * tones.length)], x + i, y, 1, h);
}

function reel(c: Ctx, x: number, y: number, r: number) {
  disc(c, DARK, x, y, r + 1, r + 1); disc(c, "#cfc6d6", x, y, r, r); disc(c, "#8d8296", x, y, r - 2, r - 2);
  for (let a = 0; a < 5; a++) R(c, DARK, x - 1 + Math.cos(a * 1.257) * (r - 2.5), y - 1 + Math.sin(a * 1.257) * (r - 2.5), 2, 2);
  R(c, GOLD_LIT, x - 1, y - 1, 2, 2);
}

/** Cushion and armrests; the velvet back is a separate sprite drawn over whoever sits. */
function seatPan(c: Ctx, x: number, y: number, w: number) {
  contact(c, x, y + 5, w / 2 + 3, 4, 0.34);
  R(c, "#3a0f20", x - w / 2, y - 13, w, 16); R(c, VELVET, x - w / 2 + 1, y - 12, w - 2, 13); R(c, VELVET_LIT, x - w / 2 + 1, y - 12, w - 2, 2);
}
function armRest(c: Ctx, x: number, y: number) {
  R(c, DARK, x - 2, y - 10, 5, 16); R(c, WOOD, x - 1, y - 9, 3, 13); R(c, WOOD_LIT, x - 1, y - 9, 3, 2);
}

function room(scene: Phaser.Scene) {
  const { w: W, h: H } = ROOMS["cinema-in"], [cv, c] = canvas(W, H), s = CINEMA_SCREEN;
  R(c, "#120a1c", 0, 0, W, H);
  R(c, "#4c1d38", 3, 3, W - 6, H - 6); R(c, "#7e3256", 3, 3, W - 6, 2);

  // --- back wall: deep plum panels under a gilded cornice
  R(c, "#2c1330", 8, 8, W - 16, 140);
  for (let x = 12; x < W - 14; x += 18) { R(c, "#37183b", x, 14, 12, 112); R(c, "#4b2350", x, 14, 1, 112); R(c, "#4b2350", x, 14, 12, 1); R(c, "#1f0c24", x + 11, 14, 1, 112); R(c, "#1f0c24", x, 125, 12, 1); }
  R(c, GOLD_DARK, 8, 8, W - 16, 3); R(c, GOLD_LIT, 8, 8, W - 16, 1);

  // --- the screen in its gilded frame
  R(c, "#150a16", s.x - 6, s.y - 6, s.w + 12, s.h + 12);
  R(c, GOLD, s.x - 5, s.y - 5, s.w + 10, s.h + 10);
  R(c, GOLD_LIT, s.x - 5, s.y - 5, s.w + 10, 1); R(c, GOLD_LIT, s.x - 5, s.y - 5, 1, s.h + 10); R(c, GOLD_DARK, s.x - 5, s.y + s.h + 4, s.w + 10, 1);
  for (let x = s.x; x < s.x + s.w - 2; x += 9) { R(c, GOLD_DARK, x, s.y - 4, 3, 1); R(c, GOLD_DARK, x, s.y + s.h + 2, 3, 1); }
  R(c, "#2a1420", s.x - 2, s.y - 2, s.w + 4, s.h + 4);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const d = Math.hypot((x - s.w / 2) / s.w, (y - s.h / 2) / s.h) + dither(x, y) * 0.1;
    R(c, d < 0.22 ? "#1d1939" : d < 0.4 ? "#18142f" : "#120f25", s.x + x, s.y + y, 1, 1);
  }

  // --- heavy side drapes, tied back with gold cords, and two sconces
  for (const side of [0, 1]) {
    for (let y = 11; y < 144; y++) {
      const w = y < 62 ? 42 : y < 94 ? 42 - Math.round((y - 62) * 0.56) : y < 101 ? 24 : 24 + Math.round((y - 101) * 0.36);
      for (let i = 0; i < w; i++) {
        const k = Math.floor((i / w) * 42) % 9; // the folds squeeze together at the waist
        R(c, k < 2 ? VELVET_DARK : k < 4 ? VELVET : k < 5 ? VELVET_LIT : k < 7 ? VELVET : "#701c35", side ? W - 9 - i : 8 + i, y, 1, 1);
      }
      if (y > 62) R(c, "rgba(20,0,12,.35)", side ? W - 8 - w : 7 + w, y, 1, 1);
    }
    const tie = side ? W - 32 : 8;
    R(c, GOLD_DARK, tie, 94, 24, 6); R(c, GOLD, tie, 94, 24, 4); R(c, GOLD_LIT, tie, 94, 24, 1);
    const knot = side ? W - 31 : 31;
    disc(c, GOLD, knot, 100, 3, 3); R(c, GOLD_LIT, knot - 1, 102, 2, 7); R(c, GOLD_DARK, knot - 2, 108, 4, 2);
    const sx = side ? W - 55 : 54;
    R(c, GOLD_DARK, sx - 2, 58, 5, 2); R(c, GOLD, sx - 1, 52, 3, 6); disc(c, "#ffdf9a", sx + 0.5, 49, 2.6, 4); R(c, "#fff6cf", sx, 47, 1, 3);
  }

  // --- a low wooden stage with footlights
  R(c, "#3a2030", 8, 132, W - 16, 3);
  R(c, "#5d3426", 8, 135, W - 16, 9);
  for (let x = 16; x < W - 8; x += 23) R(c, "#46261e", x, 135, 1, 9);
  R(c, "#8e5a3c", 8, 135, W - 16, 1);
  R(c, GOLD_DARK, 8, 143, W - 16, 2); R(c, DARK, 8, 145, W - 16, 2);
  for (let x = 64; x <= W - 64; x += 32) { R(c, DARK, x - 4, 138, 9, 4); disc(c, "#ffd27a", x + 0.5, 138, 3, 2); R(c, "#fff1b8", x - 1, 137, 3, 1); }

  // --- carpet with a woven motif, a crimson aisle and floor lights
  R(c, "#2f1838", 8, 147, W - 16, H - 155);
  for (let y = 147; y < H - 8; y++) for (let x = 8; x < W - 8; x++) {
    const u = (x + y) % 16, v = (x - y + 640) % 16;
    if (u === 0 || v === 0) R(c, "#3c2147", x, y, 1, 1);
    else if (u === 8 && v === 8) R(c, "#a0605a", x, y, 1, 1);
    else if (hash2(x, y, 501) > 0.93) R(c, "#371c42", x, y, 1, 1);
  }
  R(c, "rgba(10,0,20,.35)", 8, 147, W - 16, 4);
  R(c, "#6b1c38", 146, 147, 28, H - 155);
  R(c, GOLD_DARK, 146, 147, 2, H - 155); R(c, GOLD_DARK, 172, 147, 2, H - 155);
  for (let y = 154; y < H - 18; y += 13) { R(c, "#8e2a4a", 156, y + 2, 8, 2); R(c, "#8e2a4a", 158, y, 4, 6); R(c, GOLD, 159, y + 2, 2, 2); }
  for (let y = 153; y <= H - 18; y += 19) for (const x of [142, 176]) { R(c, "#160a18", x - 1, y - 1, 4, 3); R(c, "#ffd27a", x, y, 2, 1); }

  // --- seats: the love sofa for two, armchairs beside it, a back row
  seatPan(c, 160, CINEMA_ROWS.front, 46);
  for (const x of [135, 185]) armRest(c, x, CINEMA_ROWS.front);
  R(c, VELVET_DARK, 159, CINEMA_ROWS.front - 12, 2, 12);
  for (const x of [103, 217]) { seatPan(c, x, CINEMA_ROWS.front, 20); armRest(c, x - 11, CINEMA_ROWS.front); armRest(c, x + 11, CINEMA_ROWS.front); }
  for (const x of [92, 118, 202, 228]) seatPan(c, x, CINEMA_ROWS.back, 20);
  for (const x of [79, 105, 131, 189, 215, 241]) armRest(c, x, CINEMA_ROWS.back);

  // --- popcorn cart, glass full to the top
  contact(c, 286, 195, 22, 5, 0.35);
  for (const x of [274, 298]) { disc(c, DARK, x, 190, 5, 5); disc(c, GOLD, x, 190, 2.5, 2.5); R(c, DARK, x - 1, 189, 2, 2); }
  R(c, DARK, 267, 168, 39, 20);
  for (let i = 0; i < 7; i++) R(c, i % 2 ? "#fff3e4" : "#c8283f", 268 + i * 5.3, 169, 6, 18);
  R(c, GOLD, 267, 168, 39, 2); R(c, GOLD_DARK, 267, 186, 39, 2);
  R(c, DARK, 269, 148, 35, 20); R(c, "#2e4a6c", 270, 149, 33, 18);
  R(c, "#f2cf7e", 271, 157, 31, 9);
  for (let i = 0; i < 90; i++) { const x = 272 + (i % 15) * 2 + hash2(i, 1, 502) * 2, y = 153 + Math.floor(i / 15) * 2.4 + hash2(i, 2, 502) * 2 + (i < 15 ? hash2(i, 5, 502) * 2 : 0); disc(c, i % 4 ? "#ffe9a8" : "#fff8e0", x, y, 1.6, 1.4); if (i % 6 === 0) R(c, "#e8b04a", x, y, 1, 1); }
  R(c, "rgba(255,255,255,.4)", 272, 150, 2, 14); R(c, "rgba(255,255,255,.22)", 276, 150, 1, 10);
  for (let i = 0; i < 8; i++) { const col = i % 2 ? "#fff3e4" : "#c8283f"; R(c, col, 266 + i * 5, 141, 5, 6); disc(c, col, 268.5 + i * 5, 147, 2.6, 2.2); }
  R(c, GOLD, 266, 140, 40, 2);
  for (let i = 0; i < 9; i++) R(c, "#ffe9a8", 250 + hash2(i, 3, 503) * 20, 193 + hash2(i, 4, 503) * 8, 2, 1);

  // --- film cabinet: reels and tins, a clapperboard on top
  contact(c, 30, 190, 22, 5, 0.35);
  R(c, DARK, 11, 146, 39, 45); R(c, WOOD, 12, 147, 37, 43); R(c, WOOD_LIT, 12, 147, 37, 2);
  for (const y of [163, 178]) { R(c, "#3b2530", 14, y, 33, 2); R(c, WOOD_LIT, 14, y - 1, 33, 1); }
  reel(c, 22, 156, 6); reel(c, 39, 156, 6);
  ["#2f6db0", "#c8283f", "#d9a24c", "#3c9ea3", "#7a55ad", "#fff3e4"].forEach((col, i) => { R(c, col, 15 + i * 5.3, 167 + (i % 2), 4, 11 - (i % 2)); R(c, shade(col, 0.3), 15 + i * 5.3, 167 + (i % 2), 1, 11 - (i % 2)); });
  reel(c, 22, 184, 4); R(c, "#c8283f", 30, 181, 14, 8); R(c, "#fff3e4", 33, 184, 8, 1);
  R(c, DARK, 18, 137, 20, 10); R(c, "#2c2744", 19, 141, 18, 5); for (let i = 0; i < 5; i++) R(c, i % 2 ? "#fff3e4" : "#2c2744", 19 + i * 3.6, 138, 4, 3);

  // --- warm floor lamps in the back corners
  for (const x of [22, W - 22]) {
    contact(c, x, 229, 9, 3); R(c, GOLD_DARK, x - 5, 227, 11, 2); R(c, GOLD, x, 207, 1, 20);
    R(c, DARK, x - 7, 196, 15, 12); R(c, "#ffc46a", x - 6, 197, 13, 10); R(c, "#ffe7ad", x - 6, 197, 13, 4); R(c, GOLD_DARK, x - 7, 196, 15, 1); R(c, GOLD_DARK, x - 7, 207, 15, 1);
    for (let i = -4; i <= 4; i += 4) R(c, GOLD_DARK, x + i, 197, 1, 10);
  }

  // --- the way out, with its green sign
  R(c, "#17132a", 142, H - 13, 36, 13); disc(c, "#3a1a3a", 160, H - 5, 14, 6); R(c, "#3a1a3a", 146, H - 6, 28, 6); R(c, "#ffd99a", 151, H - 3, 18, 3);
  R(c, "#0e2a1c", 180, H - 16, 23, 10); R(c, "#2f7a55", 181, H - 15, 21, 8);
  const glyphs = [["111", "100", "110", "100", "111"], ["101", "101", "010", "101", "101"], ["1", "1", "1", "1", "1"], ["111", "010", "010", "010", "010"]];
  let gx = 183;
  for (const g of glyphs) { g.forEach((row, j) => [...row].forEach((b, i) => { if (b === "1") R(c, "#e8fff1", gx + i, H - 13 + j, 1, 1); })); gx += g[0].length + 2; }

  addTexture(scene, "room-cinema-in", cv);
}

function seatBack(w: number, seam: boolean) {
  const [cv, c] = canvas(w, 17);
  R(c, "#3a0f20", 1, 0, w - 2, 16); R(c, "#3a0f20", 0, 2, w, 14);
  R(c, VELVET, 2, 1, w - 4, 14); R(c, VELVET, 1, 3, w - 2, 12);
  R(c, VELVET_LIT, 2, 1, w - 4, 3); R(c, "#d0546d", 4, 1, w - 8, 1);
  for (let x = 4; x < w - 3; x += 4) R(c, GOLD_LIT, x, 5, 1, 1);
  R(c, VELVET_DARK, 2, 12, w - 4, 3);
  if (seam) { R(c, "#3a0f20", w / 2 - 1, 1, 2, 14); R(c, VELVET_LIT, w / 2 + 1, 3, 1, 9); }
  for (const x of [0, w - 3]) { R(c, DARK, x, 9, 3, 8); R(c, WOOD_LIT, x, 9, 3, 2); }
  return cv;
}

function parts(scene: Phaser.Scene) {
  addTexture(scene, "cine-seat", seatBack(22, false));
  addTexture(scene, "cine-love", seatBack(48, true));
  { // one half of the curtain; the other is mirrored
    const [cv, c] = canvas(100, 112);
    pleats(c, 0, 0, 100, 112, "#9a2745", 13);
    R(c, "rgba(20,0,10,.45)", 0, 0, 100, 5);
    R(c, GOLD_DARK, 0, 103, 100, 3); R(c, GOLD_LIT, 0, 103, 100, 1);
    for (let x = 1; x < 100; x += 2) R(c, x % 4 === 1 ? GOLD : GOLD_DARK, x, 106, 1, 6);
    addTexture(scene, "cine-curtain", cv);
  }
  { // scalloped valance with a gold rod and fringe
    const [cv, c] = canvas(216, 17);
    for (let i = 0; i < 9; i++) {
      const x = i * 24 + 12;
      disc(c, GOLD_DARK, x, 3, 13, 13); disc(c, "#3a0f20", x, 3, 12.4, 11.6); disc(c, "#9a2745", x, 2, 12, 11); disc(c, VELVET_LIT, x - 3, 2, 5, 8); disc(c, VELVET_DARK, x + 6, 2, 3, 6);
      for (let k = -9; k <= 9; k += 3) R(c, GOLD_LIT, x + k, 3 + Math.round(Math.sqrt(1 - (k / 13) ** 2) * 12), 1, 2);
    }
    R(c, "#3a0f20", 0, 0, 216, 4); R(c, GOLD, 0, 0, 216, 3); R(c, GOLD_LIT, 0, 0, 216, 1);
    addTexture(scene, "cine-valance", cv);
  }
  { // popcorn for the lap
    const [cv, c] = canvas(9, 11);
    for (let i = 0; i < 7; i++) R(c, i % 2 ? "#fff3e4" : "#c8283f", 1 + i, 4, 1, 6);
    R(c, "#fff8e0", 1, 2, 2, 2); R(c, "#ffe9a8", 3, 1, 3, 3); R(c, "#fff8e0", 5, 2, 3, 2); R(c, "#e8b04a", 4, 2, 1, 1);
    outline(c, 0, 9, 11, INK, 230);
    addTexture(scene, "cine-bucket", cv);
  }
}

export function makeCinema(scene: Phaser.Scene) {
  room(scene);
  parts(scene);
}
