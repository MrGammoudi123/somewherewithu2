import type Phaser from "phaser";
import type { Avatar } from "@/game/avatar";
import type { Appearance } from "@/db/schema";
import { FRAME, tones } from "@/game/character";

type Image = Phaser.GameObjects.Image;
const names = Object.fromEntries(Object.entries(FRAME).map(([k, v]) => [v, k]));
const bounds = new WeakMap<Phaser.Textures.Frame, number>();
// Read the painted hairline once per sheet frame, including hats and seated frames.
function crown(a: Avatar) {
  const f = a.sprite.frame;
  let inset = bounds.get(f);
  if (inset === undefined) {
    const src = f.source.image;
    const pixels =
      src instanceof HTMLCanvasElement ? src.getContext("2d")?.getImageData(f.cutX, f.cutY, f.cutWidth, f.cutHeight).data : null;
    const n = pixels?.findIndex((v, i) => i % 4 === 3 && v > 80) ?? -1;
    inset = n < 0 ? 0 : Math.floor(n / (4 * f.cutWidth));
    bounds.set(f, inset);
  }
  return Math.round(a.sprite.y - f.height + inset);
}

export function share(distance: number, previous: boolean) {
  return distance < (previous ? 30 : 23);
}

// Work in native sheet pixels. Keep the pole in the space between the
// two profiles, with a little extra reach at the edge of the sharing range.
export function gripOffset(frame: string, dx: number, pair: boolean, previous: number) {
  const facing = frame.startsWith("left") ? -1 : frame.startsWith("right") ? 1 : 0;
  if (pair && Math.abs(dx) >= 14 && (!facing || facing === Math.sign(dx)))
    return Math.sign(dx) * Math.max(7, Math.min(10, Math.floor(Math.abs(dx) / 2)));
  // When the pair lines up vertically, keep the hand clear of the other head.
  if (pair && Math.abs(dx) > 3) return -Math.sign(dx) * 8;
  return (facing || (pair ? previous : 1)) * 8;
}

const color = (value: string) => parseInt(value.slice(1), 16);
const palettes = new WeakMap<Appearance, ReturnType<typeof tones>>();
function palette(look: Appearance) {
  let t = palettes.get(look);
  if (!t) {
    t = tones(look);
    palettes.set(look, t);
  }
  return t;
}

