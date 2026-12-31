/**
 * Paints one pose of the rig with the same brushes as the walking sheet.
 *
 * The result is three cells side by side: [arms behind everybody][body][arms in front of everybody].
 * Drawing two people as far, far, body, body, near, near lets an arm really go around somebody.
 */
import type { Appearance } from "@/db/schema";
import { CONTOUR, FRAME_H, FRAME_W, paintBackHair, paintHead, paintLegs, paintTorso, tones, type Pen, type View } from "./character";
import { outline, R, shade, type Ctx } from "./pixels";
import { atEase, clamp, handOf, shoulder, viewOf, type Rig } from "./rig";

export const CELL_W = 56, CELL_H = 48;
/** The point between the feet, inside a cell. */
export const FOOT_X = 28, FOOT_Y = 43;

/**
 * Contour for the front layer: a deep tone of whatever it surrounds, so an arm across a face or a
 * back stays soft. It opens at the shoulder, so the sleeve grows out of the body.
 */
function rim(c: Ctx, x0: number, open: { x: number; y: number }[]) {
  const img = c.getImageData(x0, 0, CELL_W, CELL_H), src = new Uint8ClampedArray(img.data);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < CELL_W && y < CELL_H && src[(y * CELL_W + x) * 4 + 3] > 0;
  for (let y = 0; y < CELL_H; y++)
    for (let x = 0; x < CELL_W; x++) {
      if (solid(x, y)) continue;
      const from = ([[0, -1], [-1, 0], [1, 0], [0, 1]] as const).find(([dx, dy]) => solid(x + dx, y + dy));
      if (!from || open.some((s) => Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) < 3)) continue;
      const o = (y * CELL_W + x) * 4, q = ((y + from[1]) * CELL_W + x + from[0]) * 4;
      for (let k = 0; k < 3; k++) img.data[o + k] = src[q + k] * 0.3 + CONTOUR[k] * 0.36;
      img.data[o + 3] = 255;
    }
  c.putImageData(img, x0, 0);
}

