/** Small pixel-art particles for the reactions: hearts that beat, petals that fall, laughter you can read. */
import Phaser from "phaser";
import type { Fx } from "./choreography";
import { hash2 } from "./map";
import { addTexture, canvas, outline, R, rgb, type Ctx } from "./pixels";

const HEART_S = [".#.#.", "#####", "#####", ".###.", "..#.."];
const HEART_L = [".##...##.", "####.####", "#########", "#########", ".#######.", "..#####..", "...###...", "....#...."];
const HHH = ["#.....#.....#...", "#.....#.....#...", "####..####..####", "#..#..#..#..#..#", "#..#..#..#..#..#", "#..#..#..#..#..#"];
const ZED = ["####", "..#.", ".#..", "####"];

export function makeReactionTextures(scene: Phaser.Scene) {
  const add = (key: string, w: number, h: number, draw: (c: Ctx) => void, line = false) => {
    const [cv, c] = canvas(w, h);
    draw(c);
    if (line) outline(c, 0, w, h, rgb("#3a2456"), 235);
    addTexture(scene, key, cv);
  };
  const plot = (c: Ctx, rows: readonly string[], col: string, ox = 0, oy = 0) => rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === "#") R(c, col, ox + x, oy + y, 1, 1); }));
  add("heart-s", 7, 7, (c) => { plot(c, HEART_S, "#ff6f98", 1, 1); R(c, "#ffd0dc", 2, 2, 1, 1); }, true);
  add("heart-m", 9, 8, (c) => { plot(c, [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."], "#ff5c8a", 1, 1); R(c, "#ffd0dc", 2, 2, 2, 1); }, true);
  add("heart-l", 11, 10, (c) => { plot(c, HEART_L, "#ff4f80", 1, 1); R(c, "#ffd0dc", 3, 2, 2, 1); R(c, "#ffd0dc", 2, 3, 1, 1); R(c, "#d93466", 4, 7, 4, 1); }, true);
  add("hhh", 18, 8, (c) => plot(c, HHH, "#fff3d6", 1, 1), true);
  add("zed", 6, 6, (c) => plot(c, ZED, "#dfe6ff", 1, 1), true);
  add("tear", 2, 3, (c) => { R(c, "#bfe9ff", 0, 0, 2, 3); R(c, "#ffffff", 0, 1, 1, 1); R(c, "#6fbde6", 1, 2, 1, 1); });
  add("tune", 8, 10, (c) => { R(c, "#ffd27a", 5, 1, 1, 6); R(c, "#ffd27a", 6, 2, 1, 2); R(c, "#ffd27a", 2, 6, 4, 2); R(c, "#fff1b8", 2, 6, 2, 1); }, true);
  add("rose-petal", 4, 3, (c) => { R(c, "#ef6f90", 0, 0, 3, 2); R(c, "#c2365a", 1, 1, 3, 2); R(c, "#ffc6d4", 0, 0, 1, 1); });
}

const TOP = 9700;
/**
 * One burst. `seed` makes both screens draw the same sparks; `to` is where a blown kiss lands.
 * Everything here removes itself.
 */
export function playFx(scene: Phaser.Scene, fx: Fx, x: number, y: number, n: number, seed: number, to?: { x: number; y: number } | null) {
  const rnd = (i: number, k: number) => hash2(seed * 31 + i, k, 91);
  const put = (key: string, px: number, py: number) => scene.add.image(Math.round(px), Math.round(py), key).setDepth(TOP).setAlpha(0);
  /** Rises on a gentle wave, appearing with a little pop. */
  const float = (key: string, px: number, py: number, o: { delay?: number; up?: number; sway?: number; ms?: number; phase?: number } = {}) => {
    const s = put(key, px, py).setScale(0.4), { delay = 0, up = 20, sway = 3, ms = 1500, phase = 0 } = o;
    scene.tweens.add({ targets: s, scale: 1, alpha: 1, delay, duration: 180, ease: "Back.easeOut" });
    scene.tweens.addCounter({
      from: 0, to: 1, delay, duration: ms, ease: "Sine.easeOut",
      onUpdate: (tw) => { const k = tw.getValue() ?? 0; s.setPosition(Math.round(px + Math.sin(k * 5 + phase) * sway - Math.sin(phase) * sway), Math.round(py - k * up)); if (k > 0.72) s.setAlpha((1 - k) / 0.28); },
      onComplete: () => s.destroy(),
    });
    return s;
  };
  switch (fx) {
    case "hearts":
      for (let i = 0; i < n; i++) float(rnd(i, 1) > 0.45 ? "heart-s" : "heart-m", x + (i - (n - 1) / 2) * 7 + (rnd(i, 2) - 0.5) * 4, y + rnd(i, 3) * 4, { delay: i * 190, up: 18 + rnd(i, 4) * 10, phase: rnd(i, 5) * 6, ms: 1500 + rnd(i, 6) * 500 });
      break;
    case "kiss": {
      // One heart grows with the kiss, beats twice, and leaves with two small ones.
      const s = put("heart-s", x, y).setAlpha(1);
      ([[110, "heart-m"], [220, "heart-l"], [420, "heart-m"], [560, "heart-l"], [760, "heart-m"], [900, "heart-l"]] as const).forEach(([ms, key]) => scene.time.delayedCall(ms, () => { if (s.active) s.setTexture(key); }));
      scene.tweens.add({ targets: s, y: y - 18, alpha: 0, delay: 1150, duration: 1100, ease: "Sine.easeIn", onComplete: () => s.destroy() });
      float("heart-s", x - 8, y + 5, { delay: 500, up: 16, phase: 1 }); float("heart-s", x + 8, y + 4, { delay: 760, up: 18, phase: 4 });
      break;
    }
    case "spark":
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(i, 1), r = 9 + rnd(i, 2) * 8, s = put("sparkle", x, y).setAlpha(1);
        scene.tweens.add({ targets: s, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.8, duration: 480, ease: "Cubic.easeOut" });
        scene.tweens.add({ targets: s, alpha: 0, scale: 0.4, delay: 300 + rnd(i, 3) * 250, duration: 320, onComplete: () => s.destroy() });
      }
      break;
    case "petals":
      for (let i = 0; i < n; i++) {
        const s = put(i % 3 ? "petal" : "rose-petal", x, y).setAlpha(1), dx = (rnd(i, 1) - 0.5) * 44, up = 8 + rnd(i, 2) * 12, ph = rnd(i, 3) * 6;
        scene.tweens.addCounter({
          from: 0, to: 1, duration: 1700 + rnd(i, 4) * 900, onComplete: () => s.destroy(),
          onUpdate: (tw) => { const k = tw.getValue() ?? 0; s.setPosition(Math.round(x + dx * Math.sqrt(k) + Math.sin(k * 9 + ph) * 3 * k), Math.round(y - up * Math.sin(Math.min(1, k * 2.4) * Math.PI) + k * k * 40)); s.rotation = Math.round(k * 7 + ph) * (Math.PI / 2); if (k > 0.75) s.setAlpha((1 - k) * 4); },
        });
      }
      break;
    case "tear": {
      const s = put("tear", x, y).setAlpha(1);
      scene.tweens.add({ targets: s, y: y + 11, delay: 260, duration: 620, ease: "Quad.easeIn" });
      scene.tweens.add({ targets: s, alpha: 0, delay: 720, duration: 180, onComplete: () => s.destroy() });
      break;
    }
    case "ha": float("hhh", x, y, { up: 13, sway: 2, ms: 1000, phase: seed % 6 }); break;
    case "zz": float("zed", x, y, { up: 15, sway: 3, ms: 1700, phase: 1 }); break;
    case "note": float("tune", x, y, { up: 17, sway: 4, ms: 1900, phase: x > 0 ? 0 : 3 }); break;
    case "sigh": float("puff", x, y, { up: 5, sway: 0, ms: 1100 }); break;
    case "clap":
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, s = put(i % 2 ? "dot" : "sparkle", x + Math.cos(a) * 3, y + Math.sin(a) * 3).setAlpha(1).setTint(i % 2 ? 0xffe27a : 0xffffff);
        scene.tweens.add({ targets: s, x: x + Math.cos(a) * 15, y: y + Math.sin(a) * 12, alpha: 0, duration: 420, ease: "Cubic.easeOut", onComplete: () => s.destroy() });
      }
      break;
    case "glow":
      for (let i = 0; i < n; i++) {
        const s = put("dot", x + (rnd(i, 1) - 0.5) * 26, y + (rnd(i, 2) - 0.5) * 12).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd27a), drift = (rnd(i, 3) - 0.5) * 10;
        scene.tweens.add({ targets: s, alpha: { from: 0, to: 0.95 }, delay: i * 160, duration: 600, yoyo: true, hold: 500, onComplete: () => s.destroy() });
        scene.tweens.add({ targets: s, y: s.y - 14, x: s.x + drift, delay: i * 160, duration: 1700 });
      }
      break;
    case "fly": {
      const end = to ?? { x, y: y - 24 }, s = put("heart-s", x, y).setAlpha(1), ms = to ? 500 + Math.hypot(end.x - x, end.y - y) * 9 : 1300;
      scene.tweens.addCounter({
        from: 0, to: 1, duration: ms, ease: "Sine.easeInOut",
        onUpdate: (tw) => { const k = tw.getValue() ?? 0; s.setPosition(Math.round(x + (end.x - x) * k), Math.round(y + (end.y - y) * k - Math.sin(k * Math.PI) * (to ? 14 : 0) + Math.sin(k * 14) * 1.2)); if (k > 0.3) s.setTexture("heart-m"); if (!to && k > 0.7) s.setAlpha((1 - k) / 0.3); },
        onComplete: () => { s.destroy(); if (to) playFx(scene, "hearts", end.x, end.y - 6, 3, seed + 7); },
      });
    }
  }
}
