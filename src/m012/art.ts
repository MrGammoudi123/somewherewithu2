/** Original pixel art for M012, painted on small canvases at the island's native pixel density. */
import type { Motif } from "./words";

type C = CanvasRenderingContext2D;
const R = (c: C, col: string, x: number, y: number, w = 1, h = 1) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
/** Rows of palette letters; "." is transparent. */
export function sprite(c: C, rows: readonly string[], pal: Record<string, string>, ox = 0, oy = 0) {
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) R(c, pal[ch], ox + x, oy + y); }));
}

const disc = (c: C, col: string, cx: number, cy: number, rx: number, ry = rx) => {
  for (let y = -Math.ceil(ry); y <= ry; y++) {
    const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))) + 0.4);
    R(c, col, cx - w, cy + y, w * 2 + 1, 1);
  }
};

/** The one flower, 22×26, from bud (0) to open (4). */
export const FLOWER_FRAMES = 5;
export function drawFlower(c: C, open: number) {
  const k = open / (FLOWER_FRAMES - 1);
  R(c, "#2f7a55", 10, 13, 2, 12); R(c, "#4a9b68", 10, 13, 1, 12);
  sprite(c, [".gg..", "gGGg.", ".gGGg", "..ggg"], { g: "#2f7a55", G: "#6fbf7d" }, 5, 17);
  sprite(c, ["..gg.", ".gGGg", "gGGg.", "ggg.."], { g: "#2f7a55", G: "#7cc489" }, 12, 19);
  const spread = 2 + k * 5, lift = 3 - k * 1.5;
  // back petals open outward, front petals fold down
  for (const [dx, dy] of [[-1, -0.55], [1, -0.55], [0, -1]] as const) disc(c, "#c4486f", 11 + dx * spread, 10 + dy * (spread * 0.8) - lift * (1 - k), 2 + k * 1.6, 2.6 + k);
  for (const [dx, dy] of [[-0.75, 0.3], [0.75, 0.3]] as const) { disc(c, "#e8697e", 11 + dx * spread, 10 + dy * spread, 2.2 + k * 1.5, 2.4 + k * 0.8); R(c, "#ffb0cf", 10 + dx * spread, 9 + dy * spread, 2, 1); }
  if (open < 2) { disc(c, "#e8697e", 11, 9, 3 + open, 4 + open); R(c, "#ffb0cf", 10, 6 - open, 1, 4); R(c, "#c4486f", 12, 7, 1, 5); }
  else { disc(c, "#ffb0cf", 11, 11, 2 + k * 2, 1.5 + k); disc(c, "#ffd27a", 11, 10, 1 + k, 1 + k * 0.5); R(c, "#fff3c0", 11, 9, 1, 1); if (open >= 3) { R(c, "#d9a24c", 10, 11, 1, 1); R(c, "#d9a24c", 12, 10, 1, 1); } }
}

/** Butterfly, 13×11. Wing frames: 0 wide open … 3 closed upright. */
export function drawButterfly(c: C, frame: number) {
  const w = [6, 5, 3, 2][frame], cx = 6;
  for (const side of [-1, 1]) {
    for (let i = 1; i <= w; i++) {
      const x = cx + side * i, edge = i === w;
      R(c, edge ? "#3b66b8" : "#5fa8f0", x, 1 + Math.max(0, 2 - i) + (edge ? 1 : 0), 1, edge ? 3 : 5 - Math.max(0, 2 - i));
      if (i < w || w < 3) R(c, i === 2 ? "#bfe3ff" : "#7fc1f0", x, 2 + Math.max(0, 2 - i), 1, 2);
    }
    for (let i = 1; i <= Math.max(1, w - 2); i++) R(c, i === Math.max(1, w - 2) ? "#3b66b8" : "#ffb45c", cx + side * i, 6, 1, i === 1 ? 4 : 3);
  }
  R(c, "#1b1534", cx, 2, 1, 7); R(c, "#1b1534", cx - 1, 0, 1, 2); R(c, "#1b1534", cx + 1, 0, 1, 2);
}

