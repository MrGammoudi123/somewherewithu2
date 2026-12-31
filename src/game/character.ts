/**
 * Character art: one 20×28 body, generated from each player's saved appearance.
 *
 * The painters are shared by the walking sheet below and by the posable rig (rig-art.ts), so a
 * character is the same person standing still, walking, or in somebody's arms.
 * Side views are always painted facing left; the pen mirrors them.
 */
import type Phaser from "phaser";
import type { Appearance } from "@/db/schema";
import type { Dir } from "./bridge";
import { canvas, outline, R, rgb, shade, type Ctx } from "./pixels";

export const FRAME_W = 20;
export const FRAME_H = 28;
export const CONTOUR = rgb("#2a1f3d");

export type Pen = (col: string, x: number, y: number, w: number, h: number) => void;
export type View = "down" | "up" | "side";
export type Eyes = "open" | "blink" | "happy" | "soft" | "laugh" | "wide" | "sad";
export type Mouth = "rest" | "smile" | "grin" | "open" | "oh" | "kiss" | "sad";
/** `gaze` moves the eyes one pixel left or right; `wear` is the flower somebody gave them. */
export type Mood = { eyes: Eyes; mouth: Mouth; blush?: number; gaze?: number; wear?: boolean };

const INK = "#2a2140", LIP = "#b04a5a", MOUTH = "#6e2036", TONGUE = "#f08a90";

export const tones = (a: Appearance) => ({
  skin: a.skin, skinD: shade(a.skin, -0.16),
  cloth: a.outfit, clothD: shade(a.outfit, -0.24), clothL: shade(a.outfit, 0.22),
  hair: a.hair, hairD: shade(a.hair, -0.32), hairL: shade(a.hair, 0.2),
  pants: "#3b3660", pantsD: "#2b2748", shoe: "#5a3a30",
});
export type Tones = ReturnType<typeof tones>;

/* ---------------------------------------------------------------- painters */

/** Walking (step 0–3), standing (-1) or sitting legs. */
export function paintLegs(P: Pen, t: Tones, view: View, step: number, sit: boolean) {
  const pass = step === 1 || step === 3;
  if (sit) {
    if (view === "up") P(t.pantsD, 6, 23, 8, 3);
    else if (view === "side") { P(t.pantsD, 7, 22, 6, 3); P(t.pants, 4, 22, 6, 2); P(t.pantsD, 4, 24, 2, 2); P(t.shoe, 3, 25, 3, 2); }
    else { P(t.pantsD, 6, 22, 8, 2); P(t.pants, 6, 23, 3, 2); P(t.pants, 11, 23, 3, 2); P(t.shoe, 6, 25, 3, 2); P(t.shoe, 11, 25, 3, 2); }
  } else if (view === "side") {
    const f = step === 0 ? [4, 10] : step === 2 ? [10, 5] : pass ? [8, 7] : [7, 8];
    P(t.pantsD, f[1], 20, 3, 5); P(t.shoe, f[1] - 1, 25 - (pass ? 1 : 0), 4, 2);
    P(t.pants, f[0], 20, 3, 5); P(t.shoe, f[0] - 1, 25, 4, 2);
    P(t.pants, 7, 19, 6, 3);
  } else {
    const l = step === 0 ? 2 : 0, r = step === 2 ? 2 : 0;
    P(t.pants, 6, 20, 4, 5 - l); P(t.pantsD, 10, 20, 4, 5 - r);
    P(t.shoe, 6, 25 - l, 3, 2); P(t.shoe, 11, 25 - r, 3, 2);
  }
}

/** Long hair behind the shoulders, under the torso. */
export function paintBackHair(P: Pen, a: Appearance, t: Tones, view: View) {
  if (a.hairStyle !== "long" || view === "up") return;
  if (view === "side") { P(t.hairD, 11, 8, 5, 11); P(t.hair, 11, 8, 4, 9); }
  else P(t.hairD, 4, 8, 12, 10);
}

export function paintTorso(P: Pen, t: Tones, view: View) {
  const bx = view === "side" ? 7 : 6, bw = view === "side" ? 6 : 8;
  P(t.cloth, bx, 14, bw, 7);
  P(t.clothD, bx, 19, bw, 2);
  P(t.clothD, bx + bw - 1, 14, 1, 6);
  P(t.clothL, bx + 1, 15, 2, 1);
  if (view === "down") { P(t.skin, 9, 14, 2, 1); P(t.clothL, 9, 17, 1, 1); }
  P("#e8c46a", bx, 20, bw, 1);
}

