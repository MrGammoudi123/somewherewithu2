/** Pixel art for the bed, painted with the same brushes as the characters and the room. */
import type { Appearance } from "@/db/schema";
import { FRAME_H, FRAME_W, paintBackHair, paintHead, paintLegs, paintTorso, tones, type Pen } from "@/game/character";
import { canvas, outline, R, rgb, shade, type Ctx } from "@/game/pixels";
import type { Item } from "../bedroom/state";
import { BLANKET } from "./geometry";
import { HIDE_EDGE, type Pose, type Pt } from "./poses";

const INK = "#2a1f3d";
const cache = new Map<string, HTMLCanvasElement>();

/** Head, body and legs without arms (arms are drawn separately, so they can reach). */
export function body(a: Appearance, q: Pose, wear: boolean): HTMLCanvasElement {
  const key = [a.skin, a.hair, a.hairStyle, a.outfit, a.accessory, q.step, q.view, q.flip, q.eyes, q.mouth, q.blush, wear].join("|");
  let cv = cache.get(key);
  if (cv) return cv;
  const [made, c] = canvas(FRAME_W + 4, FRAME_H + 2);
  const P: Pen = (col, x, y, w, h) => R(c, col, 2 + (q.flip ? FRAME_W - x - w : x), 1 + y, w, h);
  const t = tones(a);
  paintLegs(P, t, q.view, q.step, false);
  paintBackHair(P, a, t, q.view);
  paintTorso(P, t, q.view);
  paintHead(P, a, t, q.view, { eyes: q.eyes, mouth: q.mouth, blush: q.blush, wear });
  outline(c, 0, FRAME_W + 4, FRAME_H + 2, rgb(INK), 230);
  cv = made;
  if (cache.size > 200) cache.clear();
  cache.set(key, cv);
  return cv;
}

export function drawBody(c: Ctx, cv: HTMLCanvasElement, x: number, top: number, tilt: number) {
  const left = Math.round(x - FRAME_W / 2 - 2), y = Math.round(top - 1);
  if (!tilt) return void c.drawImage(cv, left, y);
  // A lean made of whole pixel rows stays crisp; a rotation would not.
  const neck = 15;
  for (let row = 0; row < cv.height; row++) {
    const dx = row < neck ? Math.round(((neck - row) / neck) * tilt) : 0;
    c.drawImage(cv, 0, row, cv.width, 1, left + dx, y + row, cv.width, 1);
  }
}

function arm(c: Ctx, from: Pt, to: Pt, cloth: string, skin: string) {
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1])));
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) pts.push([Math.round(from[0] + ((to[0] - from[0]) * i) / n - 1), Math.round(from[1] + ((to[1] - from[1]) * i) / n - 1)]);
  for (const [x, y] of pts) { R(c, INK, x - 1, y, 5, 3); R(c, INK, x, y - 1, 3, 5); }
  for (const [x, y] of pts) R(c, cloth, x, y, 3, 3);
  for (const [x, y] of pts) R(c, shade(cloth, 0.22), x, y, 2, 1);
  R(c, INK, to[0] - 3, to[1] - 2, 5, 5);
  R(c, skin, to[0] - 2, to[1] - 1, 3, 3);
}

export function drawArms(c: Ctx, a: Appearance, q: Pose) {
  const t = tones(a);
  q.hands.forEach((to, i) => {
    if (!to) return;
    const side = i ? 1 : -1;
    arm(c, [q.x + side * 5, q.top + 16], [Math.round(to[0]), Math.round(to[1])], side > 0 ? t.clothD : t.cloth, a.skin);
  });
}

/**
 * The cover: the original blanket pixels lifted out of the painted room, with a few extra rows
 * repeated from its own pattern so it can be pulled over the pillows.
 */
export function makeCover(room: CanvasImageSource): HTMLCanvasElement {
  const above = BLANKET.y - HIDE_EDGE;
  const [cv, c] = canvas(BLANKET.w, above + BLANKET.h);
  c.drawImage(room, BLANKET.x, BLANKET.y, BLANKET.w, BLANKET.h, 0, above, BLANKET.w, BLANKET.h);
  for (let y = 0; y < above; y++) {
    const from = BLANKET.y + 4 + ((((y - above) % 8) + 8) % 8);
    c.drawImage(room, BLANKET.x, from, BLANKET.w, 1, 0, y, BLANKET.w, 1);
  }
  return cv;
}

