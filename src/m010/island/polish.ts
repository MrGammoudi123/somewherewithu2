/**
 * Island atmosphere, added from outside the world scene so no existing (protected) painter or
 * scene code is edited. Everything is a handful of sprites from one small atlas: no canvas
 * redraws per frame, no network traffic, nothing stored.
 */
import type Phaser from "phaser";
import type { GameBridge } from "@/game/bridge";
import { hash2, MAP_H, MAP_W, TILE } from "@/game/map";
import { canvas, dither, R } from "@/game/pixels";
import { islandMap, ROOMS, roomAt } from "@/game/rooms";
import { getPrefs } from "@/lib/prefs";
import { readLite } from "./lite";

/** Phaser's blend mode numbers, as literals so this module never imports the engine at runtime. */
const ADD = 1, MULTIPLY = 2;
const ATLAS = "m010-fx";

/** 0 in daylight, 1 at night, easing through dawn and dusk. */
export function nightness(hour: number) {
  if (hour < 5.5 || hour >= 20.8) return 1;
  if (hour < 7.8) return 1 - (hour - 5.5) / 2.3;
  if (hour > 18) return (hour - 18) / 2.8;
  return 0;
}

function atlas(scene: Phaser.Scene) {
  if (scene.textures.exists(ATLAS)) return;
  const [cv, c] = canvas(128, 80);
  const frames: [string, number, number, number, number, () => void][] = [
    ["glint", 0, 0, 5, 3, () => { R(c, "#ffffff", 0, 1, 5, 1); R(c, "#ffffff", 2, 0, 1, 3); }],
    ["streak", 6, 0, 8, 7, () => { R(c, "#ffcf8a", 6, 0, 8, 1); R(c, "#ffcf8a", 8, 3, 5, 1); R(c, "#ffcf8a", 7, 6, 4, 1); }],
    ["ring", 16, 0, 13, 5, () => { R(c, "#e8f6ff", 19, 0, 7, 1); R(c, "#e8f6ff", 19, 4, 7, 1); R(c, "#e8f6ff", 16, 2, 2, 1); R(c, "#e8f6ff", 27, 2, 2, 1); }],
    ["fish", 30, 0, 7, 4, () => { R(c, "#ff9a5c", 31, 1, 4, 2); R(c, "#ffd2a0", 31, 1, 3, 1); R(c, "#e2703a", 35, 0, 2, 4); R(c, "#2a1f3d", 31, 1, 1, 1); }],
    ["bird0", 38, 0, 9, 5, () => { R(c, "#f6f2ff", 38, 0, 3, 1); R(c, "#f6f2ff", 44, 0, 3, 1); R(c, "#f6f2ff", 40, 1, 5, 1); R(c, "#cfc6e8", 41, 2, 3, 1); R(c, "#ffb84f", 45, 2, 1, 1); }],
    ["bird1", 48, 0, 9, 5, () => { R(c, "#cfc6e8", 48, 3, 3, 1); R(c, "#cfc6e8", 54, 3, 3, 1); R(c, "#f6f2ff", 50, 2, 5, 1); R(c, "#f6f2ff", 51, 1, 3, 1); R(c, "#ffb84f", 55, 2, 1, 1); }],
    ["moth", 58, 0, 3, 2, () => { R(c, "#fff0cc", 58, 0, 1, 1); R(c, "#fff0cc", 60, 0, 1, 1); R(c, "#ffd27a", 59, 1, 1, 1); }],
    ["mote", 62, 0, 1, 1, () => R(c, "#fff6dc", 62, 0, 1, 1)],
    ["heart", 64, 0, 7, 6, () => { for (const [x, y, w] of [[1, 0, 2], [4, 0, 2], [0, 1, 7], [0, 2, 7], [1, 3, 5], [2, 4, 3], [3, 5, 1]]) R(c, "#ff7fa3", 64 + x, y, w, 1); R(c, "#ffd2df", 65, 1, 1, 1); }],
  ];
  for (const [, , , , , draw] of frames) draw();
  // a cloud's shadow: a dithered blob, so its edge stays pixel art
  const img = c.createImageData(120, 64);
  const blobs = [[38, 36, 34, 22], [66, 28, 34, 24], [88, 40, 28, 18]];
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 120; x++) {
      const k = Math.max(...blobs.map(([cx, cy, rx, ry]) => 1 - Math.hypot((x - cx) / rx, (y - cy) / ry)));
      if (k <= 0 || k * 3 + dither(x, y) < 0.5) continue;
      const o = (y * 120 + x) * 4;
      img.data[o] = 92; img.data[o + 1] = 112; img.data[o + 2] = 170; img.data[o + 3] = 255;
    }
  c.putImageData(img, 0, 16);
  const tex = scene.textures.addCanvas(ATLAS, cv)!;
  for (const [name, x, y, w, h] of frames) tex.add(name, 0, x, y, w, h);
  tex.add("cloud", 0, 0, 16, 120, 64);
  tex.setFilter(1 /* nearest */);
}

