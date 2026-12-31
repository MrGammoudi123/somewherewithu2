/** Four interiors, each painted once to its own texture, plus their small animated or changeable parts. */
import type Phaser from "phaser";
import { BOOKSHOP_LIGHT, makeBookshopArt } from "./bookshop-art";
import { makeCinema } from "./cinema-art";
import { hash2 } from "./map";
import { addTexture, canvas, contact, disc, dither, foliage, noise, outline, R, rgb, shade, type Ctx } from "./pixels";
import { ROOMS } from "./rooms";

export type Light = { x: number; y: number; r: number; c: "warm" | "cool" | "fire"; a?: number; flicker?: number };
const INK = rgb("#241c3a");

const frameRoom = (c: Ctx, w: number, h: number, edge: string, edgeLit: string) => { R(c, "#17132a", 0, 0, w, h); R(c, edge, 3, 3, w - 6, h - 6); R(c, edgeLit, 3, 3, w - 6, 2); };
function archExit(c: Ctx, cx: number, h: number, mat: string) {
  R(c, "#17132a", cx - 18, h - 13, 36, 13); disc(c, "#3a4f8a", cx, h - 5, 14, 6); R(c, "#3a4f8a", cx - 14, h - 6, 28, 6); R(c, "#ffd99a", cx - 9, h - 3, 18, 3);
  R(c, shade(mat, -0.3), cx - 17, h - 22, 34, 9); R(c, mat, cx - 16, h - 22, 32, 8); for (let i = 0; i < 8; i++) R(c, "#fff3e4", cx - 14 + i * 4, h - 19, 2, 2);
}
function nightWindow(c: Ctx, x: number, y: number, w: number, h: number) {
  R(c, "#1f5a97", x - 3, y - 3, w + 6, h + 6); R(c, "#2f78bd", x - 3, y - 3, w + 6, 2);
  for (let j = 0; j < h; j++) R(c, j < h * 0.35 ? "#1d2558" : j < h * 0.6 ? "#33397a" : j < h * 0.72 ? "#6a5796" : "#2b4a86", x, y + j, w, 1);
  for (let i = 0; i < 6; i++) R(c, "#fff6d8", x + 2 + hash2(i, x, 400) * (w - 4), y + 1 + hash2(i, y, 401) * h * 0.5, 1, 1);
  R(c, "#fff1c2", x + w - 8, y + 3, 4, 4); R(c, "#1f5a97", x + Math.floor(w / 2) - 1, y, 2, h); R(c, "#1f5a97", x, y + Math.floor(h / 2), w, 1); R(c, "#f4efe2", x - 5, y + h + 3, w + 10, 3);
}
function planks(c: Ctx, x: number, y: number, w: number, h: number, cols: string[], lo: string, hi: string) {
  for (let j = 0; j < h; j += 9) for (let i = -40; i < w; i += 40) {
    const xx = x + i + Math.floor(hash2(j, 2, 402) * 38), l = Math.max(x, xx), r = Math.min(x + w, xx + 40); if (r <= l) continue;
    R(c, cols[Math.floor(hash2(i, j, 403) * cols.length)], l, y + j, r - l, Math.min(9, h - j)); R(c, hi, l, y + j, r - l, 1); R(c, lo, l, y + Math.min(h, j + 8), r - l, 1); R(c, lo, r - 1, y + j, 1, 8);
    if (hash2(i, j, 404) > 0.6 && l + 13 < r) R(c, lo, l + 8, y + j + 4, 5, 1);
  }
}
function books(c: Ctx, x: number, y: number, w: number, h: number, seed: number) {
  R(c, "#3b2530", x, y, w, h); R(c, "#6d4434", x + 1, y + 1, w - 2, h - 2);
  const cols = ["#b0566a", "#4f8a80", "#d0a052", "#6a4f8e", "#c9b591", "#3f6ea3", "#d98a5b"];
  for (let j = y + 3; j + 11 <= y + h; j += 13) {
    R(c, "#472c2c", x + 2, j, w - 4, 11);
    let i = x + 2;
    while (i < x + w - 4) {
      const k = hash2(i, j, seed), bw = k > 0.75 ? 4 : 3, bh = 7 + Math.floor(k * 4);
      if (k < 0.07) { R(c, "#e9d9b8", i, j + 8, 5, 3); i += 6; continue; }
      const col = cols[Math.floor(hash2(i, j, seed + 1) * cols.length)];
      R(c, col, i, j + 11 - bh, bw, bh); R(c, shade(col, 0.3), i, j + 11 - bh, 1, bh); R(c, "#f0d79a", i + 1, j + 13 - bh, bw - 2, 1); i += bw;
    }
    R(c, "#c08a58", x + 1, j + 11, w - 2, 1);
  }
  R(c, "#d9a56f", x, y, w, 1);
}
const zellige = (c: Ctx, x: number, y: number, w: number, h: number) => {
  for (let j = 0; j < h; j += 4) for (let i = 0; i < w; i += 4) { const k = (i / 4 + j / 4) % 4; R(c, ["#2f6db0", "#f4efe2", "#3c9ea3", "#f4efe2"][k], x + i, y + j, 4, 4); R(c, "rgba(20,30,60,.25)", x + i + 3, y + j, 1, 4); if (k === 1) R(c, "#d9a24c", x + i + 1, y + j + 1, 1, 1); }
};
function chairSide(c: Ctx, x: number, y: number, back: -1 | 1, col: string) {
  contact(c, x, y + 1, 9, 3); R(c, "#5f3d29", x - 7, y - 8, 14, 3); R(c, col, x - 7, y - 11, 14, 4); R(c, shade(col, 0.25), x - 7, y - 11, 14, 1);
  for (const dx of [-7, 5]) R(c, "#5f3d29", x + dx, y - 6, 2, 7);
  const bx = back < 0 ? x - 9 : x + 7; R(c, "#5f3d29", bx, y - 25, 3, 26); R(c, "#94643f", bx, y - 25, 1, 24); R(c, col, bx - (back < 0 ? 0 : 1), y - 23, 4, 9);
}

export function makeInteriors(scene: Phaser.Scene) {
  cafe(scene); home(scene); makeBookshopArt(scene); vista(scene); parts(scene); makeCinema(scene);
}

