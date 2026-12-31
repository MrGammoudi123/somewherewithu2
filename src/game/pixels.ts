/** Small pixel-art toolkit shared by every art module. Everything is drawn at native 1:1 pixels. */
import type Phaser from "phaser";
import { hash2 } from "./map";

export type Ctx = CanvasRenderingContext2D;
export type RGB = readonly [number, number, number];

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}
export const R = (c: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};
export const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export function shade(hex: string, amt: number): string {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * (amt < 0 ? v : 255 - v))));
  const [r, g, b] = rgb(hex).map(f);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);
/** Ordered dither offset in (-.47 … .47); blends two tones the pixel-art way. */
export const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

/** Smooth value noise in 0…1. */
export function noise(x: number, y: number, scale: number, seed: number): number {
  const fx = x / scale, fy = y / scale;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function addTexture(scene: Phaser.Scene, key: string, cv: HTMLCanvasElement) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, cv);
}

export type Blob = readonly [cx: number, cy: number, rx: number, ry: number];
/** Leaf masses: overlapping ellipses lit from the upper left, with clustered leaves and a ragged edge. */
export function foliage(c: Ctx, w: number, h: number, blobs: readonly Blob[], ramp: readonly string[], seed: number, rough = 0.32) {
  const img = c.getImageData(0, 0, w, h);
  const tones = ramp.map(rgb);
  const at = (x: number, y: number) => {
    const lim = 1 + (hash2(x >> 1, y >> 1, seed) - 0.6) * rough;
    for (let i = blobs.length - 1; i >= 0; i--) {
      const [cx, cy, rx, ry] = blobs[i];
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= lim) return [dx, dy] as const;
    }
    return null;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = at(x, y);
      if (!p) continue;
      const light = -p[0] * 0.42 - p[1] * 0.78 + (hash2(x >> 1, (y + (x & 1)) >> 1, seed + 3) - 0.5) * 0.7;
      let i = Math.floor(((light + 1.05) / 2.1) * tones.length);
      if (!at(x, y + 1) || !at(x + 1, y)) i = 0;
      const t = tones[Math.max(0, Math.min(tones.length - 1, i))];
      const o = (y * w + x) * 4;
      img.data[o] = t[0]; img.data[o + 1] = t[1]; img.data[o + 2] = t[2]; img.data[o + 3] = 255;
    }
  c.putImageData(img, 0, 0);
}

/** One-pixel dark contour around a finished sprite, for readable silhouettes on any background. */
export function outline(c: Ctx, x0: number, w: number, h: number, color: RGB, alpha = 235) {
  const img = c.getImageData(x0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (solid(x, y) || !(solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) continue;
      const o = (y * w + x) * 4;
      img.data[o] = color[0]; img.data[o + 1] = color[1]; img.data[o + 2] = color[2]; img.data[o + 3] = alpha;
    }
  c.putImageData(img, x0, 0);
}

/** Filled pixel ellipse. */
export function disc(c: Ctx, color: string, cx: number, cy: number, rx: number, ry: number) {
  c.fillStyle = color;
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    const k = 1 - ((y + 0.5 - cy) / ry) ** 2;
    if (k <= 0) continue;
    const half = Math.sqrt(k) * rx;
    const l = Math.round(cx - half), r = Math.round(cx + half);
    if (r > l) c.fillRect(l, y, r - l, 1);
  }
}
/** Soft contact shadow baked into the ground. */
export const contact = (c: Ctx, cx: number, cy: number, rx: number, ry: number, a = 0.2) => disc(c, `rgba(24,28,58,${a})`, cx, cy, rx, ry);
