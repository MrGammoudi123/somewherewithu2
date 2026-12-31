/** Island props and facades. White lime walls, studded blue doors, jasmine and bougainvillea under a twilight sky. */
import type Phaser from "phaser";
import { hash2 } from "./map";
import { addTexture, canvas, disc, foliage, outline, R, rgb, shade, type Blob, type Ctx } from "./pixels";

const LEAF = ["#1f5c46", "#2a7353", "#3a8c61", "#52a672", "#7cc489"];
const LEAF_WARM = ["#2d6142", "#3f7c4a", "#589a55", "#7bb765", "#a9d481"];
const PINE = ["#163f41", "#1e5450", "#2a6c60", "#3c8670", "#5ba684"];
const BLOSSOM = ["#b85f8c", "#d980a8", "#f0a2c3", "#fbc2d9", "#ffe3ee"];
const ALMOND = ["#c98aa6", "#e3adc2", "#f5cddb", "#fde4ec", "#ffffff"];
const BOUG = ["#8c2f68", "#b8407f", "#dd5c98", "#f485b4"];
const INK = rgb("#241c3a");

export const VARIANTS = 3;

function trunk(c: Ctx, x: number, y: number, w: number, h: number) {
  R(c, "#4c3228", x, y, w, h);
  R(c, "#7a543d", x + 1, y, Math.max(1, w - 3), h);
  R(c, "#9a7050", x + 1, y, 1, h - 2);
  R(c, "#4c3228", x - 2, y + h - 2, w + 4, 2);
}