export function drawBed(c: C) {
  disc(c, "rgba(24,20,46,.25)", 24, 14, 22, 5);
  for (let i = 0; i < 46; i++) {
    const x = 2 + ((i * 17) % 44), y = 8 + ((i * 7) % 10);
    R(c, i % 3 ? "#2f7a55" : "#4a9b68", x, y, 1, 3); R(c, "#7cc489", x, y, 1, 1);
  }
  for (const [x, y, col] of [[6, 10, "#fff3e4"], [13, 15, "#ffd27a"], [37, 14, "#fff3e4"], [42, 9, "#c9a6f0"], [31, 17, "#c9a6f0"], [18, 8, "#ffb0cf"]] as const) { R(c, col, x - 1, y, 3, 1); R(c, col, x, y - 1, 1, 3); R(c, "#d9a24c", x, y); }
  for (const x of [4, 9, 39, 44]) disc(c, "#8d8296", x, 17, 2, 1.4);
}

export function drawCup(c: C) { sprite(c, [".ooooo...", "obbbbbo..", "owwwwwooo", "owwhwwo.o", "owwwwwooo", ".owwwo...", "sssssss.."], { o: "#4a2f55", b: "#6d3a2a", w: "#fff3e4", h: "#e8697e", s: "#b3a9c6" }); }
export function drawPizzaBox(c: C) { sprite(c, ["..ooooooooo..", ".occcccccccoo", "occyrccrcyccoo", "occccycccccco.", ".occrcccrcco..", "..ooooooooo..."], { o: "#6d3a2a", c: "#f0c46a", y: "#fff0a8", r: "#c4486f" }); }
export function drawNote(c: C) { sprite(c, ["oooooooo.", "opppppppo", "opllllppo", "opppppppo", "opllllppo", "opppphhpo", "ooooooooo"], { o: "#6a4a6d", p: "#fff8e4", l: "#b3a9c6", h: "#e8697e" }); }
export function drawThanks(c: C) { sprite(c, [".p.p.", "pyyyp", ".pyp.", "..g..", ".gg..", "..g.."], { p: "#ffb0cf", y: "#ffd27a", g: "#4a9b68" }); }

/** Study corner: green lamp and two open books for the nook table. 40×24 */
export function drawDesk(c: C, page: number) {
  R(c, "#2c2744", 19, 3, 2, 10); R(c, "#2c2744", 16, 13, 8, 2); disc(c, "#2f7a55", 20, 3, 6, 2.5); R(c, "#7cc489", 16, 2, 5, 1); R(c, "#fff3c0", 17, 6, 7, 1);
  for (const [x, flip] of [[4, page % 4], [25, (page + 2) % 4]] as const) {
    R(c, "#6d3a2a", x - 1, 15, 14, 7); R(c, "#fff8e4", x, 14, 6, 7); R(c, "#f4efe2", x + 7, 14, 5, 7);
    for (let j = 0; j < 3; j++) { R(c, "#b3a9c6", x + 1, 16 + j * 2, 4, 1); R(c, "#b3a9c6", x + 8, 16 + j * 2, 3, 1); }
    if (flip === 1) R(c, "#ffffff", x + 6, 11, 3, 7); if (flip === 2) R(c, "#ffffff", x + 3, 12, 3, 6);
  }
}

export function drawSun(c: C) { disc(c, "rgba(255,214,150,.25)", 24, 24, 23); disc(c, "rgba(255,214,150,.4)", 24, 24, 18); disc(c, "#ffd27a", 24, 24, 13); disc(c, "#ffe9b0", 23, 23, 10); disc(c, "#fff9e8", 21, 21, 5); }
export function drawBird(c: C, up: boolean) { sprite(c, up ? ["o.....o", ".o...o.", "..ooo..", "...o..."] : [".......", "...o...", "..ooo..", "oo...oo"], { o: "#3b2a55" }); }

