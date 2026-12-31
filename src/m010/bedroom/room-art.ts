/**
 * The bedroom, painted in code at native resolution with the game's own brushes and palette:
 * the still parts once, the living parts (sky, curtains, lamps, cat, weather) each frame.
 */
import { hash2 } from "@/game/map";
import { canvas, disc, dither, R, shade, type Ctx } from "@/game/pixels";

export const W = 184;
export const H = 144;
export const BED = { x: 52, w: 80, head: 22, top: 46, bottom: 126 } as const;
export const PILLOW = { left: 72, right: 112 } as const;
export const WINDOW = { x: 12, y: 9, w: 34, h: 34 } as const;

/** Walls, floor, furniture, headboard, mattress and pillows: everything that never moves. */
export function paintRoom(): HTMLCanvasElement {
  const [cv, c] = canvas(W, H);
  // wall: warm plum plaster with a tiled dado, like the rest of Darna
  R(c, "#8d6a96", 0, 0, W, 60);
  R(c, "#9a76a2", 0, 0, W, 30);
  for (let i = 0; i < 150; i++) R(c, i % 2 ? "#87648f" : "#a582ab", hash2(i, 1, 900) * W, hash2(i, 2, 900) * 46, 3, 1);
  R(c, "#5f3d5c", 0, 48, W, 2);
  R(c, "#dfeaf2", 0, 50, W, 8);
  for (let x = 0; x < W; x += 8) {
    R(c, "#b9cfe0", x, 50, 1, 8);
    R(c, "#2f6db0", x + 3, 53, 2, 2);
  }
  R(c, "#3d2946", 0, 58, W, 2);
  // floor boards
  for (let y = 60; y < H; y += 7) {
    const row = (y - 60) / 7;
    R(c, ["#a9714c", "#b27a53", "#a06a47"][row % 3], 0, y, W, 7);
    R(c, "#7d4f37", 0, y + 6, W, 1);
    R(c, "#c28c62", 0, y, W, 1);
    for (let x = (row * 37) % 46; x < W; x += 46) R(c, "#7d4f37", x, y, 1, 7);
  }
  R(c, "rgba(30,14,44,.32)", 0, 60, W, 4);

  // window frame (the sky is painted live inside it)
  const { x: wx, y: wy, w: ww, h: wh } = WINDOW;
  R(c, "#4a2f3f", wx - 3, wy - 3, ww + 6, wh + 6);
  R(c, "#d9c3a2", wx - 2, wy - 2, ww + 4, wh + 4);

  // shelf with two frames, a jasmine pot and books
  R(c, "#5f3d29", 140, 27, 36, 3);
  R(c, "#b27d4d", 140, 27, 36, 1);
  for (const [x, col] of [[143, "#e8697e"], [155, "#3f86b8"]] as const) {
    R(c, "#d9a24c", x, 17, 10, 10);
    R(c, "#fff3e4", x + 1, 18, 8, 8);
    R(c, col, x + 3, 20, 2, 2);
    R(c, col, x + 5, 20, 2, 2);
    R(c, col, x + 3, 22, 4, 1);
    R(c, col, x + 4, 23, 2, 1);
  }
  for (const [x, col] of [[167, "#2f6db0"], [170, "#d23d63"], [173, "#e9b95b"]] as const) R(c, col, x, 19, 2, 8);
  // a heart drawn above the bed
  for (const [x, y, w] of [[87, 7, 4], [93, 7, 4], [86, 8, 12], [86, 9, 12], [87, 10, 10], [89, 11, 6], [91, 12, 2]]) R(c, "#f2a0bd", x, y, w, 1);

  // kitchen corner: counter, moka pot on a little stove, cups
  R(c, "#3b2530", 150, 50, 32, 28);
  R(c, "#94643f", 151, 56, 30, 21);
  R(c, "#e6e0ee", 149, 49, 34, 6);
  R(c, "#ffffff", 149, 49, 34, 1);
  R(c, "#5f3d29", 166, 60, 1, 15);
  R(c, "#ffd27a", 162, 66, 2, 2);
  R(c, "#ffd27a", 169, 66, 2, 2);
  R(c, "#2c2744", 152, 46, 10, 3);
  R(c, "#b9b0c4", 154, 39, 6, 7);
  R(c, "#e6e0ee", 154, 39, 2, 7);
  R(c, "#2c2744", 160, 41, 2, 3);
  R(c, "#2c2744", 155, 37, 4, 2);
  for (const x of [169, 176]) {
    R(c, "#f4efe2", x, 45, 4, 4);
    R(c, "#2f6db0", x, 47, 4, 1);
  }

  // rug
  disc(c, "#6e3760", 92, 128, 62, 13);
  disc(c, "#b8557f", 92, 127, 59, 11.5);
  disc(c, "#f0c9a0", 92, 127, 50, 9);
  disc(c, "#b8557f", 92, 127, 47, 8);

  // nightstands
  for (const x of [37, 134]) {
    R(c, "rgba(30,14,44,.3)", x - 1, 72, 15, 3);
    R(c, "#3b2530", x, 56, 13, 18);
    R(c, "#94643f", x + 1, 59, 11, 14);
    R(c, "#c99561", x, 56, 13, 3);
    R(c, "#5f3d29", x + 1, 65, 11, 1);
    R(c, "#ffd27a", x + 6, 62, 2, 2);
  }

  // bed: carved headboard, frame, mattress, pillows
  const { x: bx, w: bw } = BED;
  R(c, "rgba(30,14,44,.34)", bx - 4, BED.bottom, bw + 10, 5);
  R(c, "#3b2530", bx - 3, BED.head, bw + 6, 30);
  R(c, "#8d5d3b", bx - 2, BED.head + 1, bw + 4, 28);
  R(c, "#c08a58", bx - 2, BED.head + 1, bw + 4, 2);
  for (let x = bx + 4; x < bx + bw - 4; x += 12) {
    R(c, "#6d472c", x, BED.head + 6, 8, 18);
    R(c, "#a9754a", x + 1, BED.head + 7, 6, 1);
  }
  for (const x of [bx - 4, bx + bw]) {
    R(c, "#3b2530", x, BED.head - 4, 4, BED.bottom - BED.head + 8);
    R(c, "#a9754a", x + 1, BED.head - 3, 2, BED.bottom - BED.head + 6);
  }
  R(c, "#f3e7dc", bx, BED.top, bw, BED.bottom - BED.top);
  R(c, "#fff8ee", bx, BED.top, bw, 3);
  for (const x of [PILLOW.left, PILLOW.right]) {
    R(c, "#3b2a4a", x - 17, 49, 34, 19);
    R(c, "#e8dff0", x - 16, 50, 32, 17);
    R(c, "#ffffff", x - 15, 50, 30, 14);
    R(c, "#d4c8e0", x - 16, 65, 32, 2);
    R(c, "#f2a0bd", x - 14, 52, 1, 11);
    R(c, "#f2a0bd", x + 13, 52, 1, 11);
  }
  // slippers, one pair each
  for (const x of [20, 25]) { R(c, "#3f86b8", x, 134, 4, 6); R(c, "#9fd0ff", x + 1, 135, 2, 2); }
  for (const x of [34, 39]) { R(c, "#e8697e", x, 135, 4, 5); R(c, "#ffc4da", x + 1, 136, 2, 2); }
  // plant
  R(c, "#2f6db0", 4, 68, 11, 10);
  R(c, "#5f9fd8", 4, 68, 11, 2);
  for (const [x, y, r] of [[9, 62, 7], [5, 58, 4], [14, 57, 5], [10, 52, 4]] as const) {
    disc(c, "#2f7a55", x, y, r, r);
    disc(c, "#4a9b68", x - 1, y - 1, r - 2, r - 2);
  }
  return cv;
}