function paintFront(P: Pen, a: Appearance, t: Tones, m: Mood) {
  const look = Math.round(m.gaze ?? 0), blush = m.blush ?? 0;
  for (const x of [7, 11]) {
    const left = x === 7, out = left ? x - 1 : x + 2;
    switch (m.eyes) {
      case "blink": P(INK, x, 10, 2, 1); break;
      case "happy": P(INK, x, 9, 2, 1); P(INK, out, 10, 1, 1); break;
      case "soft": P(INK, x, 10, 2, 1); P(INK, out, 9, 1, 1); break;
      case "laugh": P(INK, left ? 7 : 12, 8, 1, 1); P(INK, left ? 8 : 11, 9, 1, 1); P(INK, left ? 7 : 12, 10, 1, 1); break;
      case "wide": P(INK, x + look, 7, 2, 4); P("#ffffff", (left ? x : x + 1) + look, 7, 1, 2); break;
      case "sad": P(INK, left ? 8 : 11, 8, 1, 1); P(INK, x, 9, 2, 2); P("#ffffff", left ? 7 : 12, 9, 1, 1); break; // the lids fall outwards
      default: P(INK, x + look, 8, 2, 3); P("#ffffff", (left ? x : x + 1) + look, 8, 1, 1);
    }
  }
  const pink = blush > 0.5 ? "#ee7f90" : "#f3a0a4", tall = blush > 1.5 ? 2 : 1;
  P(pink, 5, 11, 2, tall); P(pink, 13, 11, 2, tall);
  switch (m.mouth) {
    case "smile": P(LIP, 9, 12, 2, 1); break;
    case "grin": P(LIP, 8, 11, 1, 1); P(LIP, 11, 11, 1, 1); P(LIP, 9, 12, 2, 1); break;
    case "open": P(MOUTH, 8, 11, 4, 2); P(TONGUE, 9, 12, 2, 1); break;
    case "oh": P(MOUTH, 9, 11, 2, 2); break;
    case "kiss": P("#d4566e", 9, 12, 2, 1); break;
    case "sad": P(shade(t.skin, -0.45), 9, 12, 2, 1); P(shade(t.skin, -0.3), 8, 13, 1, 1); P(shade(t.skin, -0.3), 11, 13, 1, 1); break;
    default: P(shade(t.skin, -0.28), 9, 12, 2, 1);
  }
  if (a.accessory === "glasses") { for (const x of [6, 10]) { P("#3b3660", x, 7, 4, 1); P("#3b3660", x, 11, 4, 1); P("#3b3660", x, 8, 1, 3); P("#3b3660", x + 3, 8, 1, 3); } P("#3b3660", 5, 8, 1, 1); P("#3b3660", 14, 8, 1, 1); }
}

function paintProfile(P: Pen, a: Appearance, t: Tones, m: Mood) {
  const blush = m.blush ?? 0;
  switch (m.eyes) {
    case "blink": P(INK, 6, 10, 2, 1); break;
    case "happy": P(INK, 6, 9, 2, 1); P(INK, 7, 10, 1, 1); break;
    case "soft": P(INK, 6, 10, 2, 1); P(INK, 8, 9, 1, 1); break;
    case "laugh": P(INK, 7, 8, 1, 1); P(INK, 6, 9, 1, 1); P(INK, 7, 10, 1, 1); break;
    case "wide": P(INK, 6, 7, 2, 4); P("#ffffff", 6, 7, 1, 2); break;
    case "sad": P(INK, 6, 8, 1, 1); P(INK, 6, 9, 2, 2); P("#ffffff", 7, 9, 1, 1); break;
    default: P(INK, 6, 8, 2, 3); P("#ffffff", 6, 8, 1, 1);
  }
  P(blush > 0.5 ? "#ee7f90" : "#f3a0a4", 7, 11, 2, blush > 1.5 ? 2 : 1);
  const line = shade(t.skin, -0.42);
  switch (m.mouth) {
    case "smile": P(LIP, 5, 12, 2, 1); break;
    case "grin": P(LIP, 5, 12, 2, 1); P(LIP, 7, 11, 1, 1); break;
    case "open": P(MOUTH, 5, 11, 2, 2); P(TONGUE, 5, 12, 1, 1); break;
    case "oh": P(MOUTH, 5, 11, 1, 2); break;
    case "kiss": P("#d4566e", 4, 12, 2, 1); break;
    case "sad": P(line, 5, 12, 1, 1); P(line, 6, 13, 1, 1); break;
    default: P(line, 5, 12, 1, 1);
  }
  if (a.accessory === "glasses") { P("#3b3660", 5, 8, 4, 1); P("#3b3660", 5, 11, 4, 1); P("#3b3660", 8, 9, 1, 2); P("#3b3660", 9, 9, 3, 1); }
}