export function drawRig(c: Ctx, r: Rig, a: Appearance, wear = false) {
  const t = tones(a), view = viewOf(r.face) as View, side = view === "side", flip = r.face === "right";
  c.clearRect(0, 0, CELL_W * 3, CELL_H);
  const X0 = CELL_W + FOOT_X - FRAME_W / 2, Y0 = FOOT_Y - FRAME_H; // where the 20×28 frame sits in the middle cell
  const lift = Math.round(r.lift), by = Math.round(r.by), top = Math.round(r.bx + r.lean);
  /** A pen whose sideways offset depends on the row: bending without ever leaving the pixel grid. */
  const pen = (dx: (row: number) => number, dy: number): Pen => (col, x, y, w, h) => {
    const at = X0 + (flip ? FRAME_W - x - w : x);
    for (let i = 0; i < h; i++) R(c, col, at + Math.round(dx(y + i)), Y0 + y + i + dy, w, 1);
  };

  // --- legs: hips follow the body, feet stay where they are
  const hip = (row: number) => r.bx * clamp((26 - row) / 6);
  const L = pen(hip, -lift);
  if (r.legs === "stand") {
    const from = 20 + Math.min(0, by); // on tiptoe the legs stretch
    const leg = (col: string, x: number, w: number, shoeX: number, fx: number, fy: number) => {
      const up = Math.round(fy), P = pen((row) => hip(row) + fx * clamp((row - 20) / 4), -lift);
      P(col, x, from, w, 25 - up - from);
      P(t.shoe, shoeX, 25 - up, side ? 4 : 3, 2);
    };
    if (side) { leg(t.pantsD, 8, 3, 7, r.f2x, r.f2y); leg(t.pants, 7, 3, 6, r.f1x, r.f1y); L(t.pants, 7, 19 + Math.min(0, by), 6, 3); }
    else { leg(t.pants, 6, 4, 6, r.f1x, r.f1y); leg(t.pantsD, 10, 4, 11, r.f2x, r.f2y); }
  } else if (r.legs === "kneel") {
    // one knee on the ground, the other foot forward
    L(t.pantsD, 9, 21, 4, 5); L(t.pantsD, 11, 24, 5, 2); L(t.shoe, 15, 23, 2, 3);
    L(t.pants, 4, 21, 8, 3); L(t.pants, 4, 23, 3, 3); L(t.shoe, 2, 25, 5, 2);
  } else paintLegs(L, t, view, r.legs === "sit" ? -1 : Number(r.legs[4]), r.legs === "sit");

  // --- upper body
  const T = pen((row) => r.bx + r.lean * clamp((20 - row) / 6), by - lift);
  const nod = by - lift + Math.round(r.hy), turn = (row: number) => top + r.hx + r.tilt * clamp((13 - row) / 9);
  const H = pen(turn, nod), HL = pen((row) => turn(row) + r.swing * clamp((row - 9) / 8), nod);
  paintBackHair(HL, a, t, view);
  paintTorso(T, t, view);
  // Head thrown back: the neck shows, never a hole.
  for (let y = 14 + nod; y < 14 + by - lift; y++) R(c, t.skinD, X0 + 8 + Math.round((top * 2 + r.hx) / 2), Y0 + y, 4, 1);

  // --- arms
  const block = (cell: number, col: string, x: number, y: number, w = 2, h = 2) => R(c, col, cell * CELL_W + FOOT_X + x, FOOT_Y + y, w, h);
  const open: { x: number; y: number }[] = [];
  const arm = (i: 1 | 2, only: -1 | 0 | 1) => {
    const m = i === 1 ? r.a1 : r.a2, calm = atEase(m), z = calm ? 0 : m.z;
    const s = shoulder(r, i), h = handOf(r, i), hx = Math.round(h.x - 1), hy = Math.round(h.y - 1);
    if (only === 1 && m.grip && z !== 1) block(2, t.skin, hx, hy);
    if (z !== only || (side && i === 2 && calm)) return; // the far arm hides behind the body
    const cell = z + 1, dark = i === 2 || side;
    const item = r.item && r.hold === i;
    if (item && z === -1) rose(cell, hx, hy, r.item === "bud");
    const len = Math.hypot(h.x - s.x, h.y - s.y) || 1;
    const ex = (s.x + h.x) / 2 - ((h.y - s.y) / len) * m.bend, ey = (s.y + h.y) / 2 + ((h.x - s.x) / len) * m.bend;
    const n = Math.ceil(len + Math.abs(m.bend)) + 1;
    const lit = calm ? (dark ? t.clothD : t.cloth) : dark && !side ? t.clothD : t.cloth;
    const low = calm ? lit : shade(a.outfit, dark && !side ? -0.4 : -0.3);
    // Two straight pieces, each with its light on one side: along the top when it lies, on the left when it hangs.
    const pieces = [[s.x, s.y, ex, ey], [ex, ey, h.x, h.y]].map(([x0, y0, x1, y1]) => ({
      flat: Math.abs(x1 - x0) >= Math.abs(y1 - y0),
      at: Array.from({ length: n + 1 }, (_, k) => [Math.round(x0 + (x1 - x0) * (k / n) - 1), Math.round(y0 + (y1 - y0) * (k / n) - 1)] as const),
    }));
    for (const { at } of pieces) for (const [x, y] of at) block(cell, low, x, y);
    for (const { flat, at } of pieces) for (const [x, y] of at) block(cell, lit, x, y, flat ? 2 : 1, flat ? 1 : 2);
    if (item && z !== -1) rose(cell, hx, hy, r.item === "bud");
    block(cell, t.skin, hx, hy);
    if (z === 1) open.push({ x: s.x + FOOT_X, y: s.y + FOOT_Y });
  };
  /** Held by the stem, bloom above the hand. */
  const rose = (cell: number, x: number, y: number, bud: boolean) => {
    const o = bud ? 2 : 0;
    if (!bud) { block(cell, "#3a8c61", x, y - 5, 1, 9); block(cell, "#52a672", x + 1, y - 2, 2, 1); }
    block(cell, "#c2365a", x - 2, y - 9 + o * 3, 5, 4); block(cell, "#ef6f90", x - 1, y - 10 + o * 3, 3, 3); block(cell, "#ffc6d4", x, y - 9 + o * 3, 1, 1);
  };

  arm(2, -1); arm(1, -1);
  arm(2, 0); arm(1, 0);
  if (r.legs === "sit" && view === "down" && atEase(r.a1) && atEase(r.a2)) { T(a.skin, 7, 20, 2, 1); T(a.skin, 11, 20, 2, 1); }
  paintHead(H, a, t, view, { eyes: r.eyes, mouth: r.mouth, blush: r.blush, gaze: flip ? -r.gaze : r.gaze, wear: wear || r.wear }, HL);
  arm(2, 1); arm(1, 1);

  outline(c, 0, CELL_W, CELL_H, CONTOUR, 225);
  outline(c, CELL_W, CELL_W, CELL_H, CONTOUR, 225);
  rim(c, CELL_W * 2, open);
}
