/**
 * Hand-crafted procedural pixel art for Maram's Bookshop & Stationery Store.
 * Follows the Art Bible: warm amber light, Sidi-Bou-Saïd cobalt accents, no pure black outlines,
 * crisp 1:1 native pixels with ordered dithering and contact shadows.
 */
import type Phaser from "phaser";
import { COUNTER_ANCHORS, GALLERY, GALLERY_FRAMES } from "./gallery";
import type { Light } from "./interiors";
import { hash2 } from "./map";
import { addTexture, canvas, contact, disc, foliage, outline, R, rgb, shade, type Ctx } from "./pixels";

const INK = rgb("#2c1e38");

function planks(c: Ctx, x: number, y: number, w: number, h: number, cols: string[], lo: string, hi: string) {
  for (let j = 0; j < h; j += 9) {
    for (let i = -36; i < w; i += 36) {
      const xx = x + i + Math.floor(hash2(j, 3, 702) * 32);
      const l = Math.max(x, xx), r = Math.min(x + w, xx + 36);
      if (r <= l) continue;
      R(c, cols[Math.floor(hash2(i, j, 703) * cols.length)], l, y + j, r - l, Math.min(9, h - j));
      R(c, hi, l, y + j, r - l, 1);
      R(c, lo, l, y + Math.min(h - 1, j + 8), r - l, 1);
      R(c, lo, r - 1, y + j, 1, Math.min(8, h - j));
      if (hash2(i, j, 704) > 0.68 && l + 12 < r) R(c, lo, l + 7, y + j + 4, 4, 1);
    }
  }
}

function zellige(c: Ctx, x: number, y: number, w: number, h: number) {
  for (let j = 0; j < h; j += 4) {
    for (let i = 0; i < w; i += 4) {
      const k = ((i >> 2) + (j >> 2)) & 3;
      R(c, ["#2f6db0", "#f4efe2", "#3c9ea3", "#f4efe2"][k], x + i, y + j, Math.min(4, w - i), Math.min(4, h - j));
      if (i + 3 < w) R(c, "rgba(28,36,68,.24)", x + i + 3, y + j, 1, Math.min(4, h - j));
      if (k === 1 && i + 2 < w && j + 2 < h) R(c, "#d9a24c", x + i + 1, y + j + 1, 1, 1);
    }
  }
}

function archedWindow(c: Ctx, x: number, y: number, w: number, h: number) {
  // Arch surround in Sidi-Bou-Saïd blue + cream sill
  disc(c, "#255e99", x + w / 2, y + 6, w / 2 + 3, 8);
  R(c, "#255e99", x - 3, y + 5, w + 6, h - 2);
  disc(c, "#387dc2", x + w / 2, y + 5, w / 2 + 2, 7);
  // Starry twilight sky inside
  for (let j = 0; j < h; j++) {
    const col = j < 6 ? "#1b2152" : j < 14 ? "#2c3473" : j < 20 ? "#5a4d8f" : "#304a84";
    R(c, col, x, y + j, w, 1);
  }
  disc(c, "#1b2152", x + w / 2, y + 6, w / 2, 6);
  // Tiny stars & crescent moon
  for (let i = 0; i < 5; i++) R(c, "#fff5d2", x + 3 + hash2(i, x, 710) * (w - 6), y + 2 + hash2(i, y, 711) * 14, 1, 1);
  R(c, "#ffefb8", x + w - 8, y + 4, 4, 4);
  R(c, "#1b2152", x + w - 7, y + 4, 2, 2);
  // Mullions
  R(c, "#255e99", x + Math.floor(w / 2) - 1, y, 2, h);
  R(c, "#255e99", x, y + Math.floor(h * 0.56), w, 2);
  // Cream ledge + tiny potted jasmine
  R(c, "#f6efe2", x - 4, y + h + 1, w + 8, 3);
  R(c, "#d8c8b6", x - 4, y + h + 3, w + 8, 1);
  R(c, "#c06e4d", x + 2, y + h - 3, 5, 4);
  R(c, "#4a9567", x + 1, y + h - 5, 7, 3);
  R(c, "#fff8ea", x + 2, y + h - 6, 2, 2);
  R(c, "#ff9ec0", x + 5, y + h - 5, 2, 1);
}