function cafe(scene: Phaser.Scene) {
  const { w: W, h: H } = ROOMS["cafe-in"], [cv, c] = canvas(W, H);
  frameRoom(c, W, H, "#5a3f7e", "#8a6ab4");
  // wall: plaster, picture rail, tiled dado
  R(c, "#e9cfae", 8, 8, W - 16, 52); R(c, "#f3dfc2", 8, 8, W - 16, 26); for (let i = 0; i < 90; i++) R(c, i % 2 ? "#e2c49f" : "#f9ead2", 10 + hash2(i, 1, 410) * (W - 24), 10 + hash2(i, 2, 410) * 34, 4, 1);
  R(c, "#8d5d3b", 8, 44, W - 16, 2); zellige(c, 8, 46, W - 16, 12); R(c, "#5f3d29", 8, 58, W - 16, 2);
  // floor: terracotta diamonds with small blue insets
  for (let y = 60; y < H - 8; y++) for (let x = 8; x < W - 8; x++) {
    const u = Math.floor((x + y) / 14), v = Math.floor((x - y + 600) / 14), k = hash2(u, v, 411), e = (x + y) % 14 === 0 || (x - y + 600) % 14 === 0;
    R(c, e ? "#9c5a41" : (u + v) % 2 ? (k > 0.5 ? "#c98260" : "#c27a59") : k > 0.5 ? "#dba180" : "#d49876", x, y, 1, 1);
  }
  for (let y = 60; y < H - 10; y += 14) for (let x = 14; x < W - 10; x += 14) if (((x / 14 + y / 14) | 0) % 3 === 0) { R(c, "#2f6db0", x, y, 2, 2); }
  R(c, "rgba(40,20,50,.28)", 8, 60, W - 16, 4); R(c, "rgba(40,20,50,.18)", 8, 60, 4, H - 68); R(c, "rgba(40,20,50,.18)", W - 12, 60, 4, H - 68);
  nightWindow(c, 48, 15, 30, 22);
  // shelves with cups and jars
  for (const [y, x0, x1] of [[24, 96, 196], [38, 96, 196]]) { R(c, "#5f3d29", x0, y, x1 - x0, 3); R(c, "#b27d4d", x0, y, x1 - x0, 1); for (let x = x0 + 3, i = 0; x < x1 - 7; x += 9, i++) { const col = ["#f4efe2", "#2f6db0", "#e8697e", "#d9a24c", "#3c9ea3"][Math.floor(hash2(i, y, 412) * 5)]; if (i % 4 === 3) { R(c, "#cfe9ee", x, y - 9, 6, 9); R(c, col, x + 1, y - 6, 4, 6); R(c, "#8d5d3b", x, y - 10, 6, 2); } else { R(c, col, x, y - 5, 5, 5); R(c, shade(col, 0.4), x, y - 5, 2, 1); R(c, col, x + 5, y - 4, 1, 2); } } }
  // chalkboard
  R(c, "#5f3d29", 204, 13, 36, 28); R(c, "#24363a", 206, 15, 32, 24); R(c, "#eaf5ec", 210, 18, 18, 1); R(c, "#ffb0cf", 210, 22, 12, 1); R(c, "#eaf5ec", 210, 26, 20, 1); R(c, "#ffe27a", 210, 30, 9, 1); disc(c, "#e8697e", 230, 33, 3, 2.4);
  // brick oven, dark mouth (the fire is animated)
  R(c, "#5a2f2a", 249, 12, 46, 70); for (let j = 0; j < 68; j += 6) for (let i = 0; i < 44; i += 11) { const xx = 250 + i + ((j / 6) % 2 ? 5 : 0); if (xx < 288) { const b = ["#b8603f", "#a9553a", "#c66f4b"][Math.floor(hash2(i, j, 413) * 3)]; R(c, b, xx, 13 + j, Math.min(10, 294 - xx), 5); R(c, shade(b, 0.25), xx, 13 + j, Math.min(9, 294 - xx), 1); } }
  R(c, "#6d3a2a", 249, 10, 46, 4); disc(c, "#e0a068", 272, 47, 17, 14); R(c, "#e0a068", 255, 47, 34, 15); disc(c, "#1b1016", 272, 48, 13, 11); R(c, "#1b1016", 259, 48, 26, 13); R(c, "#8d8296", 253, 61, 38, 4); R(c, "#cfc6d6", 253, 61, 38, 1);
  // counter: marble top, blue tiled front
  R(c, "#3b2530", 88, 60, 152, 31); R(c, "#e6e0ee", 87, 62, 154, 12); R(c, "#ffffff", 87, 62, 154, 1); R(c, "#b3a9c6", 87, 73, 154, 2); for (let i = 0; i < 12; i++) R(c, "#cfc7de", 92 + hash2(i, 1, 414) * 140, 64 + hash2(i, 2, 414) * 8, 7, 1);
  zellige(c, 88, 76, 152, 12); R(c, "#8d5d3b", 88, 88, 152, 2);
  // espresso machine
  R(c, "#2c2744", 92, 47, 24, 20); R(c, "#d23d63", 93, 48, 22, 9); R(c, "#f0708f", 93, 48, 22, 2); R(c, "#b9b0c4", 94, 57, 20, 7); R(c, "#2c2744", 98, 58, 3, 4); R(c, "#2c2744", 107, 58, 3, 4); R(c, "#fff3e4", 98, 62, 4, 3); R(c, "#ffd27a", 96, 51, 2, 2); R(c, "#7ef0b0", 100, 51, 2, 2); R(c, "#d9a24c", 101, 43, 6, 5);
  // station boards on the counter
  for (const x of [126, 202]) { R(c, "#94643f", x - 11, 65, 22, 7); R(c, "#c99561", x - 11, 64, 22, 6); R(c, "#e3b27c", x - 11, 64, 22, 1); }
  // left cabinet with a gramophone
  R(c, "#5f3d29", 13, 58, 25, 25); R(c, "#94643f", 14, 62, 23, 19); R(c, "#b27d4d", 14, 58, 23, 5); R(c, "#d9a56f", 14, 58, 23, 1); R(c, "#5f3d29", 25, 65, 1, 15); R(c, "#ffd27a", 22, 71, 2, 2); R(c, "#ffd27a", 27, 71, 2, 2);
  R(c, "#6d3a2a", 18, 51, 15, 8); disc(c, "#241c3a", 25, 51, 6, 2.4); R(c, "#d23d63", 24, 50, 2, 1); disc(c, "#d9a24c", 22, 40, 8, 7); disc(c, "#8f5c22", 21, 40, 5, 4.4); R(c, "#d9a24c", 27, 43, 2, 8);
  // round rug, table and two chairs
  disc(c, "#7a3f63", 84, 158, 58, 24); disc(c, "#b8557f", 84, 157, 55, 22); disc(c, "#f0c9a0", 84, 157, 47, 18); disc(c, "#b8557f", 84, 157, 45, 17); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; R(c, "#f7dcb8", 84 + Math.cos(a) * 51 - 1, 157 + Math.sin(a) * 20 - 1, 3, 2); }
  chairSide(c, 54, 152, -1, "#3f7fc0"); chairSide(c, 114, 152, 1, "#3f7fc0");
  contact(c, 84, 157, 17, 5, 0.3); R(c, "#5f3d29", 82, 144, 5, 11); disc(c, "#5f3d29", 84, 155, 9, 3); disc(c, "#6d472c", 84, 143, 18, 9); disc(c, "#fff3e4", 84, 141, 18, 8.6); disc(c, "#f7dcd0", 84, 141, 14, 6.4); disc(c, "#fff3e4", 84, 141, 12, 5.4);
  // sofa corner
  contact(c, 234, 157, 38, 5, 0.3); R(c, "#7a2f55", 199, 129, 70, 27); R(c, "#c9557f", 201, 127, 66, 16); R(c, "#e37ba0", 201, 127, 66, 2); R(c, "#e37ba0", 206, 142, 28, 8); R(c, "#e37ba0", 235, 142, 28, 8); R(c, "#f2a0bd", 206, 142, 28, 1); R(c, "#f2a0bd", 235, 142, 28, 1); R(c, "#b0456d", 206, 150, 57, 4); R(c, "#c9557f", 199, 133, 7, 22); R(c, "#c9557f", 262, 133, 7, 22); R(c, "#e37ba0", 199, 133, 7, 2); R(c, "#e37ba0", 262, 133, 7, 2);
  R(c, "#ffe0a0", 208, 133, 9, 8); R(c, "#e9b95b", 209, 140, 8, 1); R(c, "#7fc1d8", 251, 133, 9, 8);
  R(c, "#5f3d29", 226, 167, 2, 6); R(c, "#5f3d29", 243, 167, 2, 6);
  R(c, "#94643f", 222, 163, 27, 5); R(c, "#c99561", 222, 162, 27, 4); R(c, "#fff3e4", 228, 159, 5, 4); R(c, "#d23d63", 238, 160, 7, 3);
  // plants in the corners
  for (const [x, y] of [[22, 186], [282, 186]]) { R(c, "#2f6db0", x - 6, y - 9, 12, 10); R(c, "#5f9fd8", x - 6, y - 9, 12, 2); R(c, "#f4efe2", x - 6, y - 5, 12, 1); }
  foliage(c, W, H, [[22, 170, 11, 9], [17, 163, 7, 6], [27, 164, 7, 6]], ["#1f5c46", "#2f7a55", "#4a9b68", "#7cc489"], 415, 0.8);
  foliage(c, W, H, [[282, 170, 10, 9], [278, 162, 6, 6], [286, 163, 6, 6]], ["#1f5c46", "#2f7a55", "#4a9b68", "#7cc489"], 416, 0.8);
  // string lights
  for (let x = 12; x < W - 12; x++) R(c, "#5f3d29", x, 10 + Math.round(Math.abs(Math.sin(x / 19)) * -3 + 3), 1, 1);
  for (let i = 0; i < 15; i++) { const x = 21 + i * 19; R(c, ["#ffe27a", "#ff9ac0", "#9fd0ff"][i % 3], x - 1, 14, 3, 3); R(c, "#ffffff", x, 14, 1, 1); }
  archExit(c, 152, H, "#7a55ad");
  addTexture(scene, "room-cafe-in", cv);
}