export function makeProps(scene: Phaser.Scene) {
  const add = (key: string, w: number, h: number, draw: (c: Ctx) => void, line = false) => {
    const [cv, c] = canvas(w, h);
    draw(c);
    if (line) outline(c, 0, w, h, INK, 210);
    addTexture(scene, key, cv);
  };

  for (let v = 0; v < VARIANTS; v++) {
    const s = 300 + v * 17, j = (i: number) => (hash2(v, i, 301) - 0.5) * 3;
    add(`tree-${v}`, 36, 46, (c) => {
      trunk(c, 16, 28, 5, 17);
      foliage(c, 36, 46, [[18, 20, 15, 12], [10 + j(1), 21, 9, 8], [26 + j(2), 20, 9, 8], [18 + j(3), 11, 11, 9]], v === 1 ? LEAF_WARM : LEAF, s);
      if (v === 2) for (let i = 0; i < 7; i++) { R(c, "#f2b04a", 6 + hash2(i, 1, 302) * 24, 9 + hash2(i, 2, 302) * 18, 2, 2); }
    }, true);
    add(`pine-${v}`, 28, 48, (c) => {
      trunk(c, 12, 38, 4, 9);
      const blobs: Blob[] = [];
      for (let i = 4; i >= 0; i--) blobs.push([14, 7 + i * 7.4, 3.5 + i * 2.1, 5.6]);
      foliage(c, 28, 48, blobs, PINE, s, 0.5);
      if (v === 1) for (let i = 0; i < 5; i++) R(c, "#d9f3ea", 7 + hash2(i, 5, 303) * 13, 14 + i * 6, 2, 1);
    }, true);
    add(`sakura-${v}`, 48, 50, (c) => {
      trunk(c, 21, 30, 6, 19);
      R(c, "#7a543d", 14, 28, 8, 3); R(c, "#7a543d", 27, 26, 8, 3);
      foliage(c, 48, 50, [[24, 21, 21, 12], [12 + j(1), 23, 11, 9], [36 + j(2), 22, 11, 9], [24 + j(3), 12, 15, 10]], BLOSSOM, s, 0.42);
    }, true);
    add(`hedge-${v}`, 16, 22, (c) => {
      R(c, LEAF[1], 0, 8, 16, 13);
      foliage(c, 16, 22, [[3, 14, 7, 8], [13, 14, 7, 8], [8, 10, 9, 8]], LEAF, s, 0.2);
      for (let i = 0; i < 3; i++) { const x = 2 + hash2(i, v, 304) * 11, y = 6 + hash2(i, v, 305) * 11; R(c, i % 2 ? "#fff6df" : "#ffb0cf", x, y, 2, 2); R(c, "#f5c95c", x, y, 1, 1); }
    });
  }
  add("bush", 20, 18, (c) => { foliage(c, 20, 18, [[10, 11, 9, 6.5], [7, 8, 6, 5]], LEAF, 330); for (const [x, y] of [[5, 7], [12, 10], [9, 5]]) R(c, "#ff9ac0", x, y, 2, 2); }, true);
  add("jasmine", 22, 26, (c) => { foliage(c, 22, 26, [[11, 16, 9.5, 8.5], [11, 9, 7, 6.5]], LEAF, 331); for (let i = 0; i < 12; i++) R(c, "#ffffff", 3 + hash2(i, 1, 332) * 15, 4 + hash2(i, 2, 332) * 17, i % 3 ? 1 : 2, i % 3 ? 1 : 2); }, true);
  add("rock", 18, 14, (c) => { disc(c, "#6c6a82", 9, 8, 8, 5.4); disc(c, "#908da6", 8, 7, 6.5, 4.2); disc(c, "#bab7cc", 7, 5, 4, 2.2); R(c, "#5a9a6d", 12, 10, 4, 2); }, true);
  add("reed", 18, 24, (c) => { for (let i = 0; i < 7; i++) { const x = 2 + i * 2.3, h = 9 + hash2(i, 1, 333) * 11; R(c, i % 2 ? "#3f8a5a" : "#63a869", x, 23 - h, 1, h); if (i % 3 === 1) R(c, "#7d5233", x - 0.5, 23 - h - 3, 2, 5); } });

  add("lamp", 18, 42, (c) => {
    R(c, "#2c2744", 8, 14, 2, 26); R(c, "#4d4670", 8, 14, 1, 26);
    R(c, "#2c2744", 5, 39, 8, 3); R(c, "#4d4670", 6, 38, 6, 1); R(c, "#2c2744", 6, 26, 6, 1);
    R(c, "#2c2744", 4, 13, 10, 2);
    R(c, "#2c2744", 5, 5, 8, 9); R(c, "#ffcf73", 6, 6, 6, 7); R(c, "#fff3c0", 7, 7, 4, 5); R(c, "#e8903f", 8, 10, 2, 3); R(c, "#2c2744", 9, 6, 0, 7);
    R(c, "#2c2744", 4, 4, 10, 1); R(c, "#4d4670", 5, 3, 8, 1); R(c, "#2c2744", 7, 1, 4, 2); R(c, "#ffcf73", 8, 0, 2, 1);
  });
  add("bench", 32, 22, (c) => {
    for (const x of [3, 27]) { R(c, "#2c2744", x, 4, 2, 17); R(c, "#4d4670", x, 4, 1, 17); }
    for (const [y, col] of [[3, "#a4693f"], [7, "#b97c4d"]] as const) { R(c, "#5f3d29", 1, y, 30, 4); R(c, col, 1, y, 30, 3); R(c, shade(col, 0.25), 1, y, 30, 1); }
    R(c, "#5f3d29", 0, 13, 32, 5); R(c, "#b97c4d", 0, 12, 32, 4); R(c, "#d9a06c", 0, 12, 32, 1); R(c, "#8f5c38", 0, 14, 32, 1);
  });
  add("sign", 18, 26, (c) => {
    R(c, "#5f3d29", 8, 4, 3, 22); R(c, "#94643f", 8, 4, 1, 22);
    R(c, "#94643f", 1, 5, 15, 7); R(c, "#c28c59", 1, 5, 15, 5); R(c, "#e3b27c", 1, 5, 15, 1); R(c, "#94643f", 16, 7, 1, 3);
    R(c, "#5f3d29", 4, 8, 8, 1);
    R(c, "#94643f", 3, 14, 13, 6); R(c, "#b27d4d", 3, 14, 13, 4); R(c, "#5f3d29", 6, 16, 6, 1);
  }, true);
  add("picnic", 48, 34, (c) => {
    for (let y = 0; y < 26; y++) for (let x = 0; x < 46; x++) { const q = (Math.floor(x / 5) + Math.floor(y / 4)) % 2; R(c, q ? "#e8697e" : "#fff3e4", 1 + x, 7 + y, 1, 1); }
    R(c, "#c04c66", 1, 32, 46, 1);
    R(c, "#6d472c", 34, 4, 11, 9); R(c, "#b9854f", 35, 6, 9, 6); for (let i = 0; i < 4; i++) R(c, "#8f5c38", 35 + i * 2 + (i & 1), 7 + (i & 1) * 2, 2, 1); R(c, "#6d472c", 36, 1, 7, 1); R(c, "#6d472c", 35, 2, 1, 3); R(c, "#6d472c", 43, 2, 1, 3);
    disc(c, "#2f6db0", 23, 14, 7, 3.4); disc(c, "#f4efe2", 23, 13.5, 5.4, 2.4); R(c, "#d9a24c", 20, 11, 3, 3); R(c, "#d9a24c", 24, 12, 3, 2); R(c, "#e8697e", 22, 13, 2, 1);
    for (const x of [13, 30]) { R(c, "#cfe9ee", x, 16, 3, 5); R(c, "#a8562f", x, 18, 3, 3); R(c, "#6fbf76", x + 1, 16, 1, 1); }
  });
  add("boat", 40, 22, (c) => {
    R(c, "#1d4f86", 3, 9, 34, 9); R(c, "#2f6db0", 2, 7, 36, 6); R(c, "#f4efe2", 1, 6, 38, 2); R(c, "#d9605e", 3, 13, 34, 1);
    R(c, "#6d472c", 5, 8, 30, 3); R(c, "#94643f", 12, 7, 4, 3); R(c, "#94643f", 25, 7, 4, 3);
    R(c, "#f4efe2", 34, 9, 2, 2); R(c, "#241c3a", 35, 10, 1, 1);
    R(c, "#b27d4d", 9, 3, 24, 1); R(c, "#94643f", 6, 2, 4, 3);
    c.clearRect(0, 16, 3, 6); c.clearRect(37, 16, 3, 6);
  }, true);

  for (let f = 0; f < 4; f++)
    add(`fountain-${f}`, 68, 60, (c) => {
      const marble = "#e6e0ee", mid = "#c3bcd4", lo = "#918ab0";
      disc(c, lo, 34, 42, 33, 17); R(c, lo, 1, 38, 66, 8); disc(c, mid, 34, 38, 33, 16); disc(c, marble, 34, 36.5, 33, 15.5);
      for (let x = 4; x < 64; x += 4) { const k = Math.sqrt(Math.max(0, 1 - ((x - 32) / 33) ** 2)); R(c, (x / 4) % 2 ? "#2f6db0" : "#3c9ea3", x, 40 + k * 14, 3, 3); }
      disc(c, "#2f6694", 34, 36, 28, 12); disc(c, "#4794cb", 34, 36.8, 27, 11); disc(c, "#62b4d6", 34, 38, 20, 7);
      for (let i = 0; i < 5; i++) { const a = f * 0.5 + i * 1.3, r = 12 + ((f + i) % 4) * 3; R(c, "#d5f1f6", 34 + Math.cos(a) * r, 37 + Math.sin(a) * r * 0.42, 3, 1); }
      R(c, lo, 30, 20, 8, 17); R(c, mid, 31, 20, 5, 17); R(c, marble, 31, 20, 2, 16);
      disc(c, lo, 34, 21, 14, 5.5); disc(c, marble, 34, 19, 14, 5.2); disc(c, "#4794cb", 34, 18.8, 11, 3.6); disc(c, "#8fd3dc", 34, 18.4, 7, 2);
      R(c, mid, 32, 9, 4, 10); R(c, marble, 32, 9, 2, 10); disc(c, marble, 34, 9, 4, 2.4);
      for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { if ((i + f) % 4 === 3) continue; R(c, i % 3 ? "#bfe8f4" : "#ffffff", 34 + s * (3 + i * 0.95) - (s < 0 ? 1 : 0), 5 + (i * i) * 0.105 + (i > 8 ? 1 : 0), 1, 2); }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) R(c, "#d5f1f6", 34 + s * 14, 22 + ((i * 4 + f * 2) % 14), 1, 2);
      R(c, "#ffffff", 33, 3 + (f % 2), 2, 6);
    });

  // --- shared almond tree, six stages of growth
  const soil = (c: Ctx, cx: number, y: number, rx: number) => { disc(c, "#5b3d2c", cx, y, rx, 4); disc(c, "#7d5640", cx, y - 1, rx - 1.5, 2.8); for (let i = 0; i < 6; i++) R(c, i % 2 ? "#4a3024" : "#9a7050", cx - rx + 3 + i * (rx / 3.4), y - 2 + (i % 3), 2, 1); };
  const ring = (c: Ctx, cx: number, y: number, rx: number) => { for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; R(c, "#6c6a82", cx + Math.cos(a) * rx - 1.5, y + Math.sin(a) * 5 - 1, 4, 3); R(c, i % 2 ? "#c9c5d8" : "#aeaac2", cx + Math.cos(a) * rx - 1.5, y + Math.sin(a) * 5 - 2, 4, 2); } };
  const base = (c: Ctx, w: number, h: number) => { ring(c, w / 2, h - 7, 15); soil(c, w / 2, h - 7, 13); };
  add("tree-s0", 40, 24, (c) => base(c, 40, 24));
  add("tree-dug", 40, 24, (c) => { base(c, 40, 24); disc(c, "#2e1d17", 20, 17, 6, 2.8); disc(c, "#8a6248", 30, 15, 4, 2); });
  add("tree-s1", 40, 26, (c) => { base(c, 40, 26); disc(c, "#8a6248", 20, 17, 5, 2.4); R(c, "#6fbf76", 20, 13, 1, 3); R(c, "#b27d4d", 30, 9, 1, 9); R(c, "#f4efe2", 28, 8, 6, 4); R(c, "#e8697e", 30, 9, 2, 2); });
  add("tree-s2", 40, 34, (c) => { base(c, 40, 34); R(c, "#4a8a55", 20, 16, 1, 9); R(c, "#6fbf76", 16, 15, 4, 2); R(c, "#8fd68c", 21, 13, 4, 2); R(c, "#6fbf76", 21, 18, 3, 1); R(c, "#a9e39a", 19, 11, 2, 3); });
  add("tree-s3", 44, 50, (c) => { base(c, 44, 50); trunk(c, 21, 24, 3, 19); foliage(c, 44, 50, [[22, 19, 10, 9], [17, 22, 6, 5], [27, 21, 6, 5]], LEAF_WARM, 340); }, true);
  add("tree-s4", 64, 72, (c) => {
    base(c, 64, 72); trunk(c, 29, 40, 6, 25); R(c, "#7a543d", 21, 38, 9, 3); R(c, "#7a543d", 34, 36, 9, 3);
    foliage(c, 64, 72, [[32, 28, 22, 14], [19, 31, 12, 9], [45, 30, 12, 9], [32, 17, 15, 11]], LEAF_WARM, 341);
    for (let i = 0; i < 26; i++) R(c, i % 3 ? "#fde4ec" : "#ffffff", 14 + hash2(i, 1, 342) * 36, 10 + hash2(i, 2, 342) * 28, 2, 2);
  }, true);
  add("tree-s5", 88, 92, (c) => {
    base(c, 88, 92); trunk(c, 40, 54, 8, 31); R(c, "#7a543d", 27, 50, 14, 4); R(c, "#7a543d", 47, 47, 14, 4); R(c, "#9a7050", 27, 50, 12, 1);
    foliage(c, 88, 92, [[44, 38, 34, 18], [22, 42, 17, 13], [66, 41, 17, 13], [32, 24, 20, 14], [56, 23, 20, 14], [44, 16, 18, 12]], ALMOND, 343, 0.45);
    for (let i = 0; i < 20; i++) R(c, i % 2 ? "#e58fb2" : "#8fc487", 12 + hash2(i, 1, 344) * 64, 14 + hash2(i, 2, 344) * 38, 2, 1);
  }, true);

  // --- little things
  add("petal", 3, 3, (c) => { R(c, "#ffc9de", 0, 0, 2, 2); R(c, "#ff9cc0", 1, 1, 2, 2); });
  add("heart", 7, 6, (c) => { R(c, "#ff5c8a", 1, 0, 2, 1); R(c, "#ff5c8a", 4, 0, 2, 1); R(c, "#ff5c8a", 0, 1, 7, 2); R(c, "#ff5c8a", 1, 3, 5, 1); R(c, "#ff5c8a", 2, 4, 3, 1); R(c, "#ff5c8a", 3, 5, 1, 1); R(c, "#ffd0dc", 1, 1, 2, 1); });
  add("sparkle", 5, 5, (c) => { R(c, "#fff7c2", 2, 0, 1, 5); R(c, "#fff7c2", 0, 2, 5, 1); R(c, "#ffffff", 2, 2, 1, 1); });
  add("drop", 2, 4, (c) => { R(c, "#8fd3f0", 0, 1, 2, 3); R(c, "#ffffff", 0, 0, 1, 2); });
  add("puff", 6, 5, (c) => { disc(c, "rgba(255,255,255,.75)", 3, 2.5, 3, 2.4); });
  add("dust", 3, 2, (c) => R(c, "rgba(240,226,190,.7)", 0, 0, 3, 2));
  add("note", 6, 8, (c) => { R(c, "#ffe9a8", 4, 0, 1, 6); R(c, "#ffe9a8", 1, 5, 4, 2); R(c, "#ffe9a8", 5, 1, 1, 2); });
  add("skylantern", 9, 12, (c) => { R(c, "#f29a4a", 1, 1, 7, 8); R(c, "#ffc774", 2, 1, 4, 7); R(c, "#ffeeb4", 3, 5, 3, 4); R(c, "#a85a34", 2, 9, 5, 1); R(c, "#ffdf8a", 4, 10, 1, 2); });
  add("butterfly-0", 7, 5, (c) => { R(c, "#9fd0ff", 0, 0, 3, 3); R(c, "#9fd0ff", 4, 0, 3, 3); R(c, "#6fa8ea", 1, 3, 2, 2); R(c, "#6fa8ea", 4, 3, 2, 2); R(c, "#241c3a", 3, 1, 1, 4); });
  add("butterfly-1", 7, 5, (c) => { R(c, "#9fd0ff", 2, 0, 1, 3); R(c, "#9fd0ff", 4, 0, 1, 3); R(c, "#241c3a", 3, 1, 1, 4); });
  for (let i = 0; i < 4; i++) add(`bloom-${i}`, 7, 11, (c) => { const col = ["#f485b4", "#fff0cf", "#b9a4ff", "#ff9a78"][i]; R(c, "#3a8c61", 3, 5, 1, 6); R(c, "#52a672", 1, 7, 2, 1); R(c, "#52a672", 4, 8, 2, 1); R(c, col, 2, 0, 3, 5); R(c, col, 1, 1, 5, 3); R(c, shade(col, -0.18), 1, 3, 5, 1); R(c, "#f5c95c", 3, 2, 1, 1); });
}