/** Recolours the night vista into morning. The pier and village keep their shapes. */
export function paintDawn(night: HTMLCanvasElement, horizon: number): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = night.width; out.height = night.height;
  const c = out.getContext("2d")!;
  c.drawImage(night, 0, 0);
  const img = c.getImageData(0, 0, out.width, out.height), d = img.data;
  const sky = [[118, 137, 204], [160, 164, 220], [214, 174, 214], [247, 184, 186], [255, 205, 160], [255, 231, 176]];
  const sea = [[255, 214, 170], [222, 170, 184], [160, 156, 204], [116, 142, 196], [92, 124, 182]];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const pick = (ramp: number[][], k: number, x: number, y: number) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(k * (ramp.length - 1) + BAYER[(y % 4) * 4 + (x % 4)] / 16)))];
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) {
    const o = (y * out.width + x) * 4, r = d[o], g = d[o + 1], b = d[o + 2];
    const village = y < horizon && y > horizon - 34 && x < 190 && ((r === 42 && g === 39) || (r === 61 && g === 56) || (r === 141 && g === 136) || (r === 198 && g === 193) || (r === 79 && g === 120));
    let to: number[], k: number;
    if (y < horizon) { to = village ? [206, 160, 180] : pick(sky, Math.pow(y / horizon, 1.4), x, y); k = village ? 0.45 : 0.93; }
    // Deck, posts and cushions are warm or very dark: light them instead of painting sea over them.
    else if (y > 370 && x > 140 && x < 340 && !(b > r + 30)) { to = [255, 190, 140]; k = 0.22; }
    else { to = pick(sea, Math.pow((y - horizon) / (out.height - horizon), 0.6), x, y); k = 0.78; }
    d[o] = r + (to[0] - r) * k; d[o + 1] = g + (to[1] - g) * k; d[o + 2] = b + (to[2] - b) * k;
  }
  c.putImageData(img, 0, 0);
  return out;
}