export type SkyKind = "day" | "sunset" | "night" | "dawn";
export const skyKind = (hour: number): SkyKind => (hour >= 5.5 && hour < 8 ? "dawn" : hour >= 8 && hour < 17 ? "day" : hour >= 17 && hour < 19.5 ? "sunset" : "night");

const SKY: Record<SkyKind, string[]> = {
  day: ["#7fc4ee", "#9ad3f2", "#bde4f6"],
  dawn: ["#8a79b8", "#e59aa6", "#ffd1a0"],
  sunset: ["#5f4a8c", "#d36f86", "#ffb173"],
  night: ["#141a45", "#1d2659", "#2b3670"],
};

/** The view through the window: sky, moon or sun, stars, the other side of the island, and the weather. */
export function paintSky(c: Ctx, t: number, kind: SkyKind, rain: boolean, lite: boolean) {
  const { x, y, w, h } = WINDOW;
  const [a, b, d] = SKY[kind];
  R(c, a, x, y, w, 12);
  R(c, b, x, y + 12, w, 11);
  R(c, d, x, y + 23, w, h - 23);
  if (kind === "night") {
    for (let i = 0; i < 16; i++) {
      const on = Math.sin(t / 700 + i * 2.3);
      if (on > -0.4) R(c, on > 0.6 ? "#ffffff" : "#aab4e8", x + 1 + hash2(i, 3, 901) * (w - 2), y + 1 + hash2(i, 4, 901) * 22, 1, 1);
    }
    disc(c, "#fff4cf", x + 24, y + 9, 5, 5);
    disc(c, a, x + 26, y + 7, 4, 4);
    const k = (t % 17000) / 700;
    if (k < 1) for (let i = 0; i < 5; i++) R(c, i ? "#aab4e8" : "#ffffff", x + 4 + k * 18 - i * 2, y + 4 + k * 8 - i, 1, 1);
  } else if (kind === "day") {
    disc(c, "#fff1b0", x + 25, y + 8, 4, 4);
  } else disc(c, "#ffe0a0", x + 22, y + 24, 6, 6);
  if (kind !== "night") {
    for (let i = 0; i < 2; i++) {
      const cx = x - 8 + ((t / (260 + i * 120) + i * 23) % (w + 14));
      R(c, "#ffffff", cx, y + 7 + i * 9, 8, 2);
      R(c, "#ffffff", cx + 2, y + 5 + i * 9, 4, 2);
    }
  }
  // the hill across the water, a few lit lanterns at night
  const night = kind === "night" || kind === "sunset";
  for (let i = 0; i < w; i++) {
    const top = Math.round(27 + Math.sin(i / 6) * 2 + Math.sin(i / 13) * 2);
    R(c, night ? "#111436" : "#4a8a6a", x + i, y + top, 1, h - top);
  }
  if (night) for (const lx of [6, 17, 29]) R(c, Math.sin(t / 500 + lx) > -0.7 ? "#ffcf6e" : "#c98a3a", x + lx, y + 30, 1, 1);
  if (rain) {
    R(c, "rgba(40,50,90,.32)", x, y, w, h);
    const n = lite ? 10 : 22;
    for (let i = 0; i < n; i++) {
      const ry = (t / 9 + hash2(i, 5, 902) * 90) % (h + 6);
      const rx = x + ((hash2(i, 6, 902) * w - ry * 0.25 + w) % w);
      R(c, "rgba(205,225,255,.8)", rx, y + ry - 3, 1, Math.max(0, Math.min(3, h - ry + 3)));
    }
    // drops that cling to the glass and slide
    for (let i = 0; i < 6; i++) {
      const p = (t / (2600 + i * 300) + hash2(i, 7, 902)) % 1;
      R(c, "#dbe8ff", x + 2 + hash2(i, 8, 902) * (w - 4), y + 2 + p * p * (h - 5), 1, 2);
    }
  }
}