function bookshelfVertical(c: Ctx, x: number, y: number, w: number, h: number, seed: number, accent: string) {
  R(c, "#38222d", x, y, w, h);
  R(c, "#6b4232", x + 1, y + 1, w - 2, h - 2);
  R(c, "#915d43", x + 1, y + 1, 2, h - 2);
  const cols = ["#b8546e", "#3d8b80", "#d49f4c", "#6c5296", "#c9b591", "#3a6ea8", "#d98258", "#df8ca8"];
  for (let j = y + 3; j + 11 <= y + h - 3; j += 12) {
    R(c, "#422726", x + 2, j, w - 4, 10);
    let i = x + 3;
    while (i < x + w - 4) {
      const k = hash2(i, j, seed);
      const bw = k > 0.7 ? 4 : 3;
      const bh = 6 + Math.floor(k * 4);
      const col = cols[Math.floor(hash2(i, j, seed + 1) * cols.length)];
      R(c, col, i, j + 10 - bh, bw, bh);
      R(c, shade(col, 0.28), i, j + 10 - bh, 1, bh);
      R(c, "#f2d89b", i + 1, j + 12 - bh, Math.max(1, bw - 2), 1);
      i += bw;
    }
    R(c, "#b98452", x + 1, j + 10, w - 2, 2);
  }
  // Top accent plaque bar matching the book genre
  R(c, accent, x + 3, y + 1, w - 6, 3);
  R(c, shade(accent, 0.35), x + 4, y + 1, w - 8, 1);
}

function chairReading(c: Ctx, x: number, y: number) {
  contact(c, x, y + 4, 11, 4, 0.3);
  R(c, "#61253f", x - 9, y - 15, 18, 19);
  R(c, "#b24c74", x - 8, y - 14, 16, 15);
  R(c, "#d87399", x - 8, y - 14, 16, 3);
  R(c, "#d87399", x - 6, y - 5, 12, 6);
  R(c, "#91385c", x - 9, y - 8, 3, 12);
  R(c, "#91385c", x + 6, y - 8, 3, 12);
  // tiny throw pillow
  R(c, "#ffe1a0", x - 5, y - 9, 6, 5);
  R(c, "#e0ae56", x - 5, y - 5, 6, 1);
  // wooden feet
  R(c, "#5c3926", x - 8, y + 2, 2, 3);
  R(c, "#5c3926", x + 6, y + 2, 2, 3);
}