function home(scene: Phaser.Scene) {
  const { w: W, h: H } = ROOMS["home-in"], [cv, c] = canvas(W, H);
  frameRoom(c, W, H, "#2a5f8f", "#5f9fd8");
  R(c, "#f1e6d6", 8, 8, W - 16, 52); R(c, "#fbf4e8", 8, 8, W - 16, 26); for (let i = 0; i < 80; i++) R(c, i % 2 ? "#e8d9c4" : "#fffaf0", 10 + hash2(i, 1, 420) * (W - 24), 10 + hash2(i, 2, 420) * 36, 4, 1);
  R(c, "#2f78bd", 8, 48, W - 16, 2); R(c, "#dfeaf2", 8, 50, W - 16, 8); for (let x = 8; x < W - 8; x += 10) R(c, "#b9cfe0", x, 50, 1, 8); R(c, "#1f5a97", 8, 58, W - 16, 2);
  planks(c, 8, 60, W - 16, H - 68, ["#b98256", "#b07a50", "#c18b5e"], "#8a5a3b", "#d39d6d");
  R(c, "rgba(40,20,50,.28)", 8, 60, W - 16, 4); R(c, "rgba(40,20,50,.16)", 8, 60, 4, H - 68); R(c, "rgba(40,20,50,.16)", W - 12, 60, 4, H - 68);
  nightWindow(c, 190, 14, 28, 24); nightWindow(c, 238, 14, 26, 24);
  // fireplace
  R(c, "#8f86a4", 112, 22, 64, 50); R(c, "#e6e0ee", 114, 24, 60, 47); R(c, "#ffffff", 114, 24, 60, 2); R(c, "#c3bcd4", 110, 20, 68, 5); R(c, "#f6f2fa", 110, 20, 68, 2);
  zellige(c, 118, 29, 52, 8); disc(c, "#8f86a4", 144, 50, 18, 12); R(c, "#8f86a4", 126, 50, 36, 20); disc(c, "#1b1016", 144, 50, 16, 10); R(c, "#1b1016", 128, 50, 32, 20); R(c, "#6d472c", 134, 66, 20, 3); R(c, "#94643f", 137, 64, 15, 2);
  R(c, "#a99fba", 108, 69, 72, 5); R(c, "#cfc6d6", 108, 69, 72, 1);
  R(c, "#5f3d29", 121, 9, 13, 11); R(c, "#ffd9e6", 122, 10, 11, 9); R(c, "#e8697e", 125, 13, 5, 3); R(c, "#e8697e", 126, 16, 3, 1); R(c, "#2f6db0", 156, 13, 6, 7); R(c, "#5f9fd8", 156, 13, 2, 7); R(c, "#ffd27a", 143, 14, 4, 6); R(c, "#fff3c0", 144, 11, 2, 3);
  // decor chest
  R(c, "#5f3d29", 21, 57, 34, 21); R(c, "#94643f", 22, 60, 32, 16); R(c, "#b27d4d", 22, 57, 32, 5); R(c, "#d9a56f", 22, 57, 32, 1); R(c, "#d9a24c", 22, 66, 32, 2); R(c, "#ffd27a", 36, 65, 4, 5); R(c, "#e8697e", 26, 53, 8, 5); R(c, "#9fd0ff", 35, 52, 6, 6); R(c, "#ffe27a", 43, 54, 7, 4);
  // bed
  R(c, "#5f3d29", 221, 52, 52, 60); R(c, "#8d5d3b", 223, 50, 48, 14); R(c, "#c08a58", 223, 50, 48, 2); R(c, "#fff8ee", 224, 64, 46, 12); R(c, "#ffffff", 226, 65, 19, 8); R(c, "#ffffff", 249, 65, 19, 8); R(c, "#e3d9e6", 226, 72, 19, 2); R(c, "#e3d9e6", 249, 72, 19, 2);
  R(c, "#2f6db0", 224, 76, 46, 32); R(c, "#4d8dce", 224, 76, 46, 3); for (let y = 82; y < 106; y += 8) for (let x = 227; x < 268; x += 8) { R(c, "#f4efe2", x + 1, y, 3, 1); R(c, "#f4efe2", x + 2, y - 1, 1, 3); } R(c, "#1f5a97", 224, 106, 46, 3); R(c, "#f2a0bd", 224, 92, 46, 5); R(c, "#ffc4da", 224, 92, 46, 1);
  // small table
  contact(c, 218, 158, 26, 5, 0.3); R(c, "#5f3d29", 198, 148, 4, 10); R(c, "#5f3d29", 234, 148, 4, 10); R(c, "#6d472c", 194, 143, 48, 6); R(c, "#b27d4d", 193, 134, 50, 11); R(c, "#d9a56f", 193, 134, 50, 1); R(c, "#f4efe2", 206, 134, 24, 14); R(c, "#2f6db0", 206, 146, 24, 1); R(c, "#2f6db0", 206, 137, 24, 1);
  // cushions by the fire
  for (const [x, col] of [[128, "#e8697e"], [160, "#3f86b8"]] as const) { contact(c, x, 99, 11, 4); disc(c, shade(col, -0.25), x, 96, 11, 5); disc(c, col, x, 94, 10.5, 4.4); disc(c, shade(col, 0.2), x - 2, 93, 6, 2); R(c, "#ffe9b0", x - 1, 93, 2, 1); }
  // toy basket and slippers near the door: someone lives here
  R(c, "#94643f", 14, 178, 16, 12); R(c, "#c99561", 15, 179, 14, 3); R(c, "#fff3e4", 17, 175, 5, 5); R(c, "#ff9ac0", 22, 174, 5, 6);
  for (const x of [178, 183]) { R(c, "#e8697e", x, 188, 4, 6); R(c, "#ffc4da", x + 1, 189, 2, 2); } for (const x of [192, 197]) { R(c, "#3f86b8", x, 188, 4, 7); R(c, "#9fd0ff", x + 1, 189, 2, 2); }
  archExit(c, 144, H, "#2f78bd");
  addTexture(scene, "room-home-in", cv);
}