/** Mullions, sill and the soft curtains, breathing a little in the draught. */
export function paintCurtains(c: Ctx, t: number, open: boolean) {
  const { x, y, w, h } = WINDOW;
  R(c, "#d9c3a2", x + w / 2 - 1, y, 2, h);
  R(c, "#d9c3a2", x, y + h / 2 - 1, w, 2);
  R(c, "#f2e3c8", x - 4, y + h + 2, w + 8, 3);
  R(c, "#4a2f3f", x - 8, y - 6, w + 16, 2);
  R(c, "#d9a24c", x - 10, y - 7, 3, 4);
  R(c, "#d9a24c", x + w + 7, y - 7, 3, 4);
  const drop = h + 12;
  for (const side of [-1, 1]) {
    for (let row = 0; row < drop; row++) {
      const sway = Math.round(Math.sin(t / 1400 + row / 9 + side) * (row / drop) * 1.4);
      const tied = row > 22 && row < 27 ? 3 : row >= 27 ? 1 : 0;
      const wide = open ? 9 - tied : w / 2 + 6;
      const left = side < 0 ? x - 7 : x + w + 7 - wide;
      for (let i = 0; i < wide; i++) {
        const fold = (i + (open ? 0 : Math.floor(row / 16))) % 4;
        R(c, fold === 0 ? "#b0456d" : fold === 2 ? "#e37ba0" : "#c9557f", left + i + sway, y - 4 + row, 1, 1);
      }
    }
    if (open) R(c, "#ffd27a", side < 0 ? x - 7 : x + w + 1, y + 20, 6, 2);
  }
}

