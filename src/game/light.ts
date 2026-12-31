import { graphics } from "@/m010/island/lite";
import { getPrefs } from "@/lib/prefs";
import Phaser from "phaser";
import { canvas, dither } from "./pixels";
import type { Light } from "./interiors";

const COLORS: Record<Light["c"], [number, number, number]> = { warm: [255, 184, 110], cool: [128, 170, 244], fire: [255, 146, 82] };
const SIZE = 64;
const SCALE = 2; // one light texel covers 2×2 native pixels: soft, but still pixel art

/**
 * A small multiplied light map: ambient colour plus additive, banded light pools.
 * Lamps therefore reveal the painted colours underneath instead of fogging them,
 * and the cost is one small canvas upload, only while it is dark.
 */
export class LightMap {
  private img: Phaser.GameObjects.Image;
  private tex: Phaser.Textures.CanvasTexture;
  private pools: Record<Light["c"], HTMLCanvasElement>;
  private last = "";
  private drawn = { x: NaN, y: NaN, t: -1e9 };

  constructor(private scene: Phaser.Scene) {
    this.tex = scene.textures.createCanvas("lightmap", 16, 16)!;
    this.tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.img = scene.add.image(0, 0, "lightmap").setOrigin(0).setScale(SCALE).setDepth(9000).setBlendMode(Phaser.BlendModes.MULTIPLY);
    const pool = ([r, g, b]: [number, number, number]) => {
      const [cv, c] = canvas(SIZE, SIZE), d = c.createImageData(SIZE, SIZE), m = SIZE / 2;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        const k = Math.max(0, 1 - Math.hypot(x + 0.5 - m, y + 0.5 - m) / m);
        const v = Math.max(0, Math.min(1, Math.floor(k * k * (3 - 2 * k) * 9 + 0.5 + dither(x, y) * 0.8) / 9)), o = (y * SIZE + x) * 4;
        d.data[o] = r; d.data[o + 1] = g; d.data[o + 2] = b; d.data[o + 3] = v * 255;
      }
      c.putImageData(d, 0, 0);
      return cv;
    };
    this.pools = { warm: pool(COLORS.warm), cool: pool(COLORS.cool), fire: pool(COLORS.fire) };
  }

  /** `power` fades the pools in at dusk. Returns immediately in full daylight. */
  draw(view: Phaser.Geom.Rectangle, ambient: readonly [number, number, number], power: number, lights: readonly Light[], t: number) {
    if (ambient[0] > 251 && ambient[1] > 251 && ambient[2] > 251) { this.img.setVisible(false); return; }
    this.img.setVisible(true);
    const w = Math.ceil(view.width / SCALE) + 3, h = Math.ceil(view.height / SCALE) + 3;
    const key = `${w}x${h}`;
    if (key !== this.last) { this.drawn.t = -1e9; this.last = key; this.tex.setSize(w, h); this.img.setTexture("lightmap").setOrigin(0).setScale(SCALE); }
    const x0 = Math.floor(view.x / SCALE) * SCALE - SCALE, y0 = Math.floor(view.y / SCALE) * SCALE - SCALE;
    // Keep moving edges aligned. Idle uploads are independent of the simulation clock.
    const quality = graphics(), steady = getPrefs().calm || quality === "Low";
    const interval = steady ? 100 : quality === "Balanced" ? 48 : 32;
    if (key === this.last && x0 === this.drawn.x && y0 === this.drawn.y && t - this.drawn.t < interval) return;
    this.drawn = { x: x0, y: y0, t };
    const c = this.tex.context;
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    c.fillStyle = `rgb(${ambient[0] | 0},${ambient[1] | 0},${ambient[2] | 0})`;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "lighter";
    for (const l of lights) {
      const f = !steady && l.flicker ? 1 + (Math.sin(t / 90 + l.x) * 0.04 + Math.sin(t / 37 + l.y) * 0.03) * l.flicker : 1;
      const r = (l.r * f) / SCALE, x = (l.x - x0) / SCALE, y = (l.y - y0) / SCALE;
      if (x < -r || y < -r || x > w + r || y > h + r) continue;
      c.globalAlpha = Math.min(1, (l.a ?? 0.8) * power);
      c.drawImage(this.pools[l.c], Math.round(x - r), Math.round(y - r), Math.round(r * 2), Math.round(r * 2));
    }
    c.globalAlpha = 1;
    this.tex.refresh();
    this.img.setPosition(x0, y0);
  }
  hide() { this.img.setVisible(false); }
}
