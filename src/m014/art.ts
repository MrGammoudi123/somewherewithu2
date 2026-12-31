/** M014 pixel art, painted onto small canvases at native resolution. No image files, no gradients. */
import type { FlowerId, GiftId } from "./state";

type C = CanvasRenderingContext2D;
const R = (c: C, col: string, x: number, y: number, w = 1, h = 1) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const O = "#2a1f3d";

export const FLOWER_W = 18, FLOWER_H = 22;
const LOOK: Record<FlowerId, { petal: string; light: string; core: string }> = {
  arrived: { petal: "#e8a94a", light: "#ffe0a0", core: "#fff6d0" },
  coffee: { petal: "#a86b45", light: "#d9a877", core: "#4a2c1c" },
  pizza: { petal: "#d9503f", light: "#f58a5c", core: "#ffd27a" },
  bookshop: { petal: "#d9c39a", light: "#fff3e0", core: "#8a5a3a" },
  study: { petal: "#7a62c9", light: "#b9a0ff", core: "#ffe27a" },
  film: { petal: "#3f86b8", light: "#7fc8ff", core: "#f4f8ff" },
  rose: { petal: "#c2365a", light: "#ff8fb4", core: "#ffd9e4" },
};

/** `open` 0..3. Each of the seven has its own silhouette, not just its own colour. */
export function drawFlower(c: C, id: FlowerId, open: number) {
  const k = LOOK[id], cx = 9, top = 9 - open;
  R(c, "#2f6b4b", cx - 1, 11, 2, 10); R(c, "#4a9b68", cx - 1, 11, 1, 9);
  R(c, "#4a9b68", 4, 16, 4, 2); R(c, "#7cc489", 4, 16, 2, 1); R(c, "#4a9b68", 10, 14, 4, 2); R(c, "#7cc489", 12, 14, 2, 1);
  if (open === 0) {
    R(c, O, cx - 3, 7, 6, 6); R(c, k.petal, cx - 2, 6, 4, 6); R(c, k.light, cx - 2, 7, 1, 3);
    return;
  }
  const s = open;
  if (id === "arrived") { // hanging lantern bell
    R(c, O, cx - 2 - s, top, 4 + 2 * s, 8); R(c, k.petal, cx - 1 - s, top + 1, 2 + 2 * s, 6); R(c, k.light, cx - s, top + 2, 2, 4);
    R(c, k.core, cx - 1, top + 8, 2, 2); R(c, "#2f6b4b", cx - 1, top - 2, 2, 2);
  } else if (id === "pizza") { // eight wide rays
    for (const [dx, dy] of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]) {
      R(c, k.petal, cx - 2 + dx * (s + 1), top + 2 + dy * (s + 1), 4, 4); R(c, k.light, cx - 1 + dx * (s + 1), top + 3 + dy * (s + 1), 2, 2);
    }
    R(c, k.core, cx - 3, top + 1, 6, 6); R(c, "#d9503f", cx - 2, top + 2); R(c, "#d9503f", cx + 1, top + 4); R(c, "#4a9b68", cx, top + 3);
  } else if (id === "bookshop") { // two open pages
    R(c, O, cx - 3 - s * 2, top, 6 + s * 4, 9); R(c, k.light, cx - 2 - s * 2, top + 1, 2 + s * 2, 7); R(c, k.petal, cx, top + 1, 2 + s * 2, 7);
    for (let i = 0; i < 3; i++) { R(c, k.core, cx - 1 - s * 2, top + 2 + i * 2, s * 2, 1); R(c, k.core, cx + 1, top + 2 + i * 2, s * 2, 1); }
  } else if (id === "study") { // spike of little bells with a light on top
    for (let i = 0; i < 4; i++) { const w = 2 + Math.min(s, i + 1); R(c, i % 2 ? k.petal : k.light, cx - w - 1, top + i * 3, w, 3); R(c, i % 2 ? k.light : k.petal, cx + 1, top + i * 3 + 1, w, 3); }
    R(c, k.core, cx - 1, top - 3, 2, 3);
  } else if (id === "coffee") { // cup-shaped bloom
    R(c, O, cx - 3 - s, top + 1, 6 + 2 * s, 8); R(c, k.petal, cx - 2 - s, top + 2, 4 + 2 * s, 6); R(c, k.light, cx - 2 - s, top + 2, 2, 5);
    R(c, k.core, cx - s, top + 2, 2 * s, 2); R(c, "#fff3e0", cx - 1, top + 2, 2, 1);
  } else if (id === "film") { // round, like a reel
    R(c, O, cx - 3 - s, top, 6 + 2 * s, 4 + 2 * s); R(c, k.petal, cx - 2 - s, top + 1, 4 + 2 * s, 2 + 2 * s);
    R(c, k.light, cx - 1 - s, top + 2); R(c, k.light, cx + s, top + 2); R(c, k.light, cx - 1 - s, top + 1 + 2 * s); R(c, k.light, cx + s, top + 1 + 2 * s);
    R(c, k.core, cx - 2, top + s, 4, 3); R(c, O, cx - 1, top + s + 1, 2, 1);
  } else { // rose, layered
    R(c, O, cx - 4 - s, top, 8 + 2 * s, 9); R(c, k.petal, cx - 3 - s, top + 1, 6 + 2 * s, 7); R(c, k.light, cx - 2 - s, top, 3, 3); R(c, k.light, cx + s - 1, top, 3, 3);
    R(c, "#8e2244", cx - 2, top + 3, 5, 4); R(c, k.light, cx - 1, top + 3, 3, 1); R(c, k.light, cx + 1, top + 4, 1, 2); R(c, k.core, cx - 1, top + 5, 2, 1);
  }
}