type Sprite = Phaser.GameObjects.Image;

export class IslandPolish {
  private water: { x: number; y: number }[] = [];
  private glints: { s: Sprite; born: number; life: number }[] = [];
  private streaks: Sprite[] = [];
  private clouds: Sprite[] = [];
  private birds: { s: Sprite; shadow: Sprite }[] = [];
  private moths: { s: Sprite; x: number; y: number; p: number }[] = [];
  private motes: Sprite[] = [];
  private fish!: Sprite;
  private ring!: Sprite;
  private bedHeart!: Sprite;
  private jumpAt = 4000;
  private jumpFrom = { x: -99, y: -99 };
  private flightAt = 5000;
  private flight = { y: 0, dir: 1 };
  private t = 0;
  private slow = 0;
  private lastCheck = 0;
  /** Set once frames get slow; extras stay off for the rest of the visit. */
  lite = false;
  /** The "Lite" switch in the bedroom applies out here too. */
  private chosenLite = readLite();
  private liteAt = 0;

  constructor(private scene: Phaser.Scene, private bridge: GameBridge) {
    atlas(scene);
    const map = islandMap();
    for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) {
      // open water only: a tile whose neighbours are water too
      if (map.ground[ty]?.[tx] === "water" && map.ground[ty][tx - 1] === "water" && map.ground[ty][tx + 1] === "water") this.water.push({ x: tx * TILE, y: ty * TILE });
    }
    const img = (frame: string, depth: number) => scene.add.image(0, 0, ATLAS, frame).setDepth(depth).setVisible(false);
    for (let i = 0; i < 28; i++) this.glints.push({ s: img("glint", -8), born: -i * 170, life: 1 });
    // warm reflections under lamps and lit doors that stand near the water
    for (const o of map.objects) {
      if (o.kind !== "lamp" && o.kind !== "building") continue;
      // on the open water beside the light, never across the post or the planks of the bridge
      const tx = o.tx + Math.floor(o.w / 2), foot = o.ty + o.h - 1;
      for (const side of [-1, 1]) {
        if (map.ground[foot]?.[tx + side] !== "water") continue;
        for (let k = 0; k < 3; k++) this.streaks.push(img("streak", -7).setPosition((tx + side) * TILE + 8 - side * 3, foot * TILE + 7 + k * 8).setBlendMode(ADD));
      }
    }
    for (let i = 0; i < 3; i++) this.clouds.push(img("cloud", 8990).setOrigin(0).setScale(2).setBlendMode(MULTIPLY).setPosition(-9999, 0));
    for (let i = 0; i < 3; i++) this.birds.push({ s: img("bird0", 9300), shadow: img("bird0", 8980).setTint(0x1c2050).setAlpha(0.22) });
    for (const o of map.objects) if (o.kind === "lamp") for (let i = 0; i < 2; i++) this.moths.push({ s: img("moth", 9002), x: o.tx * TILE + 8, y: (o.ty + o.h) * TILE - 30, p: i * 3 + o.tx });
    for (let i = 0; i < 14; i++) this.motes.push(img("mote", 9001).setBlendMode(ADD));
    this.fish = img("fish", -6);
    this.ring = img("ring", -7);
    const home = ROOMS["home-in"];
    this.bedHeart = img("heart", 9400).setPosition(home.x + 247, home.y + 46);
  }

  update(delta: number) {
    if (document.hidden) return;
    const b = this.bridge, dt = Math.min(delta, 50) / 1000;
    this.t += delta;
    const t = this.t, cam = this.scene.cameras.main, view = cam.worldView;
    const room = roomAt(b.local)?.id ?? null;
    // WorldScene owns the room fade so a second tween cannot restart it.
    this.watchFrames();

    const clock = new Date();
    const hour = b.midnight.celebration ? 0 : b.hourOverride ?? clock.getHours() + clock.getMinutes() / 60;
    const night = nightness(hour);
    const calm = getPrefs().calm, extras = !this.lite && !this.chosenLite && !calm;
    const outside = !room;

    this.bedHeart.setVisible(room === "home-in");
    if (room === "home-in") this.bedHeart.y = ROOMS["home-in"].y + 46 + Math.round(Math.sin(t / 420) * 2);
    // dust turning in the daylight from the two windows of Darna
    for (let i = 0; i < this.motes.length; i++) {
      const s = this.motes[i], on = room === "home-in" && extras && night < 0.6;
      s.setVisible(on);
      if (!on) continue;
      const p = (t / (9000 + i * 400) + hash2(i, 3, 911)) % 1, h = ROOMS["home-in"];
      s.setPosition(h.x + (i % 2 ? 196 : 244) + hash2(i, 4, 911) * 22 - p * 26 + Math.sin(t / 700 + i) * 2, h.y + 36 + p * 76).setAlpha(Math.sin(p * Math.PI) * 0.8 * (1 - night));
    }

    // water: sun glints by day, moonlight by night
    for (let i = 0; i < this.glints.length; i++) {
      const g = this.glints[i];
      if (!outside || calm || !this.water.length || (!extras && i > 7)) { g.s.setVisible(false); continue; }
      if (t - g.born >= g.life) {
        g.born = t; g.life = 900 + Math.random() * 1600;
        // look for water on screen; give up quickly where there is none
        for (let tries = 0; tries < 8; tries++) {
          const w = this.water[(Math.random() * this.water.length) | 0];
          if (w.x > view.right || w.x + TILE < view.x || w.y > view.bottom || w.y + TILE < view.y) continue;
          g.s.setPosition(w.x + 2 + ((Math.random() * 12) | 0), w.y + 2 + ((Math.random() * 12) | 0)).setVisible(true);
          break;
        }
      }
      const k = Math.sin(Math.min(1, (t - g.born) / g.life) * Math.PI);
      g.s.setAlpha(k * (0.8 - night * 0.25)).setTint(night > 0.5 ? 0xb8c8ff : 0xffffff).setBlendMode(ADD).setDepth(night > 0.5 ? 9001 : -8);
    }
    for (let i = 0; i < this.streaks.length; i++) {
      const s = this.streaks[i];
      s.setVisible(outside && !calm && night > 0.2).setAlpha(night * (0.45 + Math.sin(t / 380 + i * 2.1) * 0.18)).setFlipX(Math.sin(t / 520 + i) > 0).setDepth(9001);
    }

    // shadows of small clouds drifting over the island in daylight
    for (let i = 0; i < this.clouds.length; i++) {
      const s = this.clouds[i];
      s.setVisible(outside && extras && night < 0.7).setAlpha(0.16 * (1 - night));
      if (!s.visible) continue;
      s.x += dt * (5 + i * 1.6);
      // keep them around whoever is looking: one that has drifted past comes back from the other side
      if (s.x > view.right + 40 || s.x < view.x - 700 || s.y > view.bottom + 60 || s.y < view.y - 190)
        s.setPosition(s.x === -9999 ? view.x + hash2(i, 1, 910) * view.width - 80 : view.x - 240 - Math.random() * 160, view.y + (i / 3 + Math.random() / 3) * view.height - 40);
    }

    // a few birds cross the sky now and then
    if (t > this.flightAt + 9000) { this.flightAt = t + 6000 + Math.random() * 14000; }
    const flying = outside && extras && night < 0.35 && t >= this.flightAt;
    if (flying && t - this.flightAt < delta + 1) this.flight = { y: view.y + view.height * (0.12 + Math.random() * 0.45), dir: Math.random() > 0.5 ? 1 : -1 };
    this.birds.forEach((bird, i) => {
      const age = (t - this.flightAt) / 1000, along = age * 62 - i * 17 - 10;
      const x = this.flight.dir > 0 ? view.x + along : view.right - along;
      const y = this.flight.y + i * 7 + Math.sin(age * 3 + i) * 3;
      const frame = Math.floor(t / 140 + i) % 2 ? "bird1" : "bird0";
      bird.s.setVisible(flying).setPosition(Math.round(x), Math.round(y)).setFrame(frame).setFlipX(this.flight.dir < 0);
      bird.shadow.setVisible(flying).setPosition(Math.round(x + 10), Math.round(y + 34)).setFrame(frame).setFlipX(this.flight.dir < 0);
    });

    for (const m of this.moths) {
      const near = outside && extras && night > 0.6 && m.x > view.x && m.x < view.right && m.y > view.y && m.y < view.bottom;
      m.s.setVisible(near);
      if (!near) continue;
      m.p += dt;
      m.s.setPosition(Math.round(m.x + Math.sin(m.p * 3.1) * 7 + Math.sin(m.p * 7) * 2), Math.round(m.y + Math.cos(m.p * 2.3) * 5));
    }

    // a fish jumps where you can see it
    if (outside && t > this.jumpAt + 1500) {
      this.jumpAt = t + 3000 + Math.random() * 6000;
      const seen = this.water.filter((w) => w.x > view.x && w.x < view.right - TILE && w.y > view.y + 10 && w.y < view.bottom - TILE);
      this.jumpFrom = seen.length ? seen[(Math.random() * seen.length) | 0] : { x: -99, y: -99 };
    }
    const j = (t - this.jumpAt) / 700, here = outside && this.jumpFrom.x >= 0;
    this.fish.setVisible(here && j >= 0 && j < 1 && !calm);
    if (this.fish.visible) this.fish.setPosition(Math.round(this.jumpFrom.x + 3 + j * 12), Math.round(this.jumpFrom.y + 9 - Math.sin(j * Math.PI) * 12)).setRotation(j < 0.5 ? -0.5 : 0.5);
    this.ring.setVisible(here && j >= 0.9 && j < 2 && !calm);
    if (this.ring.visible) this.ring.setPosition(this.jumpFrom.x + 15, this.jumpFrom.y + 10).setScale(j < 1.4 ? 1 : 1.6).setAlpha(2 - j);
  }

  /** Extras are the first thing to go when a device cannot keep up. */
  private watchFrames() {
    if (this.t - this.liteAt > 2000) { this.liteAt = this.t; this.chosenLite = readLite(); }
    if (this.lite || this.t - this.lastCheck < 3000) return;
    this.lastCheck = this.t;
    if (this.t < 8000 || document.visibilityState !== "visible") return;
    this.slow = this.scene.game.loop.actualFps < 42 ? this.slow + 1 : 0;
    if (this.slow >= 2) this.lite = true;
  }
}