function library(scene: Phaser.Scene) {
  const { w: W, h: H } = ROOMS.gallery, [cv, c] = canvas(W, H);
  frameRoom(c, W, H, "#544668", "#8a7a9c");
  // stone wall with a ribbed vault rhythm
  R(c, "#6f6180", 8, 8, 256, 46); for (let y = 8; y < 52; y += 7) for (let x = 8; x < 264; x += 15) { const xx = x + ((y / 7) | 0) % 2 * 7, k = hash2(xx, y, 430); if (xx + 14 > 264) continue; R(c, ["#8a7b98", "#81728f", "#9486a1"][Math.floor(k * 3)], xx, y, 14, 6); R(c, "#a99bb4", xx, y, 13, 1); }
  R(c, "#4a3b52", 8, 50, 256, 4); R(c, "#7a6888", 8, 50, 256, 1);
  planks(c, 8, 54, 256, H - 62, ["#8f5f45", "#87573f", "#99694c"], "#623f33", "#b07c58");
  R(c, "rgba(30,14,40,.35)", 8, 54, 256, 5);
  // hanging banners between the frames
  for (const x of [88, 178]) { R(c, "#5a2f5e", x - 1, 10, 9, 24); R(c, "#7f4486", x, 10, 7, 23); R(c, "#d9a24c", x, 10, 7, 1); R(c, "#d9a24c", x + 2, 18, 3, 3); R(c, "#d9a24c", x + 3, 17, 1, 5); }
  // big carpet and runner
  R(c, "#3f2440", 84, 92, 104, 62); R(c, "#7d3b56", 86, 94, 100, 58); R(c, "#d9a56f", 89, 97, 94, 52); R(c, "#7d3b56", 90, 98, 92, 50); R(c, "#97496a", 94, 102, 84, 42); for (let i = 0; i < 15; i++) { R(c, "#f0c98a", 92 + i * 6, 99, 3, 2); R(c, "#f0c98a", 92 + i * 6, 145, 3, 2); } for (let j = 0; j < 7; j++) { R(c, "#f0c98a", 91, 104 + j * 6, 2, 3); R(c, "#f0c98a", 179, 104 + j * 6, 2, 3); }
  R(c, "#3f2440", 118, 154, 36, 40); R(c, "#7d3b56", 120, 154, 32, 40); R(c, "#d9a56f", 122, 154, 1, 40); R(c, "#d9a56f", 149, 154, 1, 40); for (let y = 158; y < 192; y += 9) { R(c, "#f0c98a", 134, y, 4, 4); R(c, "#97496a", 135, y + 1, 2, 2); }
  books(c, 11, 54, 18, 90, 431); books(c, 243, 54, 18, 90, 433); books(c, 11, 12, 20, 38, 435); books(c, 241, 12, 20, 38, 437);
  R(c, "#94643f", 31, 96, 2, 48); R(c, "#94643f", 37, 96, 2, 48); for (let y = 100; y < 142; y += 7) R(c, "#c08a58", 31, y, 8, 2); // ladder
  // gallery frames: gilded, softly lit linen; photos and captions are added in-game
  for (const f of ROOMS.gallery.spots) {
    if (f.id === "book") continue; const x = f.x - ROOMS.gallery.x;
    R(c, "#33222f", x - 20, 13, 41, 36); R(c, "#b9813e", x - 19, 12, 38, 35); R(c, "#f0c46e", x - 19, 12, 38, 2); R(c, "#f0c46e", x - 19, 12, 2, 35); R(c, "#7d5233", x - 16, 15, 32, 29); R(c, "#efe2c4", x - 14, 17, 28, 25); R(c, "#fbf3df", x - 14, 17, 28, 9);
    for (const [cx, cy] of [[-19, 12], [16, 12], [-19, 44], [16, 44]]) R(c, "#fff0b8", x + cx, cy, 3, 3);
    if (f.id === "library") { R(c, "#4f8a80", x - 8, 24, 5, 12); R(c, "#b0566a", x - 3, 22, 4, 14); R(c, "#d0a052", x + 1, 25, 5, 11); R(c, "#94643f", x - 10, 36, 20, 2); }
    if (f.id === "pizza") { disc(c, "#c98a4b", x, 30, 10, 8); disc(c, "#e0603f", x, 30, 8, 6.4); disc(c, "#ffdf8a", x, 30, 7, 5.4); R(c, "#d23d3d", x - 4, 28, 3, 2); R(c, "#d23d3d", x + 2, 31, 3, 2); R(c, "#3a8c61", x + 1, 27, 2, 1); }
    if (f.id === "months") { R(c, "#d23d63", x - 9, 22, 18, 4); R(c, "#ffffff", x - 9, 26, 18, 11); for (let i = 0; i < 5; i++) R(c, "#7a55ad", x - 7 + i * 3, 29, 2, 2); for (let i = 0; i < 5; i++) R(c, i === 4 ? "#d23d63" : "#c3bcd4", x - 7 + i * 3, 33, 2, 2); }
    R(c, "#e8c46a", x - 8, 48, 16, 3); R(c, "#8a6a3a", x - 6, 49, 12, 1);
  }
  // candle sconces
  for (const x of [72, 198]) { R(c, "#2c2230", x - 4, 34, 9, 2); R(c, "#e8c46a", x - 3, 33, 7, 1); R(c, "#fff3e4", x - 1, 27, 3, 6); R(c, "#ffb84f", x - 1, 23, 3, 4); R(c, "#fff6cf", x, 24, 1, 3); }
  // chess table and velvet chairs
  contact(c, 136, 141, 36, 5, 0.35); R(c, "#3b2530", 106, 108, 60, 30); R(c, "#a8703f", 106, 106, 60, 26); R(c, "#d9a05f", 106, 106, 60, 2); R(c, "#6d4434", 106, 132, 60, 5); R(c, "#4c3228", 109, 137, 5, 5); R(c, "#4c3228", 158, 137, 5, 5);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) R(c, (i + j) % 2 ? "#5d3f3a" : "#f0dcb0", 114 + i * 3, 109 + j * 2, 3, 2); for (const [x, y, d] of [[115, 108, 0], [121, 109, 0], [130, 111, 0], [118, 119, 1], [127, 120, 1], [133, 118, 1]]) { R(c, d ? "#fff8e6" : "#2c2230", x, y - 1, 2, 4); }
  R(c, "#8f3f4f", 143, 114, 18, 12); R(c, "#fff8e6", 144, 112, 8, 11); R(c, "#fff8e6", 153, 112, 8, 11); R(c, "#d9cbb0", 152, 112, 1, 11); for (let i = 0; i < 4; i++) { R(c, "#a99bb4", 145, 114 + i * 2, 6, 1); R(c, "#a99bb4", 154, 114 + i * 2, i === 2 ? 3 : 6, 1); } R(c, "#d23d63", 158, 111, 1, 5);
  chairSide(c, 91, 129, -1, "#a0415f"); chairSide(c, 181, 129, 1, "#a0415f");
  // book stacks, globe
  for (const [x, y] of [[40, 186], [226, 184]]) { R(c, "#4f8a80", x, y, 14, 4); R(c, "#d0a052", x + 1, y - 4, 12, 4); R(c, "#b0566a", x + 2, y - 7, 11, 3); R(c, "#fff3e4", x + 12, y - 3, 1, 2); }
  R(c, "#5f3d29", 238, 170, 2, 10); disc(c, "#3f7fc0", 239, 164, 7, 7); disc(c, "#5fae6e", 237, 162, 3, 3); R(c, "#5fae6e", 241, 166, 3, 2); R(c, "#e8c46a", 231, 163, 1, 3);
  archExit(c, 136, H, "#7f4486");
  addTexture(scene, "room-gallery", cv);
}