function paintBookshopBase(scene: Phaser.Scene) {
  const W = GALLERY.w, H = GALLERY.h;
  const [cv, c] = canvas(W, H);

  // Outer frame
  R(c, "#1a132c", 0, 0, W, H);
  R(c, "#5d4375", 3, 3, W - 6, H - 6);
  R(c, "#8f6faa", 3, 3, W - 6, 2);

  // Back wall: warm cream-apricot lime plaster + walnut wainscoting
  R(c, "#efd9c2", 8, 8, W - 16, 52);
  R(c, "#f6e5d1", 8, 8, W - 16, 24);
  for (let i = 0; i < 120; i++) {
    R(c, i % 2 ? "#e5c8aa" : "#fbf0e0", 10 + hash2(i, 1, 700) * (W - 22), 10 + hash2(i, 2, 700) * 32, 4, 1);
  }
  // Subtle wood vertical beams for castle-bookshop charm
  for (const bx of [58, 120, 180, 236, 326]) {
    R(c, "#6b4331", bx, 8, 5, 50);
    R(c, "#8d5c43", bx + 1, 8, 2, 50);
  }
  R(c, "#5a3628", 8, 44, W - 16, 2);
  R(c, "#7c503a", 8, 46, W - 16, 12);
  for (let x = 12; x < W - 14; x += 12) R(c, "#5f3a2a", x, 46, 1, 12);
  R(c, "#4d2f23", 8, 58, W - 16, 2);

  // Honey-oak floor planks
  planks(c, 8, 60, W - 16, H - 68, ["#a66f4c", "#9c6543", "#b17954"], "#73462f", "#c79169");
  // Crisp wall-to-floor crease & soft ambient shadows
  R(c, "rgba(30,14,40,.46)", 8, 59, W - 16, 4);
  R(c, "rgba(38,18,46,.22)", 8, 63, W - 16, 5);
  R(c, "rgba(38,18,46,.2)", 8, 60, 4, H - 68);
  R(c, "rgba(38,18,46,.2)", W - 12, 60, 4, H - 68);

  // Arched castle windows overlooking starry sky
  archedWindow(c, 28, 12, 24, 24);
  archedWindow(c, 336, 12, 20, 24);

  // Gilded Memory Gallery Frames (M007.1 preserved seamlessly!)
  for (const f of GALLERY_FRAMES) {
    const x = f.x - GALLERY.x;
    R(c, "#38222e", x - 16, 14, 32, 28);
    R(c, "#b9813e", x - 15, 13, 30, 27);
    R(c, "#f2c972", x - 15, 13, 30, 2);
    R(c, "#f2c972", x - 15, 13, 2, 27);
    R(c, "#7d5233", x - 12, 16, 24, 21);
    R(c, "#f3e6ca", x - 10, 18, 20, 17);
    if (f.id === "library") {
      R(c, "#4f8a80", x - 7, 22, 4, 10); R(c, "#b8546e", x - 3, 20, 4, 12); R(c, "#d0a052", x + 1, 23, 5, 9); R(c, "#8c5938", x - 8, 32, 16, 2);
    } else if (f.id === "pizza") {
      disc(c, "#c98a4b", x, 26, 7, 6); disc(c, "#e0603f", x, 26, 6, 5); disc(c, "#ffe08e", x, 26, 5, 4); R(c, "#d23d3d", x - 3, 24, 2, 2); R(c, "#3a8c61", x + 1, 26, 2, 1);
    } else {
      R(c, "#d23d63", x - 7, 21, 14, 3); R(c, "#ffffff", x - 7, 24, 14, 8);
      for (let i = 0; i < 5; i++) R(c, "#7a55ad", x - 6 + i * 2.5, 26, 1, 2);
      for (let i = 0; i < 5; i++) R(c, i === 4 ? "#d23d63" : "#c3bcd4", x - 6 + i * 2.5, 29, 1, 2);
    }
    // tiny warm brass picture lamp
    R(c, "#d9a24c", x - 4, 10, 8, 2);
    R(c, "#fff3c2", x - 2, 12, 4, 1);
  }

  // Bookshop chalkboard behind Iheb's cash register!
  R(c, "#5a3628", 246, 13, 72, 31);
  R(c, "#b07b4a", 247, 14, 70, 29);
  R(c, "#23363b", 249, 16, 66, 25);
  // Crisp chalk sketch lines ("MAKTABET MARAM" vibe + little heart & book)
  R(c, "#fff0dc", 254, 20, 32, 2);
  R(c, "#ffa6c5", 254, 25, 22, 2);
  R(c, "#ffe09a", 254, 30, 38, 1);
  R(c, "#d8f0e4", 254, 34, 28, 1);
  disc(c, "#ff8fb4", 302, 24, 3, 2.5);
  R(c, "#ff8fb4", 301, 26, 3, 2);
  R(c, "#fff0dc", 296, 32, 12, 5);
  R(c, "#23363b", 302, 32, 1, 5);

  // Zellige tile backsplash aligned cleanly behind the marble register counter
  zellige(c, 212, 48, 92, 10);
  R(c, "#5a3628", 212, 47, 92, 1);

  // Warm wall sconces
  for (const sx of [66, 182, 240, 328]) {
    R(c, "#38222e", sx - 3, 30, 7, 2);
    R(c, "#e8c46a", sx - 2, 29, 5, 1);
    R(c, "#fff6df", sx - 1, 23, 3, 6);
    R(c, "#ffb64c", sx - 1, 19, 3, 4);
    R(c, "#fff6cf", sx, 20, 1, 2);
  }

  // Ornate rose-and-gold runner carpet from door toward center
  R(c, "#4a243e", 162, 148, 44, 86);
  R(c, "#873b5d", 164, 150, 40, 84);
  R(c, "#e3b474", 166, 152, 36, 80);
  R(c, "#9e486e", 168, 154, 32, 76);
  for (let y = 160; y < 224; y += 12) {
    R(c, "#f6d598", 182, y, 4, 4);
    R(c, "#6f2e4b", 183, y + 1, 2, 2);
    R(c, "#f6d598", 174, y + 6, 2, 2);
    R(c, "#f6d598", 192, y + 6, 2, 2);
  }

  // Cozy round reading nook rug (right side)
  disc(c, "#592b46", 316, 192, 34, 24);
  disc(c, "#a44b71", 316, 191, 32, 22);
  disc(c, "#f5d7b0", 316, 191, 26, 18);
  disc(c, "#c06287", 316, 191, 24, 16);
  disc(c, "#f9ead2", 316, 191, 14, 9);

  // Hand-woven teal & gold geometric rug in front of the bookshelves
  R(c, "#38223d", 42, 108, 36, 68);
  R(c, "#3b6e6c", 44, 110, 32, 64);
  R(c, "#e9c480", 46, 112, 28, 60);
  R(c, "#4f8a85", 48, 114, 24, 56);
  for (let y = 122; y <= 162; y += 16) {
    R(c, "#f6d598", 58, y - 3, 4, 6);
    R(c, "#f6d598", 56, y - 1, 8, 2);
    R(c, "#b24c74", 59, y - 1, 2, 2);
  }
  for (let x = 50; x <= 68; x += 6) {
    R(c, "#f6d598", x, 115, 2, 2);
    R(c, "#f6d598", x, 167, 2, 2);
  }
  // Tiny standing brass globe tucked near the bookshelf wall
  R(c, "#5a3628", 58, 70, 2, 7);
  R(c, "#5a3628", 55, 76, 8, 2);
  disc(c, "#3f7fc0", 59, 66, 6, 6);
  disc(c, "#5fae6e", 57, 64, 3, 2.5);
  R(c, "#5fae6e", 61, 68, 2, 2);
  R(c, "#e8c46a", 52, 65, 1, 3);
  // Woven cream tote basket beside lower bookshelf
  R(c, "#8c5c40", 35, 184, 10, 8);
  R(c, "#d9b07d", 36, 185, 8, 6);
  R(c, "#fff3e4", 37, 181, 3, 4);
  R(c, "#ff9ec0", 40, 182, 3, 3);

  // --- LEFT WALL BOOKSHELVES (3 genre sections!) ---
  bookshelfVertical(c, 10, 56, 24, 48, 720, "#3b8a82");  // Novel (teal)
  bookshelfVertical(c, 10, 104, 24, 48, 724, "#d65d82"); // Poetry (rose)
  bookshelfVertical(c, 10, 152, 24, 46, 728, "#5463a8"); // Journal (indigo)
  // Cute wooden rolling ladder leaned between Novel & Poetry
  R(c, "#6b4331", 32, 72, 2, 62);
  R(c, "#6b4331", 37, 72, 2, 62);
  for (let ly = 78; ly < 130; ly += 8) R(c, "#c4905c", 32, ly, 7, 2);
  // Floor stack of cozy books near lower-left corner
  R(c, "#3d8b80", 16, 214, 14, 4);
  R(c, "#d49f4c", 17, 210, 12, 4);
  R(c, "#b8546e", 18, 207, 11, 3);
  R(c, "#fff3e4", 26, 211, 1, 2);

  // --- CENTER-LEFT STATIONERY & GIFT-WRAPPING ISLAND (100..174, 104..138) ---
  contact(c, 137, 139, 39, 6, 0.32);
  R(c, "#3d252c", 100, 108, 74, 30);
  R(c, "#7d4f37", 101, 124, 72, 13);
  R(c, "#5a3628", 101, 136, 72, 2);
  // Drawer pulls on front
  for (const dx of [118, 138, 158]) { R(c, "#5a3628", dx - 8, 127, 16, 7); R(c, "#e8c46a", dx - 2, 130, 4, 2); }
  // Tabletop honey oak
  R(c, "#c99561", 99, 103, 76, 22);
  R(c, "#e0b07a", 99, 103, 76, 2);
  R(c, "#94643f", 99, 123, 76, 2);
  // Left half: Stationery bar (notebooks, fountain pens, pastel washi rolls)
  R(c, "#e58fb2", 104, 107, 9, 12); R(c, "#ffc8de", 105, 108, 7, 2);
  R(c, "#5f9fd8", 114, 106, 8, 13); R(c, "#a4d4f5", 115, 107, 6, 2);
  R(c, "#52a672", 123, 108, 8, 11); R(c, "#ffd27a", 125, 111, 4, 1);
  // Pen jar
  R(c, "#d9a24c", 105, 118, 6, 4); R(c, "#fff8ea", 106, 116, 1, 4); R(c, "#2f6db0", 108, 115, 1, 5); R(c, "#d23d63", 110, 116, 1, 4);
  // Pastel washi spools
  R(c, "#ff9ec0", 116, 120, 4, 3); R(c, "#ffe18e", 121, 120, 4, 3); R(c, "#9ed8f2", 126, 120, 4, 3);
  // Right half: Gift-Wrapping Desk (kraft paper roll, satin ribbon spools, brass scissors)
  R(c, "#d6b084", 142, 106, 28, 15);
  R(c, "#ebd0ab", 143, 107, 26, 2);
  R(c, "#b38355", 144, 104, 24, 3);
  // Satin ribbon spools
  for (const [rx, col] of [[146, "#e0668f"], [154, "#ffd27a"], [162, "#3f86b8"]] as const) {
    R(c, shade(col, -0.25), rx, 114, 5, 5);
    R(c, col, rx + 1, 114, 3, 5);
    R(c, "#f4efe2", rx - 1, 113, 7, 1);
    R(c, "#f4efe2", rx - 1, 119, 7, 1);
  }
  // Tiny brass scissors
  R(c, "#d9a24c", 169, 112, 2, 5);
  R(c, "#fff3e4", 168, 110, 4, 2);

  // --- RIGHT-CENTER BRASS CASH REGISTER COUNTER (212..304, 90..118) ---
  contact(c, 258, 120, 48, 6, 0.34);
  R(c, "#38222e", 212, 92, 92, 27);
  // Cream marble top
  R(c, "#efe9f4", 211, 88, 94, 17);
  R(c, "#ffffff", 211, 88, 94, 2);
  R(c, "#bcb1cc", 211, 103, 94, 2);
  for (let i = 0; i < 8; i++) R(c, "#d5cde0", 216 + hash2(i, 2, 740) * 80, 91 + hash2(i, 3, 740) * 10, 6, 1);
  // Zellige front panel
  zellige(c, 213, 105, 90, 12);
  R(c, "#6e4630", 212, 116, 92, 2);
  // Drop-off linen parcel mat (left end of counter)
  R(c, "#d9a24c", 216, 91, 24, 11);
  R(c, "#f8ead2", 218, 93, 20, 7);
  // Tiny glass bookmark case edge
  R(c, "rgba(210,240,255,.55)", 282, 91, 18, 10);
  R(c, "#e8c46a", 282, 91, 18, 1);
  R(c, "#ff8fb4", 285, 94, 3, 5);
  R(c, "#52a672", 290, 94, 3, 5);
  R(c, "#5f9fd8", 295, 94, 3, 5);

  // --- RIGHT ALCOVE: Upgrade Noticeboard & Terracotta Plant Shelf ---
  R(c, "#5a3628", 334, 58, 22, 68);
  R(c, "#8c5c40", 335, 60, 20, 64);
  R(c, "#b38054", 335, 60, 20, 2);
  // Corkboard pinned notes
  R(c, "#c99561", 337, 66, 16, 20);
  R(c, "#fff8e8", 339, 68, 5, 6); R(c, "#d23d63", 341, 68, 1, 1);
  R(c, "#ffe4b5", 346, 70, 5, 6); R(c, "#2f6db0", 348, 70, 1, 1);
  R(c, "#ffd2df", 340, 76, 6, 6); R(c, "#d9a24c", 342, 76, 1, 1);
  // Wooden flower crate at base
  R(c, "#6b4331", 336, 94, 18, 30);
  R(c, "#b8824d", 337, 95, 16, 28);
  R(c, "#52a672", 338, 92, 14, 7);
  R(c, "#fff8ea", 340, 90, 3, 3);
  R(c, "#ff9ec0", 346, 91, 3, 3);

  // --- READING NOOK (bottom-right) ---
  chairReading(c, 296, 184);
  // Round oak table holding Kteb el Jzira ledger
  contact(c, 328, 195, 17, 5, 0.3);
  R(c, "#5a3628", 326, 184, 4, 10);
  disc(c, "#6d452d", 328, 193, 8, 3);
  disc(c, "#6b4331", 328, 181, 16, 9);
  disc(c, "#c99561", 328, 179, 16, 8.5);
  disc(c, "#e0b07a", 328, 178, 13, 6.5);
  // Open Kteb el Jzira book
  R(c, "#8a3656", 319, 173, 16, 11);
  R(c, "#fff8ea", 320, 172, 7, 10);
  R(c, "#fff8ea", 328, 172, 7, 10);
  R(c, "#d4c3aa", 327, 172, 1, 10);
  R(c, "#9e8ea6", 321, 174, 5, 1); R(c, "#9e8ea6", 321, 176, 4, 1);
  R(c, "#9e8ea6", 329, 174, 5, 1); R(c, "#9e8ea6", 329, 176, 5, 1);
  R(c, "#e0668f", 332, 179, 1, 5); // ribbon bookmark
  // Cozy small pouf seat
  contact(c, 286, 218, 9, 3, 0.28);
  disc(c, "#255e99", 286, 215, 9, 5);
  disc(c, "#3f86b8", 286, 213, 8.5, 4.5);
  disc(c, "#7fc1e8", 284, 212, 4.5, 2);

  // Cozy potted plant by front door left/right
  for (const [px, py] of [[148, 224], [220, 224]] as const) {
    R(c, "#255e99", px - 6, py - 9, 12, 10);
    R(c, "#5f9fd8", px - 6, py - 9, 12, 2);
    R(c, "#f4efe2", px - 6, py - 5, 12, 1);
  }
  foliage(c, W, H, [[148, 209, 9, 8], [144, 203, 5, 5], [152, 204, 5, 5]], ["#215d46", "#317d57", "#4da06b", "#7fc98c"], 750, 0.72);
  foliage(c, W, H, [[220, 209, 9, 8], [216, 203, 5, 5], [224, 204, 5, 5]], ["#215d46", "#317d57", "#4da06b", "#7fc98c"], 752, 0.72);

  // Arched wooden exit door at bottom center
  R(c, "#1a132c", 166, H - 13, 36, 13);
  disc(c, "#2f78bd", 184, H - 5, 15, 6);
  R(c, "#2f78bd", 169, H - 6, 30, 6);
  R(c, "#ffd99a", 174, H - 3, 20, 3);
  // Welcome doormat
  R(c, "#5a324d", 168, H - 22, 32, 9);
  R(c, "#a44b71", 169, H - 21, 30, 7);
  for (let i = 0; i < 6; i++) R(c, "#fff3e4", 172 + i * 4.5, H - 18, 2, 2);

  addTexture(scene, "room-gallery", cv);
}