/* ------------------------------------------------------------------ facades */

function blueDoor(c: Ctx, x: number, y: number, w = 14, h = 23) {
  R(c, "#d9a24c", x - 2, y - 2, w + 4, h + 2); R(c, "#f4efe2", x - 1, y - 1, w + 2, h + 1);
  disc(c, "#d9a24c", x + w / 2, y, w / 2 + 2, 5); disc(c, "#f4efe2", x + w / 2, y + 0.5, w / 2 + 1, 4);
  disc(c, "#1f5a97", x + w / 2, y + 1.5, w / 2, 4);
  R(c, "#1f5a97", x, y + 1, w, h - 1); R(c, "#2f78bd", x + 1, y + 2, w / 2 - 1, h - 2); R(c, "#2f78bd", x + w / 2 + 1, y + 2, w / 2 - 2, h - 2);
  for (let i = 0; i < 3; i++) for (const dx of [2, 4, w - 6, w - 4]) R(c, "#15304f", x + dx + 1, y + 5 + i * 5, 1, 1);
  R(c, "#15304f", x + w / 2 - 0.5, y, 1, h); R(c, "#ffd27a", x + w / 2 - 2, y + 12, 1, 2); R(c, "#ffd27a", x + w / 2 + 1, y + 12, 1, 2);
  R(c, "#b9b0c4", x - 3, y + h - 1, w + 6, 2);
}
function litWindow(c: Ctx, x: number, y: number, w: number, h: number, grille = false) {
  R(c, "#1f5a97", x - 2, y - 2, w + 4, h + 4); R(c, "#2f78bd", x - 2, y - 2, w + 4, 1);
  R(c, "#ffcc78", x, y, w, h); R(c, "#ffe9b0", x, y, w, Math.floor(h / 2)); R(c, "#fff8dc", x + 1, y + 1, 2, 3);
  if (grille) { for (let i = 1; i < w; i += 3) R(c, "#1f5a97", x + i, y, 1, h); for (let i = 2; i < h; i += 4) R(c, "#1f5a97", x, y + i, w, 1); }
  else { R(c, "#1f5a97", x + Math.floor(w / 2), y, 1, h); R(c, "#1f5a97", x, y + Math.floor(h / 2), w, 1); }
  R(c, "#b9b0c4", x - 3, y + h + 2, w + 6, 2);
}
function walls(c: Ctx, x: number, y: number, w: number, h: number) {
  R(c, "#cfc6d6", x, y, w, h); R(c, "#f3eee6", x + 1, y, w - 3, h - 2); R(c, "#e4dbdd", x + 1, y, w - 3, 5);
  for (let i = 0; i < (w * h) / 70; i++) R(c, i % 2 ? "#e6dedd" : "#fffaf2", x + 2 + hash2(i, w, 360) * (w - 7), y + 6 + hash2(i, h, 361) * (h - 10), 3, 1);
  R(c, "#a99fba", x, y + h - 3, w, 3);
}
function tiles(c: Ctx, x: number, y: number, w: number, h: number, col: string) {
  R(c, shade(col, -0.45), x, y, w, h);
  for (let j = 0; j < h - 1; j += 4) for (let i = 0; i < w; i += 6) {
    const o = (j / 4) % 2 ? 3 : 0, xx = x + i - o; if (xx < x - 2 || xx + 5 > x + w) continue;
    const t = shade(col, (hash2(i, j, 362) - 0.5) * 0.22); R(c, t, Math.max(x, xx), y + j, 5, 3); R(c, shade(t, 0.28), Math.max(x, xx), y + j, 4, 1);
  }
  R(c, shade(col, 0.35), x, y, w, 1);
}
function vines(c: Ctx, w: number, h: number, blobs: Blob[], seed: number) {
  const [tmp, t] = canvas(w, h);
  foliage(t, w, h, blobs, BOUG, seed, 0.75);
  for (let i = 0; i < blobs.length * 5; i++) { const b = blobs[i % blobs.length]; R(t, "#3a8c61", b[0] + (hash2(i, 1, seed) - 0.5) * b[2] * 1.8, b[1] + (hash2(i, 2, seed) - 0.5) * b[3] * 1.8, 2, 1); }
  c.drawImage(tmp, 0, 0);
}
function pot(c: Ctx, x: number, y: number, bloom: string) {
  R(c, "#a8562f", x, y, 8, 7); R(c, "#cf7848", x, y, 8, 2); R(c, "#cf7848", x + 1, y + 2, 2, 4);
  R(c, "#3a8c61", x, y - 5, 8, 5); R(c, "#52a672", x + 1, y - 7, 5, 4); R(c, bloom, x + 1, y - 6, 2, 2); R(c, bloom, x + 5, y - 4, 2, 2); R(c, bloom, x + 4, y - 8, 2, 2);
}