/** Bedside lamps, string lights and the steaming pot. */
export function paintLamps(c: Ctx, t: number, lights: 0 | 1 | 2, brewing: boolean) {
  for (const x of [43, 140]) {
    R(c, "#d9a24c", x, 50, 1, 6);
    R(c, "#5f3d29", x - 2, 55, 5, 1);
    const glow = lights === 0 ? "#ffe6a8" : lights === 1 ? "#e8a768" : "#8a6c78";
    R(c, glow, x - 3, 44, 7, 6);
    R(c, shade(glow, -0.2), x - 4, 49, 9, 2);
    R(c, shade(glow, 0.4), x - 2, 45, 2, 3);
  }
  for (let x = 58; x < 138; x++) R(c, "#4a2f3f", x, 15 + Math.round(Math.sin((x - 58) / 12.7) ** 2 * 3), 1, 1);
  for (let i = 0; i < 7; i++) {
    const x = 62 + i * 12;
    const y = 16 + Math.round(Math.sin((x - 58) / 12.7) ** 2 * 3);
    const col = ["#ffe27a", "#ff9ac0", "#9fd0ff"][i % 3];
    R(c, lights === 2 && Math.sin(t / 900 + i) < 0.4 ? shade(col, -0.45) : col, x, y, 2, 2);
  }
  if (brewing) {
    R(c, "#ff8a52", 153, 46, 8, 1);
    for (let i = 0; i < 4; i++) {
      const p = (t / 1100 + i / 4) % 1;
      R(c, `rgba(255,248,240,${(1 - p) * 0.85})`, 156 + Math.sin(p * 7 + i) * 2, 36 - p * 13, 2, 2);
    }
  }
}

/** The house cat, asleep on the rug. `purr` is how long ago somebody tapped it. */
export const CAT = { x: 148, y: 122, w: 22, h: 13 } as const;
export function paintCat(c: Ctx, t: number, purr: number) {
  const up = Math.sin(t / 700) > 0.2 ? 1 : 0;
  const awake = purr < 2200;
  const { x, y } = CAT;
  R(c, "rgba(30,14,44,.3)", x, y + 11, 20, 3);
  disc(c, "#3b2530", x + 10, y + 7, 10, 6);
  disc(c, "#e59a4f", x + 10, y + 7 - up * 0.5, 9, 5 + up * 0.4);
  for (const i of [7, 11, 15]) R(c, "#c2763a", x + i, y + 2, 2, 4);
  disc(c, "#3b2530", x + 4, y + 7, 5.5, 5);
  disc(c, "#eeaa60", x + 4, y + 7, 4.5, 4);
  R(c, "#3b2530", x, y + 1, 3, 3);
  R(c, "#3b2530", x + 6, y + 1, 3, 3);
  R(c, "#eeaa60", x + 1, y + 2, 1, 2);
  R(c, "#eeaa60", x + 7, y + 2, 1, 2);
  if (awake) { R(c, "#2a2140", x + 2, y + 6, 1, 2); R(c, "#2a2140", x + 6, y + 6, 1, 2); }
  else { R(c, "#2a2140", x + 1, y + 7, 2, 1); R(c, "#2a2140", x + 5, y + 7, 2, 1); }
  R(c, "#e8697e", x + 4, y + 8, 1, 1);
  const flick = awake ? Math.round(Math.sin(t / 130) * 2) : t % 5200 < 500 ? 1 : 0;
  R(c, "#3b2530", x + 9, y + 10, 11, 3);
  R(c, "#c2763a", x + 10, y + 11, 9, 1);
  R(c, "#e59a4f", x + 19, y + 9 - flick, 2, 3);
}

const pools = new Map<string, HTMLCanvasElement>();
/** A banded, dithered pool of light, cached per colour and radius. */
export function lightPool(rgb: readonly [number, number, number], r: number) {
  const key = `${rgb}:${r}`;
  let cv = pools.get(key);
  if (cv) return cv;
  const [made, c] = canvas(r * 2, r * 2);
  const d = c.createImageData(r * 2, r * 2);
  for (let y = 0; y < r * 2; y++)
    for (let x = 0; x < r * 2; x++) {
      const k = Math.max(0, 1 - Math.hypot(x + 0.5 - r, y + 0.5 - r) / r);
      const v = Math.floor(k * 5 + dither(x, y) + 0.5) / 5;
      const o = (y * r * 2 + x) * 4;
      d.data[o] = rgb[0];
      d.data[o + 1] = rgb[1];
      d.data[o + 2] = rgb[2];
      d.data[o + 3] = Math.max(0, Math.min(1, v)) * 255;
    }
  c.putImageData(d, 0, 0);
  cv = made;
  pools.set(key, cv);
  return cv;
}