export const WRAPS: Record<GiftId, [string, string]> = {
  teddy: ["#c9814a", "#ffe0a0"], bouquet: ["#c0436f", "#ffc6d4"], butterfly: ["#6a4cc2", "#b9a0ff"],
  crown: ["#3a9c6a", "#eaffe6"], frame: ["#3a6fc0", "#e2f5ff"], letter: ["#d9c39a", "#c2365a"], key: ["#3b2d63", "#ffd27a"],
};
/** A wrapped box, 16×16; `lid` lifts and tips the lid. */
export function drawGift(c: C, id: GiftId, lid = 0) {
  const [body, bow] = WRAPS[id];
  R(c, O, 1, 8, 14, 8); R(c, body, 2, 8, 12, 7); R(c, bow, 7, 8, 2, 7);
  const y = 5 - lid;
  R(c, O, 0, y, 16, 4); R(c, body, 1, y + 1, 14, 2); R(c, bow, 7, y + 1, 2, 2);
  R(c, bow, 4, y - 2, 3, 2); R(c, bow, 9, y - 2, 3, 2); R(c, bow, 7, y - 1, 2, 2);
}

export function drawTeddy(c: C) {
  const fur = "#b9784a", light = "#e7bd8c";
  for (const x of [1, 10]) { R(c, O, x, 0, 5, 5); R(c, fur, x + 1, 1, 3, 3); R(c, light, x + 2, 2, 1, 2); }
  R(c, O, 2, 1, 12, 10); R(c, fur, 3, 2, 10, 8); R(c, light, 5, 6, 6, 4); R(c, O, 5, 4); R(c, O, 10, 4); R(c, O, 7, 6, 2, 2);
  R(c, O, 3, 10, 10, 8); R(c, fur, 4, 11, 8, 6); R(c, light, 6, 12, 4, 4);
  for (const x of [0, 12]) { R(c, O, x, 11, 4, 5); R(c, fur, x + 1, 12, 2, 3); }
  for (const x of [2, 9]) { R(c, O, x, 16, 5, 4); R(c, fur, x + 1, 17, 3, 2); R(c, light, x + 2, 18); }
  R(c, "#c2365a", 5, 10, 6, 1); R(c, "#ff8fb4", 7, 11, 2, 1);
}

export function drawBouquet(c: C) {
  R(c, O, 4, 9, 8, 9); R(c, "#d9c39a", 5, 10, 6, 7); R(c, "#c2365a", 5, 13, 6, 2);
  for (const [x, y, p] of [[1, 3, "#ff8fb4"], [6, 0, "#c2365a"], [11, 3, "#ffffff"], [4, 5, "#f5c95c"], [8, 5, "#b9a0ff"]] as const) {
    R(c, O, x, y, 5, 5); R(c, p, x + 1, y + 1, 3, 3); R(c, "#fff6d0", x + 2, y + 2);
  }
}

export function drawCrown(c: C) {
  R(c, "#3a8c61", 0, 3, 14, 2);
  for (const [x, p] of [[0, "#ffffff"], [3, "#ff8fb4"], [6, "#c2365a"], [9, "#ff8fb4"], [12, "#ffffff"]] as const) { const y = x === 6 ? 0 : 1; R(c, p, x, y + 1, 2, 3); R(c, "#ffd27a", x, y + 2); }
}

export function drawBoat(c: C) {
  R(c, O, 0, 14, 34, 7); R(c, "#8a5a3a", 1, 15, 32, 3); R(c, "#b9784a", 1, 15, 32, 1); R(c, "#6b4329", 4, 18, 26, 2);
  R(c, "#d9c39a", 16, 1, 1, 13); R(c, "#fff3e0", 8, 4, 8, 8); R(c, "#d9c39a", 10, 4, 1, 8); R(c, "#ffd27a", 28, 8, 4, 5); R(c, O, 29, 7, 2, 1); R(c, O, 29, 13, 2, 2);
}