function paintItems(scene: Phaser.Scene) {
  const mk = (key: string, w: number, h: number, draw: (c: Ctx) => void) => {
    const [cv, c] = canvas(w, h);
    draw(c);
    outline(c, 0, w, h, INK, 225);
    addTexture(scene, key, cv);
  };

  // Books
  const book = (key: string, col: string, trim: string) =>
    mk(key, 12, 12, (c) => {
      R(c, shade(col, -0.22), 2, 2, 8, 8);
      R(c, col, 3, 1, 7, 8);
      R(c, shade(col, 0.28), 3, 1, 2, 8);
      R(c, "#fff6e6", 3, 9, 7, 2);
      R(c, trim, 5, 3, 4, 2);
      R(c, trim, 6, 6, 2, 1);
    });
  book("item-novel", "#3b8a82", "#f6d598");
  book("item-poetry", "#d65d82", "#ffe6ef");
  book("item-journal", "#4d5ea6", "#ffd27a");

  // Fountain pen + inkwell
  mk("item-pen", 12, 12, (c) => {
    R(c, "#2c2444", 2, 7, 4, 4);
    R(c, "#6f5aa6", 2, 6, 4, 1);
    R(c, "#d9a24c", 6, 7, 2, 2);
    R(c, "#fff0c4", 7, 5, 2, 2);
    R(c, "#b8546e", 8, 3, 2, 3);
    R(c, "#e884a4", 9, 1, 2, 2);
  });

  // Washi & sticker bundle
  mk("item-washi", 12, 12, (c) => {
    R(c, "#ff9ec0", 2, 3, 4, 7); R(c, "#ffd4e5", 3, 3, 1, 7);
    R(c, "#ffd27a", 5, 2, 4, 8); R(c, "#fff0c4", 6, 2, 1, 8);
    R(c, "#7fc1e8", 7, 5, 3, 5);
  });

  // Pressed jasmine bookmark
  mk("item-bookmark", 12, 12, (c) => {
    R(c, "#52a672", 4, 2, 4, 8);
    R(c, "#8fd6a8", 4, 2, 2, 8);
    R(c, "#fff8ea", 5, 4, 2, 2);
    R(c, "#d9a24c", 5, 1, 2, 1);
    R(c, "#e0668f", 5, 10, 2, 2);
  });

  // Gift-wrapped kraft parcels with satin ribbon & bow!
  for (const [bow, col] of [["rose", "#e0668f"], ["gold", "#ffd27a"], ["blue", "#3f86b8"]] as const) {
    mk(`item-parcel-${bow}`, 14, 14, (c) => {
      R(c, "#c99b6d", 2, 4, 10, 8);
      R(c, "#e6c39a", 2, 4, 10, 2);
      R(c, shade("#c99b6d", -0.2), 2, 10, 10, 2);
      R(c, col, 6, 4, 2, 8);
      R(c, col, 2, 7, 10, 2);
      // Bow loops
      R(c, shade(col, 0.2), 4, 2, 3, 2);
      R(c, shade(col, 0.2), 7, 2, 3, 2);
      R(c, "#fff8ea", 6, 3, 2, 1);
    });
  }

  // Tunisian dinar note resting on marble counter
  mk("item-bill", 12, 8, (c) => {
    R(c, "#52a672", 1, 1, 10, 6);
    R(c, "#8fd6a8", 2, 2, 8, 4);
    R(c, "#ffd27a", 5, 3, 2, 2);
  });

  // Personal surprise heart-sealed envelope ("To Maram")
  mk("item-note", 12, 10, (c) => {
    R(c, "#fff6e6", 1, 2, 10, 7);
    R(c, "#e8d8c2", 2, 3, 8, 1);
    R(c, "#e8d8c2", 3, 4, 6, 1);
    R(c, "#e2476e", 5, 4, 2, 2);
    R(c, "#ff9ec0", 5, 4, 1, 1);
  });

  // Vintage brass cash register (closed & popped-open drawer!)
  for (const open of [false, true]) {
    mk(open ? "reg-open" : "reg-closed", 24, 22, (c) => {
      // base drawer
      R(c, "#6b4331", 3, open ? 12 : 13, 18, 7);
      R(c, "#c99561", 4, open ? 13 : 14, 16, 4);
      if (open) {
        // popped drawer with shiny dinars!
        R(c, "#4a2c22", 2, 15, 20, 6);
        R(c, "#8c5c40", 3, 16, 18, 4);
        R(c, "#ffd27a", 5, 16, 3, 2);
        R(c, "#52a672", 10, 16, 4, 2);
        R(c, "#ffefba", 16, 16, 3, 2);
        R(c, "#e8c46a", 10, 19, 4, 1);
      } else {
        R(c, "#e8c46a", 10, 16, 4, 2);
      }
      // ornate brass body
      R(c, "#a87032", 4, 6, 16, 8);
      R(c, "#d9a24c", 5, 7, 14, 6);
      R(c, "#ffe49e", 6, 7, 12, 1);
      // tiny keys
      for (const kx of [7, 10, 13, 16]) {
        R(c, "#fff8ea", kx, 9, 2, 1);
        R(c, "#fff8ea", kx, 11, 2, 1);
      }
      // flag indicator on top
      R(c, "#8a5a26", 8, 2, 8, 5);
      R(c, open ? "#52a672" : "#26363c", 9, 3, 6, 3);
      R(c, "#fff6cf", 10, 4, 4, 1);
    });
  }

  // Sleeping / purring shop cat "Biscuit"
  for (let f = 0; f < 2; f++) {
    mk(`shop-cat-${f}`, 14, 12, (c) => {
      // curled orange tabby body
      disc(c, "#d9823c", 7, 7, 5, 3.5);
      disc(c, "#f0a65e", 6, 6, 4, 2.5);
      // cream stripes & tail
      R(c, "#a85a26", 4, 5, 1, 3); R(c, "#a85a26", 7, 4, 1, 3);
      R(c, "#d9823c", 10, 8, 2, 2);
      // ears & sleeping face
      R(c, "#e69448", 2, 3, 2, 2); R(c, "#e69448", 5, 3, 2, 2);
      R(c, "#ff9ec0", 3, 4, 1, 1);
      if (f === 0) { R(c, "#3a2520", 3, 6, 1, 1); R(c, "#3a2520", 5, 6, 1, 1); }
      else { R(c, "#3a2520", 3, 6, 1, 1); R(c, "#3a2520", 6, 6, 1, 1); R(c, "#fff8ea", 2, 5, 1, 1); }
    });
  }

  // Tiny swinging golden door bell
  mk("door-bell", 10, 10, (c) => {
    R(c, "#8a5a26", 4, 1, 2, 2);
    R(c, "#d9a24c", 3, 3, 4, 4);
    R(c, "#ffe49e", 3, 3, 2, 3);
    R(c, "#d9a24c", 2, 7, 6, 1);
    R(c, "#fff6cf", 4, 8, 2, 1);
  });

  // Mini item badges for floating HUD / order bubble
  mk("heart-mini", 9, 8, (c) => {
    R(c, "#e2476e", 1, 1, 3, 3); R(c, "#e2476e", 5, 1, 3, 3);
    R(c, "#e2476e", 2, 3, 5, 2); R(c, "#e2476e", 3, 5, 3, 1); R(c, "#e2476e", 4, 6, 1, 1);
    R(c, "#ffa8c6", 2, 2, 1, 1);
  });
}