/** Album illustrations, 96×56, two or three gentle animation beats. */
export function drawMotif(c: C, art: Motif | "lantern" | "tree" | "castle" | "coin" | "music" | "film" | "photo" | "sun", f: number) {
  R(c, "#3a2f66", 0, 0, 96, 56); R(c, "#4b3d7c", 0, 0, 96, 28); R(c, "#8d5d3b", 0, 46, 96, 10); R(c, "#b27d4d", 0, 46, 96, 2);
  const bob = f % 2;
  const put = (draw: (c: C) => void, x: number, y: number, w: number, h: number, s = 2) => {
    const t = document.createElement("canvas"); t.width = w; t.height = h; draw(t.getContext("2d")!);
    c.imageSmoothingEnabled = false; c.drawImage(t, x, y, w * s, h * s);
  };
  if (art === "books") {
    for (let row = 0; row < 2; row++) { R(c, "#5f3d29", 8, 20 + row * 18, 80, 3); for (let i = 0; i < 15; i++) R(c, ["#e8697e", "#4d8dce", "#e9b95b", "#7cc489", "#c9a6f0"][(i * 3 + row) % 5], 11 + i * 5, 8 + row * 18 + ((i * 7) % 4), 4, 12 - ((i * 7) % 4)); }
    put((t) => drawDesk(t, f), 28, 32, 40, 24, 1);
  } else if (art === "pizza") {
    disc(c, "#c98a45", 48, 33, 26, 14); disc(c, "#f0c46a", 48, 32, 22, 11); for (const [x, y] of [[36, 30], [50, 27], [60, 34], [44, 38]]) disc(c, "#c4486f", x, y, 3, 2); R(c, "#8d5d3b", 48, 22, 1, 20);
    for (const x of [38, 52, 60]) R(c, "#fff3e4", x + bob, 12 - bob * 2, 1, 5);
  } else if (art === "coffee") {
    for (const x of [18, 56]) { put(drawCup, x, 30, 9, 7); R(c, "#fff3e4", x + 4 + (x > 40 ? bob : 1 - bob), 20, 1, 6); R(c, "#fff3e4", x + 8 - bob, 16, 1, 5); }
  } else if (art === "butterfly") {
    put((t) => drawFlower(t, 4), 22, 4, 22, 26); put((t) => drawButterfly(t, [0, 1, 2, 1][f % 4]), 52 - (f % 4) * 3, 8 + bob * 3, 13, 11);
  } else if (art === "questions") {
    for (const [x, y, col] of [[12, 10, "#fff8e4"], [52, 24, "#ffeef4"]] as const) { R(c, col, x, y - bob, 30, 16); R(c, col, x + 4, y + 16 - bob, 4, 3); for (let i = 0; i < 3; i++) R(c, "#6a4a6d", x + 7 + i * 7, y + 7 - bob, 3, 3); }
    put(drawThanks, 44, 30, 5, 6);
  } else if (art === "lantern") {
    for (const [x, y] of [[26, 16], [58, 24]]) { R(c, "#c4486f", x, y - bob, 14, 3); R(c, "#ffcf73", x + 1, y + 3 - bob, 12, 14); R(c, "#fff3c0", x + 4, y + 6 - bob, 5, 8); R(c, "#c4486f", x + 2, y + 17 - bob, 10, 2); }
  } else if (art === "tree") {
    R(c, "#5f3d29", 45, 30, 6, 17); for (const [x, y, r] of [[48, 22, 17], [34, 28, 10], [62, 28, 10]]) disc(c, "#e58bb0", x, y, r, r * 0.8); for (let i = 0; i < 14; i++) R(c, "#ffd1e3", 30 + ((i * 23) % 38), 14 + ((i * 11 + f) % 22), 2, 2);
  } else if (art === "castle") {
    R(c, "#8d88bd", 26, 20, 44, 26); for (const x of [22, 66]) { R(c, "#a9a4d6", x, 12, 10, 34); R(c, "#e8697e", x, 8, 10, 4); } R(c, "#3b2530", 42, 30, 12, 16); R(c, bob ? "#ffd27a" : "#ffe9b0", 44, 32, 8, 14);
  } else if (art === "coin") {
    disc(c, "#d9a24c", 48, 30 - bob, 13); disc(c, "#ffe27a", 48, 30 - bob, 10); R(c, "#d9a24c", 46, 24 - bob, 4, 12);
  } else if (art === "music") {
    for (const [x, y] of [[30, 20], [56, 14]]) { R(c, "#fff3c0", x + 6, y - bob * 2, 2, 16); R(c, "#fff3c0", x + 6, y - bob * 2, 8, 3); disc(c, "#fff3c0", x + 4, y + 16 - bob * 2, 4, 3); }
  } else if (art === "film") {
    R(c, "#1b1534", 18, 8, 60, 32); R(c, bob ? "#bfe3ff" : "#d8efff", 22, 12, 52, 24); for (let x = 24; x < 72; x += 12) disc(c, "#7a2f55", x, 47, 5, 4);
  } else if (art === "photo") {
    R(c, "#fff8e4", 28, 8, 40, 38); R(c, "#4b3d7c", 31, 11, 34, 25); disc(c, "#ffeecb", 56, 18, 4); R(c, "#f0c39a", 40, 22, 5, 5); R(c, "#f4cfb0", 50, 23, 5, 5); R(c, "#4f7cd9", 39, 27, 7, 9); R(c, "#e0709a", 49, 28, 7, 8); if (bob) R(c, "#ffffff", 64, 6, 3, 3);
  } else {
    R(c, "#f7b8ba", 0, 0, 96, 28); R(c, "#ffd1a0", 0, 20, 96, 16); put(drawSun, 30, 18 - (f % 4), 48, 48, 1); R(c, "#6f86c0", 0, 40, 96, 6); for (let i = 0; i < 5; i++) R(c, "#ffe2b2", 42 + ((i * 5 + f * 3) % 18), 41 + i, 8, 1); put((t) => drawBird(t, !bob), 14 + f, 8, 7, 4, 1);
  }
}