/** Horizon line of the pier scene (room-local y). */
export const HORIZON = 344;
export const VISTA_EXTRA = 140;
export const HEART: [number, number][] = [[240, 306], [222, 288], [212, 272], [214, 256], [226, 249], [240, 260], [254, 249], [266, 256], [268, 272], [258, 288], [240, 306]];
/** Also used, without the engine, as the invitation backdrop. */
export function paintVista(): HTMLCanvasElement {
  const { w: W, h: H } = ROOMS.vista, [cv, c] = canvas(W, H);
  const sky = ["#0a0d2a", "#101540", "#1a2058", "#282c70", "#3c3a86", "#564a96", "#7a5a9e", "#a56d9d", "#cf8a9b"].map(rgb);
  const sea = ["#7a6fa8", "#4a5a9c", "#33498c", "#283e7e", "#1f3270", "#1a2960"].map(rgb);
  const img = c.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4; let t: readonly number[];
    if (y < HORIZON) {
      const k = Math.pow(y / HORIZON, 1.9) * (sky.length - 0.6) + dither(x, y) * 0.9;
      t = sky[Math.max(0, Math.min(sky.length - 1, Math.floor(k)))];
      // Milky Way: a noisy diagonal band
      const band = Math.abs((x - 90) * 0.55 - (y - 60) * 0.95 + (noise(x, y, 40, 440) - 0.5) * 50), m = (1 - band / 62) * noise(x, y, 18, 441) * 1.5;
      if (m > 0.42 + dither(x, y) * 0.55 && y < 300) t = t.map((v, i) => Math.min(255, v + [26, 22, 34][i]));
    } else {
      const k = Math.pow((y - HORIZON) / (H - HORIZON), 0.62) * (sea.length - 0.4) + dither(x, y) * 0.9;
      t = sea[Math.max(0, Math.min(sea.length - 1, Math.floor(k)))];
      const spread = 5 + (y - HORIZON) * 0.36, dx = Math.abs(x - 352);
      if (dx < spread && hash2(x >> 2, y, 442) > 0.34 + (dx / spread) * 0.5 && y % 2 === 0) t = [255, 226, 178];
    }
    img.data[o] = t[0]; img.data[o + 1] = t[1]; img.data[o + 2] = t[2]; img.data[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  for (let i = 0; i < 330; i++) { const x = hash2(i, 1, 443) * W, y = Math.pow(hash2(i, 2, 443), 1.25) * (HORIZON - 26), k = hash2(i, 3, 443); R(c, k > 0.86 ? "#ffe6c2" : k > 0.7 ? "#bcd0ff" : k > 0.4 ? "#ffffff" : "#8f93c9", x, y, 1, 1); if (k > 0.965) { R(c, "#c8d2ff", x - 1, y, 3, 1); R(c, "#c8d2ff", x, y - 1, 1, 3); R(c, "#ffffff", x, y, 1, 1); } }
  // moon and halo
  for (const [r, a] of [[34, 0.05], [27, 0.07], [21, 0.1]]) disc(c, `rgba(255,232,196,${a})`, 352, 262, r, r);
  disc(c, "#ffeecb", 352, 262, 14, 14); disc(c, "#fff9e8", 350, 260, 11, 11); for (const [x, y, r] of [[347, 258, 3], [356, 266, 2.4], [352, 253, 1.8]]) disc(c, "#ecd3a8", x, y, r, r * 0.85);
  // the village across the bay: white cubes, blue domes, a few windows still lit
  for (let x = 0; x < 190; x++) { const h = 9 + Math.sin(x / 27) * 7 + noise(x, 0, 16, 444) * 9 + (x < 90 ? (90 - x) * 0.14 : (90 - x) * 0.1); if (h > 0) { R(c, "#2a2759", x, HORIZON - h, 1, h); R(c, "#3d3872", x, HORIZON - h, 1, 1); } }
  for (let i = 0; i < 17; i++) { const x = 8 + i * 9 + hash2(i, 1, 445) * 4, y = HORIZON - 7 - hash2(i, 2, 445) * 13 - (i < 8 ? 6 : 0), w = 6 + hash2(i, 3, 445) * 5, h = 6 + hash2(i, 4, 445) * 4; R(c, "#8d88bd", x, y, w, h); R(c, "#c6c1e2", x, y, w - 2, h); if (i % 4 === 1) { disc(c, "#4f78c4", x + w / 2, y, 3.4, 3); } R(c, i % 3 ? "#ffd27a" : "#3d5aa8", x + 2, y + 3, 1, 2); if (i % 5 === 0) R(c, "#ffd27a", x + 5, y + 3, 1, 2); }
  R(c, "#c6c1e2", 176, HORIZON - 22, 4, 22); R(c, "#e8697e", 176, HORIZON - 17, 4, 3); R(c, "#e8697e", 176, HORIZON - 9, 4, 3); R(c, "#ffe9b0", 176, HORIZON - 25, 4, 3); R(c, "#2a2759", 175, HORIZON - 26, 6, 1);
  R(c, "#ffd9a8", 0, HORIZON, W, 1);
  for (const [x, y] of [[20, 3], [60, 4], [96, 3], [140, 5], [178, 4]]) for (let i = 0; i < 6; i++) R(c, "rgba(255,210,130,.5)", x - 2 + hash2(i, x, 446) * 4, HORIZON + 2 + y + i * 3, 3, 1);
  // pier: posts in the water, deck, walkway
  for (const x of [160, 200, 280, 318]) { R(c, "#2b1f33", x, 424, 5, 20); R(c, "rgba(255,226,178,.25)", x, 442, 5, 1); }
  R(c, "#2b1f33", 154, 391, 172, 37); planks(c, 156, 392, 168, 32, ["#8a6250", "#815a4a", "#946b56"], "#543a3b", "#ab8066"); R(c, "#5f4342", 156, 424, 168, 3);
  R(c, "#2b1f33", 214, 426, 52, 22); planks(c, 217, 424, 46, 24, ["#8a6250", "#815a4a", "#946b56"], "#543a3b", "#ab8066");
  for (const x of [156, 196, 280, 320]) { R(c, "#3b2a35", x - 1, 384, 5, 12); R(c, "#ab8066", x - 1, 383, 5, 2); } for (let x = 160; x < 196; x++) R(c, "#c9a987", x, 387 + Math.round(Math.sin(((x - 160) / 36) * Math.PI) * 3), 1, 1); for (let x = 284; x < 320; x++) R(c, "#c9a987", x, 387 + Math.round(Math.sin(((x - 284) / 36) * Math.PI) * 3), 1, 1);
  // blanket, cushions, tea tray, sleeping cat's basket
  R(c, "#5d2f56", 210, 395, 60, 17); for (let j = 0; j < 15; j++) for (let i = 0; i < 58; i++) { const q = (Math.floor(i / 6) + Math.floor(j / 4)) % 2; R(c, q ? "#c9557f" : "#f0d9cf", 211 + i, 396 + j, 1, 1); } for (let i = 0; i < 15; i++) R(c, "#f0d9cf", 211 + i * 4, 411, 1, 3);
  for (const [x, col] of [[229, "#4d8dce"], [251, "#e9b95b"]] as const) { disc(c, shade(col, -0.35), x, 404, 10, 4.5); disc(c, col, x, 402.6, 9.5, 4); disc(c, shade(col, 0.25), x - 2, 401.6, 5, 1.8); }
  disc(c, "#d9a24c", 279, 409, 8, 4); disc(c, "#f0c98a", 279, 408, 6.6, 3); R(c, "#2f6db0", 275, 401, 5, 6); R(c, "#5f9fd8", 275, 401, 2, 6); R(c, "#2f6db0", 280, 403, 2, 1); R(c, "#ffd27a", 276, 399, 3, 2); R(c, "#cfe9ee", 282, 405, 3, 4); R(c, "#a8562f", 282, 407, 3, 2);
  // telescope
  R(c, "#3b2a35", 300, 392, 1, 16); R(c, "#3b2a35", 295, 397, 1, 11); R(c, "#3b2a35", 306, 397, 1, 11); R(c, "#2b1f33", 293, 383, 16, 6); R(c, "#d9a24c", 294, 384, 14, 4); R(c, "#ffe0a0", 294, 384, 14, 1); R(c, "#2b1f33", 307, 381, 4, 8);
  // left lantern
  R(c, "#2c2744", 165, 390, 10, 13); R(c, "#ffcf73", 166, 392, 8, 9); R(c, "#fff3c0", 168, 393, 4, 6); R(c, "#2c2744", 164, 389, 12, 2); R(c, "#2c2744", 168, 386, 4, 3);
  return cv;
}
function vista(scene: Phaser.Scene) {
  const { w: W, h: H } = ROOMS.vista;
  addTexture(scene, "room-vista", paintVista());
  { // deep water and the rest of the walkway: room for touch controls below the scene
    const [ec, e] = canvas(W, VISTA_EXTRA);
    R(e, "#1a2960", 0, 0, W, VISTA_EXTRA); for (let y = 0; y < VISTA_EXTRA; y++) for (let x = 0; x < W; x++) if (dither(x, y) * 60 > 10 + y * 0.9) R(e, "#1f3270", x, y, 1, 1);
    for (let i = 0; i < 40; i++) R(e, "rgba(255,226,178,.55)", 330 + hash2(i, 1, 448) * 60, hash2(i, 2, 448) * 70, 5, 1);
    R(e, "#2b1f33", 214, 0, 52, VISTA_EXTRA); planks(e, 217, 0, 46, VISTA_EXTRA, ["#8a6250", "#815a4a", "#946b56"], "#543a3b", "#ab8066");
    addTexture(scene, "vista-extra", ec);
  }
  for (let f = 0; f < 4; f++) {
    const [gc, g] = canvas(W, H - HORIZON);
    for (let i = 0; i < 150; i++) {
      const y = 2 + Math.floor(hash2(i, 1, 447) * (H - HORIZON - 4)), x = (hash2(i, 2, 447) * W + f * (i % 2 ? 2 : -2) + W) % W, on = (i + f) % 4; if (on === 3) continue;
      if (y > 46 && x > 152 && x < 328) continue;
      const moon = Math.abs(x - 352) < 6 + y * 0.4; R(g, moon ? "rgba(255,238,204,.9)" : "rgba(150,170,226,.4)", x, y, 2 + ((i + f) % 3) + y / 20, 1);
    }
    addTexture(scene, `sea-${f}`, gc);
  }
}

function parts(scene: Phaser.Scene) {
  const add = (key: string, w: number, h: number, draw: (c: Ctx) => void, line = true) => { const [cv, c] = canvas(w, h); draw(c); if (line) outline(c, 0, w, h, INK, 200); addTexture(scene, key, cv); };
  // flames (oven and fireplace)
  for (let f = 0; f < 4; f++) add(`fire-${f}`, 22, 16, (c) => { for (let i = 0; i < 7; i++) { const h = 5 + Math.abs(Math.sin(f * 1.7 + i * 1.9)) * 9; R(c, "#e8603a", 1 + i * 3, 16 - h, 3, h); R(c, "#ffab3f", 1 + i * 3, 16 - h * 0.65, 3, h * 0.65); R(c, "#fff0a0", 2 + i * 3, 16 - h * 0.32, 1, h * 0.32); } }, false);
  // café: what is on the counter and what ends up on the table
  const pizza = (c: Ctx, x: number, y: number, r: number, lvl: number) => { disc(c, "#a8703f", x, y + 1, r, r * 0.55); disc(c, "#e9c288", x, y, r, r * 0.55); if (lvl > 0) disc(c, "#d9502f", x, y, r - 2, r * 0.42); if (lvl > 1) { disc(c, "#ffd97a", x, y, r - 3, r * 0.36); for (let i = 0; i < 5; i++) { const a = i * 1.26; R(c, i % 2 ? "#3a8c61" : "#3b2f4d", x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.22, 2, 1); } } };
  add("wip-pizza-0", 30, 18, (c) => { disc(c, "#f2ddb4", 15, 12, 8, 5); disc(c, "#fff3d8", 13, 10, 4, 2); R(c, "#ffffff", 3, 14, 4, 1); R(c, "#ffffff", 23, 15, 4, 1); });
  add("wip-pizza-1", 30, 18, (c) => pizza(c, 15, 11, 12, 1)); add("wip-pizza-2", 30, 18, (c) => pizza(c, 15, 11, 12, 2));
  const cup = (c: Ctx, x: number, y: number, full: boolean, col: string) => { disc(c, "#ffffff", x + 4, y + 7, 6, 2); R(c, col, x, y, 8, 6); R(c, shade(col, 0.4), x, y, 2, 5); R(c, col, x + 8, y + 1, 2, 3); R(c, full ? "#6d3f26" : shade(col, -0.35), x + 1, y, 6, 1); if (full) R(c, "#fff3e4", x + 3, y, 2, 1); };
  add("wip-coffee-0", 34, 20, (c) => { R(c, "#94643f", 4, 8, 10, 9); R(c, "#c99561", 4, 8, 10, 2); R(c, "#b9b0c4", 5, 4, 8, 4); R(c, "#5f3d29", 9, 2, 6, 1); R(c, "#3f86b8", 20, 7, 11, 10); R(c, "#9fd0ff", 21, 8, 3, 7); R(c, "#2c2744", 23, 4, 5, 3); R(c, "#3f86b8", 31, 9, 2, 2); });
  add("wip-coffee-1", 34, 16, (c) => { cup(c, 4, 6, false, "#e8697e"); cup(c, 20, 6, false, "#3f86b8"); }); add("wip-coffee-2", 34, 16, (c) => { cup(c, 4, 6, true, "#e8697e"); cup(c, 20, 6, true, "#3f86b8"); });
  add("served-pizza", 34, 20, (c) => { disc(c, "#ffffff", 17, 11, 15, 7.4); pizza(c, 17, 10, 13, 2); R(c, "#a8703f", 17, 3, 1, 14); R(c, "#a8703f", 5, 10, 24, 1); });
  add("served-coffee", 34, 16, (c) => { cup(c, 4, 6, true, "#e8697e"); cup(c, 20, 6, true, "#3f86b8"); });
  // cat, asleep, breathing
  for (let f = 0; f < 2; f++) add(`cat-${f}`, 22, 13, (c) => { disc(c, "#e08a4a", 12, 8 - f * 0.5, 8, 4 + f * 0.5); disc(c, "#f0a868", 11, 6.5 - f * 0.5, 6, 2); disc(c, "#e08a4a", 5, 8, 4, 3.4); R(c, "#e08a4a", 2, 3, 2, 3); R(c, "#e08a4a", 6, 3, 2, 3); R(c, "#3b2530", 3, 8, 2, 1); R(c, "#ffc4da", 5, 9, 1, 1); R(c, "#fff3e4", 13, 11, 6, 1); R(c, "#b8662f", 12, 4, 1, 3); R(c, "#b8662f", 15, 4, 1, 3); });
  // home: decoration slots
  const rug = (key: string, bg: string, line: string, motif: (c: Ctx) => void) => add(key, 100, 44, (c) => { R(c, shade(bg, -0.3), 0, 0, 100, 44); R(c, bg, 2, 1, 96, 41); R(c, line, 5, 4, 90, 1); R(c, line, 5, 38, 90, 1); R(c, line, 5, 4, 1, 35); R(c, line, 94, 4, 1, 35); motif(c); for (let y = 1; y < 43; y += 3) { R(c, "#f4efe2", 0, y, 1, 1); R(c, "#f4efe2", 99, y, 1, 1); } }, false);
  rug("rug-0", "#b03a48", "#f0c98a", (c) => { for (let i = 0; i < 5; i++) for (let k = 0; k < 7; k++) { R(c, i % 2 ? "#f0c98a" : "#2f3f6e", 16 + i * 17 - k, 14 + k, k * 2 + 1, 1); R(c, i % 2 ? "#f0c98a" : "#2f3f6e", 16 + i * 17 - k, 28 - k, k * 2 + 1, 1); } });
  rug("rug-1", "#e8a0b8", "#fff3e4", (c) => { for (let i = 0; i < 4; i++) { const x = 20 + i * 20, y = i % 2 ? 26 : 16; disc(c, "#fff3e4", x, y, 6, 5); disc(c, "#d9557f", x, y, 4, 3.4); R(c, "#ffe27a", x - 1, y - 1, 2, 2); } });
  rug("rug-2", "#2f6db0", "#9fd0ff", (c) => { for (let j = 0; j < 4; j++) for (let x = 10; x < 90; x++) R(c, j % 2 ? "#9fd0ff" : "#f4efe2", x, 11 + j * 7 + Math.round(Math.sin(x / 5 + j) * 1.6), 1, 1); });
  const wall = (key: string, draw: (c: Ctx) => void) => add(key, 42, 30, (c) => { R(c, "#8a6a3a", 0, 0, 42, 30); R(c, "#e8c46a", 1, 1, 40, 28); draw(c); }, false);
  wall("wall-0", (c) => { R(c, "#9fd0ff", 3, 3, 36, 13); R(c, "#2f6db0", 3, 16, 36, 11); R(c, "#ffffff", 7, 11, 7, 7); R(c, "#ffffff", 14, 9, 6, 9); disc(c, "#2f78bd", 17, 9, 3, 2.4); R(c, "#ffe27a", 31, 5, 4, 4); for (let i = 0; i < 5; i++) R(c, "#9fd0ff", 6 + i * 7, 20 + (i % 2) * 3, 4, 1); });
  wall("wall-1", (c) => { R(c, "#f6d9c2", 3, 3, 36, 24); disc(c, "#3b2f4d", 15, 19, 5, 6); disc(c, "#3b2f4d", 15, 12, 4, 3.4); R(c, "#3b2f4d", 12, 7, 2, 3); R(c, "#3b2f4d", 17, 7, 2, 3); disc(c, "#e08a4a", 26, 19, 5, 6); disc(c, "#e08a4a", 26, 12, 4, 3.4); R(c, "#e08a4a", 23, 7, 2, 3); R(c, "#e08a4a", 28, 7, 2, 3); R(c, "#e8697e", 19, 6, 3, 2); });
  wall("wall-2", (c) => { R(c, "#1d2558", 3, 3, 36, 24); for (let i = 0; i < 16; i++) R(c, i % 3 ? "#ffffff" : "#ffe27a", 5 + hash2(i, 1, 450) * 32, 5 + hash2(i, 2, 450) * 20, 1, 1); const h = [[21, 20], [15, 14], [17, 9], [21, 12], [25, 9], [27, 14]]; for (const [x, y] of h) R(c, "#ffd9e6", x, y, 2, 2); });
  ["#3f86b8", "#d9698f", "#5a5278"].forEach((col, i) => add(`sofa-${i}`, 70, 34, (c) => { R(c, shade(col, -0.35), 1, 4, 68, 28); R(c, col, 3, 1, 64, 16); R(c, shade(col, 0.25), 3, 1, 64, 2); for (const x of [8, 36]) { R(c, shade(col, 0.14), x, 17, 27, 8); R(c, shade(col, 0.35), x, 17, 27, 1); } R(c, shade(col, -0.16), 8, 25, 55, 4); R(c, col, 1, 8, 7, 22); R(c, col, 62, 8, 7, 22); R(c, shade(col, 0.25), 1, 8, 7, 2); R(c, shade(col, 0.25), 62, 8, 7, 2); R(c, "#ffe0a0", 10, 7, 10, 9); R(c, "#f4efe2", 51, 7, 9, 9); R(c, "#2f6db0", 54, 10, 3, 3); }));
  const potted = (c: Ctx) => { R(c, "#f4efe2", 7, 28, 12, 10); R(c, "#2f6db0", 7, 31, 12, 2); R(c, "#d9d0e0", 17, 28, 2, 10); };
  add("plant-0", 26, 40, (c) => { potted(c); R(c, "#6d472c", 12, 16, 2, 13); foliage(c, 26, 40, [[13, 12, 10, 8], [8, 15, 6, 5], [18, 15, 6, 5]], ["#4f6a4a", "#6d8a5c", "#8da874", "#b5cb98"], 451, 0.8); });
  add("plant-1", 26, 40, (c) => { potted(c); R(c, "#2f7a55", 10, 9, 7, 20); R(c, "#4a9b68", 11, 9, 2, 20); R(c, "#2f7a55", 4, 16, 4, 7); R(c, "#2f7a55", 7, 20, 4, 3); R(c, "#2f7a55", 19, 12, 4, 8); R(c, "#2f7a55", 16, 17, 4, 3); for (let i = 0; i < 6; i++) R(c, "#d9f3c9", 12 + (i % 2) * 3, 11 + i * 3, 1, 1); R(c, "#ff9ac0", 11, 6, 5, 3); });
  add("plant-2", 26, 40, (c) => { potted(c); foliage(c, 26, 40, [[13, 18, 11, 10], [13, 9, 8, 7]], ["#1f5c46", "#2f7a55", "#4a9b68", "#7cc489"], 452, 0.5); for (let i = 0; i < 14; i++) R(c, "#ffffff", 4 + hash2(i, 1, 453) * 18, 4 + hash2(i, 2, 453) * 22, 2, 2); });
  add("light-0", 18, 44, (c) => { R(c, "#5f3d29", 8, 14, 2, 27); R(c, "#5f3d29", 4, 40, 10, 3); R(c, "#ffd27a", 2, 3, 14, 11); R(c, "#fff3c0", 4, 3, 5, 11); R(c, "#e9a04f", 2, 13, 14, 1); });
  add("light-1", 268, 14, (c) => { for (let x = 0; x < 268; x++) R(c, "#5f3d29", x, 1 + Math.round(Math.abs(Math.sin(x / 21)) * 5), 1, 1); for (let i = 0; i < 12; i++) { const x = 11 + i * 22; R(c, ["#ffe27a", "#ff9ac0", "#9fd0ff", "#b6f0b0"][i % 4], x - 1, 7, 4, 4); R(c, "#ffffff", x, 7, 1, 1); } }, false);
  add("light-2", 18, 30, (c) => { R(c, "#5f3d29", 8, 0, 1, 8); R(c, "#c08a3a", 4, 8, 10, 2); R(c, "#c08a3a", 3, 10, 12, 13); R(c, "#ffcf73", 5, 12, 3, 9); R(c, "#ff9a78", 8, 12, 2, 9); R(c, "#9fd0ff", 10, 12, 3, 9); R(c, "#c08a3a", 5, 23, 8, 2); R(c, "#c08a3a", 8, 25, 2, 3); });
  for (let n = 0; n <= 7; n++) add(`vase-${n}`, 22, 28, (c) => { const cols = ["#d23d63", "#ff9ac0", "#fff3e4", "#ffb84f", "#b9a4ff", "#f0708f", "#ffffff"]; for (let i = 0; i < n; i++) { const x = 10 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) * 2.6, y = 4 + Math.abs(x - 10) * 0.45 + (i % 3); R(c, "#3a8c61", x + 1, y + 3, 1, 14 - y + 3); R(c, cols[i], x - 1, y, 5, 4); R(c, shade(cols[i], 0.4), x, y, 2, 1); R(c, "#f5c95c", x + 1, y + 1, 1, 1); } R(c, "#2f6db0", 7, 17, 8, 10); R(c, "#5f9fd8", 7, 17, 2, 10); R(c, "#f4efe2", 7, 20, 8, 2); R(c, "#2f6db0", 6, 16, 10, 2); });
  add("lantern-off", 14, 22, (c) => { R(c, "#3b3557", 2, 6, 10, 13); R(c, "#6a6488", 4, 8, 6, 9); R(c, "#8d88a8", 4, 8, 2, 9); R(c, "#3b3557", 1, 4, 12, 3); R(c, "#3b3557", 5, 0, 4, 4); R(c, "#3b3557", 3, 19, 8, 2); });
  add("lantern-on", 14, 22, (c) => { R(c, "#7d4f22", 2, 6, 10, 13); R(c, "#ffc861", 4, 8, 6, 9); R(c, "#fff6cf", 5, 9, 3, 7); R(c, "#d9a24c", 1, 4, 12, 3); R(c, "#d9a24c", 5, 0, 4, 4); R(c, "#d9a24c", 3, 19, 8, 2); });
}

const L = (room: keyof typeof ROOMS, x: number, y: number, r: number, c: Light["c"] = "warm", a = 0.8, flicker = 0): Light => ({ x: ROOMS[room].x + x, y: ROOMS[room].y + y, r, c, a, flicker });
export const ROOM_LIGHT: Record<string, { ambient: [number, number, number]; lights: Light[] }> = {
  "cafe-in": { ambient: [168, 142, 158], lights: [L("cafe-in", 84, 138, 74), L("cafe-in", 164, 66, 86), L("cafe-in", 234, 140, 60), L("cafe-in", 272, 56, 58, "fire", 0.9, 1), L("cafe-in", 152, 194, 40, "cool", 0.5)] },
  "home-in": { ambient: [150, 132, 160], lights: [L("home-in", 144, 194, 40, "cool", 0.5), L("home-in", 218, 140, 52, "warm", 0.6)] },
  gallery: BOOKSHOP_LIGHT,
};