export const FACADE_H: Record<string, number> = { cafe: 106, cinema: 104, home: 116 };

export function makeFacades(scene: Phaser.Scene) {
  { // Café — purple roof kept from the first island, striped awning, terrace lights
    const W = 128, H = FACADE_H.cafe, [cv, c] = canvas(W, H);
    walls(c, 4, 44, W - 8, H - 44); tiles(c, 0, 22, W, 24, "#7a55ad"); R(c, "#4a3270", 0, 45, W, 2);
    R(c, "#a8562f", 98, 8, 10, 16); R(c, "#cf7848", 98, 8, 4, 16); R(c, "#6d3a24", 96, 6, 14, 3);
    for (let i = 0; i < 12; i++) { const x = 8 + i * 9.4; R(c, i % 2 ? "#e8697e" : "#fff3e4", x, 52, 9.4, 11); R(c, i % 2 ? "#c04c66" : "#d9c9c4", x, 61, 9.4, 2); R(c, i % 2 ? "#e8697e" : "#fff3e4", x + 1, 63, 7, 2); }
    R(c, "#4a3270", 7, 51, 115, 1);
    litWindow(c, 14, 70, 20, 17); litWindow(c, 96, 70, 20, 17); blueDoor(c, 65, 80, 14, 25);
    R(c, "#241c3a", 20, 77, 4, 10); R(c, "#241c3a", 28, 79, 3, 8); // silhouettes: someone is home
    R(c, "#4a3270", 40, 29, 42, 15); R(c, "#ffd27a", 41, 30, 40, 13); R(c, "#4a3270", 43, 32, 36, 9);
    R(c, "#fff3e4", 56, 33, 8, 5); R(c, "#fff3e4", 64, 34, 2, 3); R(c, "#fff3e4", 54, 39, 12, 1); R(c, "#ffd27a", 48, 35, 2, 2); R(c, "#ffd27a", 71, 35, 2, 2);
    R(c, "#5f3d29", 42, 86, 14, 19); R(c, "#26343a", 43, 87, 12, 13); R(c, "#dfeee4", 45, 89, 7, 1); R(c, "#dfeee4", 45, 92, 5, 1); R(c, "#ff9ac0", 45, 95, 8, 1);
    pot(c, 84, 98, "#ff9ac0"); pot(c, 4, 98, "#ffe27a");
    outline(c, 0, W, H, INK, 200); addTexture(scene, "bld-cafe", cv);
  }
  { // Cinema
    const W = 144, H = FACADE_H.cinema, [cv, c] = canvas(W, H);
    walls(c, 4, 34, W - 8, H - 34); tiles(c, 0, 14, W, 22, "#b03a58"); R(c, "#6e1f35", 0, 35, W, 2);
    R(c, "#6e1f35", 26, 2, 92, 34); R(c, "#e8c46a", 28, 4, 88, 30); R(c, "#3a1530", 30, 6, 84, 26);
    for (let i = 0; i < 22; i++) { R(c, i % 2 ? "#fff6cf" : "#ffb84f", 29 + i * 4, 4, 2, 2); R(c, i % 2 ? "#ffb84f" : "#fff6cf", 29 + i * 4, 32, 2, 2); }
    const L: Record<string, string[]> = { C: ["111", "100", "100", "100", "111"], I: ["1", "1", "1", "1", "1"], N: ["1001", "1101", "1011", "1001", "1001"], E: ["111", "100", "110", "100", "111"], M: ["10001", "11011", "10101", "10001", "10001"], A: ["0110", "1001", "1111", "1001", "1001"] };
    let x = 38; for (const ch of "CINEMA") { L[ch].forEach((row, j) => [...row].forEach((b, i) => { if (b === "1") R(c, "#ffe9b0", x + i * 2, 13 + j * 2, 2, 2); })); x += L[ch][0].length * 2 + 4; }
    R(c, "#6e1f35", 20, 52, 104, 6); R(c, "#e8c46a", 20, 52, 104, 1); for (let i = 0; i < 17; i++) R(c, "#fff6cf", 23 + i * 6, 55, 2, 2);
    for (const [px, col] of [[14, "#2f6db0"], [108, "#7a55ad"]] as const) { R(c, "#5f3d29", px, 62, 22, 30); R(c, col, px + 2, 64, 18, 26); disc(c, "#ffd27a", px + 11, 73, 5, 5); R(c, "#241c3a", px + 7, 80, 3, 8); R(c, "#241c3a", px + 12, 80, 3, 8); }
    blueDoor(c, 65, 78, 14, 25); R(c, "#d23d63", 44, 90, 2, 14); R(c, "#d23d63", 96, 90, 2, 14); R(c, "#e8c46a", 44, 88, 2, 2); R(c, "#e8c46a", 96, 88, 2, 2);
    R(c, "#fff3e4", 62, 88, 20, 7); R(c, "#d23d63", 64, 91, 16, 1);
    outline(c, 0, W, H, INK, 200); addTexture(scene, "bld-cinema", cv);
  }
  { // Darna — white house, blue shutters, moucharabieh and a bougainvillea that has taken over one corner
    const W = 128, H = FACADE_H.home, [cv, c] = canvas(W, H);
    walls(c, 10, 48, 106, H - 48); tiles(c, 6, 26, 114, 24, "#3f86b8"); R(c, "#1f5a97", 6, 49, 114, 2);
    walls(c, 40, 8, 46, 24); tiles(c, 37, 2, 52, 9, "#3f86b8"); litWindow(c, 55, 15, 16, 12, true);
    R(c, "#a8562f", 98, 12, 10, 17); R(c, "#cf7848", 98, 12, 4, 17); R(c, "#6d3a24", 96, 10, 14, 3);
    litWindow(c, 20, 62, 17, 18); litWindow(c, 89, 62, 17, 18);
    for (const x of [14, 38, 83, 107]) { R(c, "#1f5a97", x, 61, 4, 20); R(c, "#2f78bd", x, 61, 3, 20); for (let i = 0; i < 6; i++) R(c, "#1f5a97", x, 63 + i * 3, 3, 1); }
    blueDoor(c, 56, 89, 15, 26); R(c, "#ffd27a", 48, 86, 4, 6); R(c, "#2c2744", 47, 84, 6, 2); R(c, "#2c2744", 48, 92, 4, 1);
    vines(c, W, H, [[14, 52, 13, 8], [9, 66, 7, 11], [8, 84, 6, 10], [28, 48, 11, 6], [9, 100, 6, 9], [112, 50, 10, 6], [118, 60, 5, 8]], 371);
    pot(c, 78, 108, "#ff9ac0"); pot(c, 40, 108, "#ffffff");
    outline(c, 0, W, H, INK, 200); addTexture(scene, "bld-home", cv);
  }
  { // Castle transformed into Maram's cozy Bookshop & Stationery Store on Midnight Hill!
    const W = 72, H = 96, [cv, c] = canvas(W, H);
    const stone = (x: number, y: number, w: number, h: number) => {
      R(c, "#6e5c78", x, y, w, h); R(c, "#a08fa3", x + 1, y, w - 3, h);
      for (let j = 0; j < h; j += 5) for (let i = 0; i < w - 3; i += 8) { const xx = x + 1 + i + ((j / 5) % 2 ? 4 : 0); if (xx + 7 < x + w - 1) { R(c, ["#b4a2b3", "#a795aa", "#c2b0be"][Math.floor(hash2(xx, j, 380) * 3)], xx, y + j, 7, 4); R(c, "#d5c6cf", xx, y + j, 6, 1); } }
    };
    const crown = (x: number, y: number, w: number) => { for (let i = 0; i < w; i += 7) { R(c, "#6e5c78", x + i, y, 5, 7); R(c, "#c2b0be", x + i, y, 4, 5); } R(c, "#6e5c78", x - 1, y + 6, w + 1, 3); };
    stone(12, 40, 48, 56); crown(12, 33, 48); stone(2, 26, 17, 70); crown(1, 19, 19); stone(53, 26, 17, 70); crown(52, 19, 19);
    // Warm honey-lit upper tower windows with tiny miniature bookshelves visible inside
    for (const x of [6, 57]) { disc(c, "#3b2f4d", x + 4.5, 42, 4, 5); R(c, "#3b2f4d", x + 1, 42, 7, 11); R(c, "#ffd27a", x + 2, 41, 5, 11); R(c, "#fff3c0", x + 2, 41, 2, 5); R(c, "#8c4e5a", x + 2, 48, 2, 3); R(c, "#3d8b80", x + 5, 48, 2, 3); R(c, "#3b2f4d", x + 4, 38, 1, 14); }
    // Rose-and-gold stained glass window above bookshop signboard
    disc(c, "#3b2f4d", 36, 52, 8, 8); disc(c, "#ffd27a", 36, 52, 6, 6); disc(c, "#e58fb2", 36, 52, 3, 3); R(c, "#3b2f4d", 35, 45, 1, 14); R(c, "#3b2f4d", 29, 51, 14, 1);
    // Bookshop striped rose & cream scallop awning above the arched wooden door!
    for (let i = 0; i < 8; i++) {
      const ax = 16 + i * 5;
      R(c, i % 2 ? "#fff3e4" : "#e0668f", ax, 66, 5, 8);
      R(c, i % 2 ? "#dfd0c2" : "#b8436c", ax, 72, 5, 2);
      R(c, i % 2 ? "#fff3e4" : "#e0668f", ax + 1, 74, 3, 1);
    }
    R(c, "#5f3d29", 15, 65, 42, 1);
    // Hanging golden Book & Quill signboard on the left tower
    R(c, "#4c3228", 11, 56, 7, 1);
    R(c, "#d9a24c", 9, 57, 11, 8);
    R(c, "#fff8ea", 10, 58, 9, 6);
    R(c, "#3b8a82", 11, 59, 3, 4); R(c, "#e0668f", 15, 59, 3, 4);
    // Arched Sidi-Bou-Saïd blue-trimmed wooden bookshop door
    disc(c, "#3b2f4d", 36, 79, 10, 8); R(c, "#3b2f4d", 26, 79, 20, 17);
    disc(c, "#255e99", 36, 79.5, 8, 6.5); R(c, "#255e99", 28, 79, 16, 17);
    R(c, "#2f78bd", 29, 78, 6, 18); R(c, "#2f78bd", 37, 78, 6, 18);
    R(c, "#ffd27a", 31, 82, 3, 4); R(c, "#fff3c0", 38, 82, 3, 4);
    R(c, "#e8c46a", 39, 88, 2, 2);
    // Warm shop display window glows flanking the door + jasmine/bougainvillea vines!
    for (const wx of [19, 49]) { R(c, "#3b2f4d", wx, 80, 5, 11); R(c, "#ffd27a", wx + 1, 81, 3, 9); R(c, "#fff3c0", wx + 1, 81, 2, 3); R(c, "#b8546e", wx + 1, 87, 3, 2); }
    foliage(c, W, H, [[4, 90, 6, 7], [68, 88, 6, 9], [3, 78, 4, 6], [67, 72, 4, 5]], LEAF, 381, 0.7);
    for (const [fx, fy, col] of [[5, 87, "#ff8fb4"], [3, 76, "#fff8ea"], [66, 85, "#ff8fb4"], [68, 70, "#fff8ea"]] as const) R(c, col, fx, fy, 2, 2);
    outline(c, 0, W, H, INK, 200); addTexture(scene, "castle", cv);
  }
}