/** Head, face and hair. `L` paints the loose ends of long hair, so they can swing behind a movement. */
export function paintHead(P: Pen, a: Appearance, t: Tones, view: View, m: Mood, L: Pen = P) {
  const { hair, hairD, hairL } = t, side = view === "side", long = a.hairStyle === "long";
  P(t.skin, 5, 6, 10, 7); P(t.skin, 6, 5, 8, 9);
  P(t.skinD, 6, 13, 8, 1);
  if (a.accessory === "scarf") { P("#d9605e", 6, 13, 8, 2); P("#f08a80", 6, 13, 7, 1); P("#b8444a", 12, 15, 2, 4); }

  if (view === "down") paintFront(P, a, t, m);
  else if (side) paintProfile(P, a, t, m);

  if (view === "up") {
    P(hair, 4, 4, 12, 8); P(hair, 6, 3, 8, 10); P(hairL, 7, 4, 4, 1); P(hairD, 5, 11, 10, 1);
    if (long) { L(hair, 5, 11, 10, 8); L(hairD, 6, 18, 8, 1); L(hairD, 9, 12, 1, 6); L(hairL, 7, 12, 1, 5); }
  } else if (side) {
    P(hair, 6, 3, 8, 2); P(hair, 5, 4, 11, 3); P(hair, 10, 6, 6, 6); P(hairD, 14, 8, 2, 4); P(hairD, 5, 6, 5, 1); P(hairL, 8, 4, 4, 1);
    if (long) { L(hair, 11, 11, 4, 6); L(hairL, 12, 9, 1, 6); }
  } else {
    P(hair, 6, 3, 8, 2); P(hair, 4, 4, 12, 3); P(hair, 4, 7, 2, 4); P(hair, 14, 7, 2, 4);
    P(hairL, 7, 4, 4, 1); P(hairD, 6, 6, 8, 1); P(hair, 6, 7, 1, 1); P(hair, 13, 7, 1, 1); P(hair, 9, 6, 3, 1);
    if (long) { L(hair, 4, 10, 2, 8); L(hair, 14, 10, 2, 8); L(hairL, 4, 11, 1, 5); L(hairD, 15, 11, 1, 7); }
  }
  if (a.hairStyle === "bun") { const x = side ? 11 : 8; P(hair, x, 0, 5, 4); P(hairL, x + 1, 1, 2, 1); P(hairD, x, 3, 5, 1); }
  if (a.hairStyle === "curly") for (const [x, y] of [[4, 3], [7, 2], [10, 2], [13, 3], [3, 6], [15, 6], [3, 9], [15, 9]] as const) { if (side && x < 6 && y > 4) continue; P(hair, x, y, 3, 3); P(hairL, x, y, 1, 1); }
  if (a.accessory === "jasmine") { const x = side ? 12 : 13; P("#ffffff", x, 5, 3, 1); P("#ffffff", x + 1, 4, 1, 3); P("#f5c95c", x + 1, 5, 1, 1); P("#5fae6e", x - 1, 6, 1, 1); }
  // The rose they were given, tucked over the ear (the other side when jasmine is already there).
  if (m.wear) { const x = side ? 10 : a.accessory === "jasmine" ? 4 : 12; P("#3a8c61", x + 3, 7, 2, 1); P("#3a8c61", x - 1, 6, 1, 1); P("#c2365a", x, 4, 4, 3); P("#ef6f90", x + 1, 3, 2, 3); P("#ffc6d4", x + 1, 4, 1, 1); }
}

/* ----------------------------------------------------------- walking sheet */