function paintUpgrades(scene: Phaser.Scene) {
  const W = GALLERY.w, H = GALLERY.h;

  // 1. Fairy String Lights across the wooden beams
  {
    const [cv, c] = canvas(W, 64);
    const strands: [number, number, number, number][] = [[12, 18, 184, 34], [184, 34, 356, 16], [56, 10, 250, 26]];
    for (const [x0, y0, x1, y1] of strands) {
      const steps = 60;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 14;
        R(c, "#3a2a38", x, y, 1, 1);
        if (i % 6 === 3) {
          R(c, "#ffb64c", x - 1, y + 1, 3, 3);
          R(c, "#fff6cf", x, y + 1, 1, 2);
        }
      }
    }
    addTexture(scene, "up-lights", cv);
  }

  // 2. Jasmine & Bougainvillea Flower Cart (near right window/alcove)
  {
    const [cv, c] = canvas(34, 32);
    R(c, "#6b4331", 4, 16, 26, 10);
    R(c, "#c99561", 4, 14, 26, 4);
    disc(c, "#3a2434", 10, 27, 4, 4); disc(c, "#d9a24c", 10, 27, 2, 2);
    disc(c, "#3a2434", 24, 27, 4, 4); disc(c, "#d9a24c", 24, 27, 2, 2);
    // blooming foliage + pink bougainvillea + white jasmine
    foliage(c, 34, 32, [[10, 12, 7, 5], [22, 11, 8, 6]], ["#256648", "#3a8c5c", "#5eb579"], 810, 0.7);
    for (const [bx, by, col] of [[8, 9, "#ff8fb4"], [13, 12, "#fff8ea"], [20, 8, "#e25d8a"], [25, 11, "#fff8ea"], [17, 7, "#ffd27a"]] as const) {
      R(c, col, bx, by, 3, 3);
    }
    outline(c, 0, 34, 32, INK, 200);
    addTexture(scene, "up-flowers", cv);
  }

  // 3. Biscuit's Velvet Cushion Cat Bed
  {
    const [cv, c] = canvas(28, 18);
    contact(c, 14, 13, 12, 4, 0.28);
    disc(c, "#7d2c4f", 14, 10, 11, 6);
    disc(c, "#d65d82", 14, 9, 10, 5.2);
    disc(c, "#ff9ec0", 14, 8.5, 7, 3.6);
    R(c, "#ffe28e", 22, 10, 3, 3); // tiny golden yarn ball
    outline(c, 0, 28, 18, INK, 190);
    addTexture(scene, "up-catbed", cv);
  }

  // 4. Stained-Glass Lantern Chandelier
  {
    const [cv, c] = canvas(40, 44);
    R(c, "#8a5a26", 19, 0, 2, 14);
    R(c, "#d9a24c", 8, 14, 24, 2);
    for (const lx of [8, 19, 30]) {
      R(c, "#6b4331", lx - 1, 16, 4, 2);
      R(c, "#ffbe5c", lx - 2, 18, 6, 8);
      R(c, "#fff8d6", lx - 1, 19, 4, 6);
      R(c, "#d9a24c", lx, 26, 2, 2);
    }
    // center big jewel lantern
    R(c, "#e25d8a", 17, 20, 8, 12);
    R(c, "#ffe09a", 18, 22, 6, 8);
    R(c, "#fff8e8", 20, 23, 2, 6);
    R(c, "#d9a24c", 19, 32, 4, 3);
    addTexture(scene, "up-chandelier", cv);
  }

  // 5. Mint Tea Corner (Moroccan/Tunisian brass berrad + blue glasses on tray)
  {
    const [cv, c] = canvas(22, 16);
    disc(c, "#b38336", 11, 10, 9, 4);
    disc(c, "#f0c978", 11, 9, 7.5, 3);
    // brass teapot
    R(c, "#d9a24c", 7, 3, 6, 6);
    R(c, "#fff0be", 8, 3, 2, 5);
    R(c, "#b38336", 13, 5, 2, 2);
    R(c, "#d9a24c", 5, 4, 2, 2);
    R(c, "#ffe28e", 9, 1, 2, 2);
    // tiny blue mint tea glasses
    R(c, "#e0f4ff", 14, 7, 3, 4); R(c, "#52a672", 14, 9, 3, 2);
    R(c, "#e0f4ff", 10, 9, 3, 4); R(c, "#c9853b", 10, 10, 3, 2);
    outline(c, 0, 22, 16, INK, 180);
    addTexture(scene, "up-tea", cv);
  }

  // 6. Royal Castle Bunting Garlands
  {
    const [cv, c] = canvas(W, 56);
    const cols = ["#ff8fb4", "#ffd27a", "#fff6e6", "#5f9fd8", "#a8d5a2"];
    for (let x = 22, i = 0; x < W - 26; x += 12, i++) {
      const sag = Math.round(Math.sin(((x - 22) / (W - 48)) * Math.PI) * 10);
      R(c, "#5a3a4a", x - 1, 8 + sag, 12, 1);
      const col = cols[i % cols.length];
      R(c, col, x, 9 + sag, 9, 4);
      R(c, col, x + 1, 13 + sag, 7, 3);
      R(c, col, x + 2, 16 + sag, 5, 2);
      R(c, col, x + 3, 18 + sag, 3, 2);
      R(c, shade(col, 0.28), x, 9 + sag, 9, 1);
    }
    // little golden crown emblem over chalkboard
    R(c, "#ffd27a", 276, 6, 12, 5);
    R(c, "#ff8fb4", 278, 8, 2, 2); R(c, "#5f9fd8", 284, 8, 2, 2);
    R(c, "#fff6cf", 276, 4, 2, 2); R(c, "#fff6cf", 281, 3, 2, 3); R(c, "#fff6cf", 286, 4, 2, 2);
    addTexture(scene, "up-bunting", cv);
  }

  void H;
}