export class Shelter {
  open = 0;
  bottom = 0;
  half = 0;
  private side = 1;
  constructor(
    private roof: Image,
    private rear: Phaser.GameObjects.Graphics,
    private grip: Phaser.GameObjects.Graphics,
  ) {}
  get rim() {
    return this.roof.y;
  }
  covers(x: number, y: number) {
    return this.open > 0.4 && Math.abs(x - this.roof.x) < this.half && y >= this.roof.y - 7 && y <= this.bottom;
  }
  draw(
    a: Avatar | undefined,
    look: Appearance | undefined,
    other: Avatar | undefined,
    pair: boolean,
    on: boolean,
    dt: number,
    time: number,
    calm: boolean,
  ) {
    const roof = this.roof,
      rear = this.rear.clear(),
      hand = this.grip.clear();
    this.open = !a ? 0 : calm ? Number(on) : clamp01(this.open + (on ? dt : -dt) / 320);
    roof.setVisible(this.open > 0);
    if (!a || !this.open || !look) return;
    const s = a.sprite,
      frame = names[Number(s.frame.name)] ?? a.dir;
    const sit = frame.includes("sit"),
      step = frame.endsWith("walk1") || frame.endsWith("walk3"),
      breathe = frame.endsWith("idle1") || frame.endsWith("sit1"),
      profile = frame.startsWith("left") || frame.startsWith("right");
    const dx = other ? other.sprite.x - s.x : 0;
    const offset = gripOffset(frame, dx, pair, this.side);
    const sign = (this.side = Math.sign(offset));
    const x = s.x + offset;
    const y = s.y - 11 + (sit ? 3 : 0) + Number(breathe) - Number(step);
    const top = Math.min(
      crown(a),
      other && (pair || (Math.abs(dx) < 23 && Math.abs(s.y - other.sprite.y) < 40)) ? crown(other) : Infinity,
    );
    const k = 1 - (1 - this.open) ** 3;
    // Keep the hub on the holding side for narrow or single coverage.
    const center = pair ? (Math.abs(dx) < 14 ? dx * 0.5 + sign * 4 : dx * 0.5) : sign * 4;
    const cx = Math.round(s.x + center * k + offset * (1 - k));
    const cy = top - 2 - (step ? 1 : 0);
    const z = Math.min(s.depth, other?.sprite.depth ?? Infinity) - 0.6;
    this.bottom = Math.max(s.y, pair && other ? other.sprite.y : s.y);
    this.half = (pair ? Math.max(15, Math.abs(dx) / 2 + (Math.abs(dx) < 14 ? 14 : 11)) : 14) * k;
    roof
      .setPosition(cx, cy)
      .setDepth(z + 0.1)
      .setScale((2 * this.half) / roof.width, 0.35 + 0.65 * k)
      .setAlpha(this.open)
      .setAngle(calm ? 0 : Math.sin(time / 870) * 2 + (pair ? Math.sign(dx) * 2 : -1));
    rear.setDepth(z).setAlpha(this.open);
    // A straight pole from the hub to the fist. Only the rear layer
    // can pass through a head when the two silhouettes overlap.
    const hub = cy - 4;
    for (let row = hub; row <= y; row++) {
      const px = Math.round(cx + ((x - cx) * (row - hub)) / (y - hub));
      rear.fillStyle(0x472940).fillRect(px, row, 2, 1);
      rear.fillStyle(0xeab572).fillRect(px, row, 1, 1);
    }
    // Raise the forearm across the torso instead of leaving a second
    // dangling hand on the walking sheet. Keep a closer player in front.
    const overlap = other && Math.abs(other.sprite.x - x) < 9 && other.sprite.y > y + 12 && other.sprite.y < y + 29;
    hand.setDepth(overlap ? z + 0.2 : s.depth + 0.2).setAlpha(this.open);
    const t = palette(look);
    const rect = (c: number, start: number, dy: number, length: number, height: number) =>
      hand.fillStyle(c).fillRect(s.x + (sign > 0 ? start : 1 - start - length), y + dy, length, height);
    const reach = Math.abs(offset);
    const elbow = profile ? 0 : 5;
    const ink = 0x38253e;
    if (profile) {
      const swing = frame.endsWith("walk0") ? 2 : frame.endsWith("walk2") ? -2 : 0;
      hand.fillStyle(color(t.clothD)).fillRect(s.x - 1 + (frame.startsWith("left") ? swing : -swing), y + 2, 2, 2);
    } else {
      rect(color(t.clothD), 4, 1, 2, 4);
    }
    rect(ink, elbow - 1, 0, reach - elbow + 1, 4);
    rect(color(t.clothD), elbow - 1, -2, 3, 5);
    rect(color(t.cloth), elbow, -1, 2, 3);
    rect(color(t.cloth), elbow, 1, reach - elbow - 1, 2);
    rect(color(t.clothL), elbow + 1, 0, reach - elbow - 2, 1);
    // Brass hook, leather cuff and fingers wrapped around the pole.
    rect(ink, reach - 1, 0, 3, 6);
    rect(ink, reach - 3, 3, 3, 2);
    rect(ink, reach - 2, 5, 2, 1);
    rect(0xffc46c, reach, 1, 1, 4);
    rect(0xffc46c, reach - 2, 4, 2, 1);
    rect(0xffc46c, reach - 2, 3, 1, 1);
    rect(ink, reach - 2, -1, 4, 4);
    rect(color(t.skinD), reach - 2, 0, 3, 2);
    rect(color(t.skin), reach - 1, 0, 2, 2);
    rect(0xffddb1, reach, 0, 1, 1);
    rect(color(t.skin), reach - 2, 0, 1, 1);
    if (!calm && on) {
      const phase = (time % 850) / 850;
      rear
        .fillStyle(0xc8eeff, 0.85)
        .fillRect(
          Math.round(cx + (this.half - 2) * (Math.floor(time / 850) % 2 ? 1 : -1)),
          cy + Math.floor(phase * phase * 11),
          1,
          2,
        );
    }
    a.label.y = cy - 14;
    if (pair && other) {
      other.label.y = cy - 14;
      if (a.label.visible && other.label.visible && Math.abs(dx) < (a.label.width + other.label.width) / 2 + 2)
        other.label.y -= a.label.height;
    }
  }
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