type Pose = { dir: Dir; step?: number; breathe?: number; blink?: boolean; sit?: boolean; work?: 0 | 1 };
const DIR_LIST: Dir[] = ["down", "left", "right", "up"];
const POSE_LIST: [string, Pose][] = [
  ...DIR_LIST.flatMap((dir): [string, Pose][] => [
    [`${dir}-idle0`, { dir }],
    [`${dir}-idle1`, { dir, breathe: 1 }],
    ...[0, 1, 2, 3].map((step): [string, Pose] => [`${dir}-walk${step}`, { dir, step }]),
    [`${dir}-blink`, { dir, blink: true }],
    [`${dir}-sit0`, { dir, sit: true }],
    [`${dir}-sit1`, { dir, sit: true, breathe: 1 }],
  ]),
  ["work0", { dir: "up", work: 0 }], ["work1", { dir: "up", work: 1, breathe: 1 }],
];
export const FRAME: Record<string, number> = Object.fromEntries(POSE_LIST.map(([k], i) => [k, i]));

function draw(c: Ctx, ox: number, p: Pose, a: Appearance, wear: boolean) {
  const flip = p.dir === "right", view: View = p.dir === "down" ? "down" : p.dir === "up" ? "up" : "side";
  const P: Pen = (col, x, y, w, h) => R(c, col, ox + (flip ? FRAME_W - x - w : x), y, w, h);
  const t = tones(a), step = p.step ?? -1, pass = step === 1 || step === 3;
  const up = p.sit ? 3 + (p.breathe ?? 0) : (p.breathe ?? 0) - (pass ? 1 : 0); // whole upper body offset
  const U: Pen = (col, x, y, w, h) => P(col, x, y + up, w, h);

  paintLegs(P, t, view, step, !!p.sit);
  paintBackHair(U, a, t, view);
  paintTorso(U, t, view);
  const arm = (x: number, y: number, dark = false) => { U(dark ? t.clothD : t.cloth, x, y, 2, 4); U(a.skin, x, y + 4, 2, 2); };
  if (p.work !== undefined) {
    const w = p.work;
    U(t.cloth, 4, 13 + w, 2, 4); U(a.skin, 5, 12 + w, 2, 2); U(t.clothD, 14, 14 - w, 2, 4); U(a.skin, 13, 13 - w, 2, 2);
  } else if (view === "side") arm(9 + (step === 0 ? 2 : step === 2 ? -2 : 0), 15, true);
  else {
    arm(4, 15 - (step === 0 ? 1 : 0)); arm(14, 15 - (step === 2 ? 1 : 0), true);
    if (p.sit && view === "down") { U(a.skin, 7, 20, 2, 1); U(a.skin, 11, 20, 2, 1); }
  }
  paintHead(U, a, t, view, { eyes: p.blink ? "blink" : "open", mouth: "rest", wear });
}

export function makeCharacterSheet(scene: Phaser.Scene, key: string, a: Appearance, wear = false) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const [cv, c] = canvas(FRAME_W * POSE_LIST.length, FRAME_H);
  POSE_LIST.forEach(([, p], i) => {
    draw(c, i * FRAME_W, p, a, wear);
    outline(c, i * FRAME_W, FRAME_W, FRAME_H, CONTOUR, 225);
  });
  const tex = scene.textures.addCanvas(key, cv)!;
  for (let i = 0; i < POSE_LIST.length; i++) tex.add(i, 0, i * FRAME_W, 0, FRAME_W, FRAME_H);
}

/** Live preview used by the character creator. */
export function renderCharacterPreview(target: HTMLCanvasElement, a: Appearance, dir: Dir = "down", t = 0) {
  target.width = FRAME_W;
  target.height = FRAME_H;
  const ctx = target.getContext("2d")!;
  draw(ctx, 0, { dir, step: Math.floor(t) % 4, blink: Math.floor(t) % 13 === 12 }, a, false);
  outline(ctx, 0, FRAME_W, FRAME_H, CONTOUR, 225);
}
/** One finished sheet frame; lets the QA scripts compare the rig with the sheet pixel by pixel. */
export function renderSheetFrame(c: Ctx, ox: number, name: string, a: Appearance, wear = false) {
  draw(c, ox, POSE_LIST[FRAME[name]][1], a, wear);
  outline(c, ox, FRAME_W, FRAME_H, CONTOUR, 225);
}