export function makeBookshopArt(scene: Phaser.Scene) {
  paintBookshopBase(scene);
  paintItems(scene);
  paintUpgrades(scene);
}

/** Cozy twilight-amber lightmap tuned for Maram's Bookshop interior. */
export const BOOKSHOP_LIGHT: { ambient: [number, number, number]; lights: Light[] } = {
  ambient: [166, 140, 149],
  lights: [
    // Arched windows (soft moonlight)
    { x: GALLERY.x + 40, y: 24, r: 48, c: "cool", a: 0.48 },
    { x: GALLERY.x + 346, y: 24, r: 42, c: "cool", a: 0.42 },
    // Memory frames picture lamps
    { x: GALLERY.x + 84, y: 28, r: 46, c: "warm", a: 0.72 },
    { x: GALLERY.x + 148, y: 28, r: 46, c: "warm", a: 0.72 },
    { x: GALLERY.x + 208, y: 28, r: 46, c: "warm", a: 0.72 },
    // Wall sconces
    { x: GALLERY.x + 66, y: 26, r: 58, c: "warm", a: 0.75, flicker: 0.35 },
    { x: GALLERY.x + 240, y: 26, r: 58, c: "warm", a: 0.75, flicker: 0.35 },
    { x: GALLERY.x + 328, y: 26, r: 54, c: "warm", a: 0.7, flicker: 0.35 },
    // Stationery island & brass register counter hero lighting!
    { x: GALLERY.x + 136, y: 118, r: 78, c: "warm", a: 0.85 },
    { x: COUNTER_ANCHORS.register.x, y: COUNTER_ANCHORS.register.y, r: 86, c: "warm", a: 0.92 },
    // Reading nook warm pool
    { x: GALLERY.x + 311, y: 186, r: 84, c: "warm", a: 0.78 },
    // Entrance arch welcome glow
    { x: GALLERY.x + 184, y: 222, r: 56, c: "warm", a: 0.7 },
  ],
};