/** One side of the bed: blanket from `edge` down, the shape of a body under it, the turned-back sheet. */
export function drawCover(c: Ctx, cover: HTMLCanvasElement, half: 0 | 1, edge: number, x: number, head: number) {
  const middle = BLANKET.x + BLANKET.w / 2;
  const left = half ? middle : BLANKET.x, width = BLANKET.w / 2;
  const e = Math.round(edge), end = BLANKET.y + BLANKET.h;
  c.drawImage(cover, left - BLANKET.x, e - HIDE_EDGE, width, end - e, left, e, width, end - e);
  const cx = Math.max(left + 9, Math.min(left + width - 9, Math.round(x)));
  if (e < 101) {
    c.fillStyle = "rgba(255,255,255,.10)";
    c.fillRect(cx - 7, e + 3, 14, 100 - e - 3);
    c.fillRect(cx - 6, 100, 5, 4);
    c.fillRect(cx + 1, 100, 5, 4);
    c.fillStyle = "rgba(16,12,48,.28)";
    c.fillRect(cx - 9, e + 4, 2, 101 - e - 4);
    c.fillRect(cx + 7, e + 4, 2, 101 - e - 4);
    c.fillRect(cx, 92, 1, Math.max(0, 103 - Math.max(92, e)));
  }
  // Pulled right over: a round shape where the head is.
  if (e < head + 9) {
    c.fillStyle = "rgba(255,255,255,.13)";
    c.fillRect(cx - 5, head + 3, 10, 9);
    c.fillRect(cx - 7, head + 5, 14, 5);
    c.fillStyle = "rgba(16,12,48,.3)";
    c.fillRect(cx - 6, head + 12, 12, 2);
  }
  if (e > 100) return; // still at the foot: the bed looks exactly as painted
  R(c, "#fff8ee", left, e, width, 2);
  R(c, "#e3d9e6", left, e + 2, width, 1);
  R(c, "rgba(40,20,70,.35)", left, e + 3, width, 1);
}

export function drawPillow(c: Ctx, [x, y]: Pt) {
  const l = Math.round(x) - 6, t = Math.round(y) - 4;
  R(c, INK, l + 1, t - 1, 11, 10); R(c, INK, l - 1, t + 1, 15, 6);
  R(c, "#ffffff", l + 1, t, 11, 8); R(c, "#ffffff", l, t + 1, 13, 6);
  R(c, "#e3d9e6", l + 1, t + 6, 11, 2);
  R(c, "#f2a0bd", l + 3, t + 3, 7, 1);
}

/** 24 × 13. */
export function drawTray(c: Ctx, x: number, y: number, item: Item, t: number) {
  R(c, INK, x, y + 5, 24, 8); R(c, "#b27d4d", x + 1, y + 6, 22, 6); R(c, "#d9a56f", x + 1, y + 6, 22, 1);
  const cup = (cx: number, col: string) => { R(c, INK, cx - 1, y + 2, 7, 7); R(c, col, cx, y + 3, 5, 5); R(c, "#6d3f26", cx + 1, y + 3, 3, 1); };
  if (item === "coffee") { cup(x + 5, "#e8697e"); cup(x + 14, "#3f86b8"); }
  else {
    cup(x + 2, "#e8697e"); cup(x + 17, "#3f86b8");
    R(c, "#fff8ee", x + 7, y + 6, 10, 5); R(c, "#e9a85a", x + 9, y + 6, 6, 3); R(c, "#c9843a", x + 9, y + 8, 2, 2); R(c, "#c9843a", x + 13, y + 8, 2, 2); R(c, "#e8603a", x + 11, y + 3, 3, 3);
  }
  c.fillStyle = "rgba(255,255,255,.75)";
  for (const cx of item === "coffee" ? [x + 7, x + 16] : [x + 4, x + 19]) c.fillRect(cx + Math.round(Math.sin(t / 260 + cx)), y - ((Math.floor(t / 160) + cx) % 4), 1, 2);
}

export function heart(c: Ctx, x: number, y: number, alpha: number) {
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  R(c, "#ff6f9d", x - 2, y, 2, 2); R(c, "#ff6f9d", x + 1, y, 2, 2); R(c, "#ff6f9d", x - 2, y + 1, 5, 2); R(c, "#ff6f9d", x - 1, y + 3, 3, 1); R(c, "#ff6f9d", x, y + 4, 1, 1); R(c, "#ffd9e6", x - 1, y, 1, 1);
  c.globalAlpha = 1;
}
export function zed(c: Ctx, x: number, y: number, alpha: number) {
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  R(c, "#e8ecff", x, y, 4, 1); R(c, "#e8ecff", x + 2, y + 1, 1, 1); R(c, "#e8ecff", x + 1, y + 2, 1, 1); R(c, "#e8ecff", x, y + 3, 4, 1);
  c.globalAlpha = 1;
}

/** The two Darna windows, as painted: [x, y, width, height]. */
export const WINDOWS = [[190, 14, 28, 24], [238, 14, 26, 24]] as const;
/** Rain and curtains over the original windows. `shut` 0 leaves them exactly as they were. */
export function drawWindows(c: Ctx, ox: number, oy: number, shut: number, rain: boolean, t: number) {
  for (const [wx, wy, w, h] of WINDOWS) {
    const x = wx - ox, y = wy - oy;
    if (rain) {
      c.fillStyle = "rgba(190,215,255,.8)";
      for (let i = 0; i < 9; i++) c.fillRect(x + 2 + ((i * 11 + Math.floor(t / 90)) % (w - 4)), y + ((i * 7 + Math.floor(t / 28)) % (h - 3)), 1, 3);
    }
    if (shut <= 0) continue;
    const half = Math.round((w / 2 + 2) * shut);
    R(c, "#5f3d29", x - 4, y - 3, w + 8, 2);
    for (const [from, len] of [[x - 3, half + 3], [x + w - half, half + 3]] as const) {
      R(c, "#a83f68", from, y - 1, len, h + 4);
      for (let k = 1; k < len; k += 5) { R(c, "#e0668f", from + k, y - 1, 2, h + 4); R(c, "#7d2b4e", from + k + 3, y - 1, 1, h + 4); }
      R(c, "#ffd27a", from, y + h - 7, len, 2);
    }
  }
}
