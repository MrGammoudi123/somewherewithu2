/**
 * Adds M012 to the running world from outside: a few layers, drawn after the world scene's own
 * update. Nothing in the scene is edited; if anything here throws, this layer switches itself off.
 */
import type Phaser from "phaser";
import type { Avatar } from "@/game/avatar";
import type { GameBridge } from "@/game/bridge";
import { HORIZON } from "@/game/interiors";
import { ROOMS, roomAt } from "@/game/rooms";
import { audio } from "@/game/audio";
import { getPrefs } from "@/lib/prefs";
import { drawBed, drawBird, drawButterfly, drawCup, drawDesk, drawFlower, drawNote, drawPizzaBox, drawSun, drawThanks, FLOWER_FRAMES, paintDawn } from "./art";
import { m012 } from "./link";
import { attachM014 } from "@/m014/stage";
import { stages } from "./registry";
import { DESK, FLOWER, FLOWER_MS, FLOWER_NEAR, HOME_TABLE, mate, sharedStudyPhase, studying, SUNRISE_MS } from "./state";

type World = Phaser.Scene & { me: Avatar; partner?: Avatar };
type Img = Phaser.GameObjects.Image;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const bez = (a: number, b: number, c: number, d: number, t: number) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };

export type Scene012 = {
  nearFlower: boolean; mateNearFlower: boolean;
  /** A moment is playing on this screen. */
  moment: "none" | "shared" | "solo";
  /** 0 … 1 while the sunrise memory plays. */
  dawn: number | null;
};

export class M012Stage {
  view: Scene012 = { nearFlower: false, mateNearFlower: false, moment: "none", dawn: null };
  private flower: Img; private fly: Img; private glow: Img; private grass: Img[] = []; private pollen: Img[] = [];
  private table: Img[] = []; private steam: Img[] = []; private desk: Img; private lamp: Img; private windows: Img[] = [];
  private dawnSky: Img; private sun: Img; private birds: Img[] = []; private gleam: Phaser.GameObjects.Graphics;
  private open = 0; private flyAt = { x: FLOWER.x + 30, y: FLOWER.y - 26 };
  private solo = 0; private skipped = 0;
  private dawnStart: number | null = null; private dawnSkipped: number | null = null;
  private cam: { zoom: number; x: number; y: number; at: number } | null = null;
  private drawn = { desk: -1 };
  private hideTalk = 0;

  constructor(private game: Phaser.Game, private scene: World, private b: GameBridge) {
    const tex = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
      if (scene.textures.exists(key)) return;
      const t = scene.textures.createCanvas(key, w, h)!;
      draw(t.context); t.refresh(); t.setFilter(1 /* NEAREST */);
    };
    for (let i = 0; i < FLOWER_FRAMES; i++) tex(`m12-flower-${i}`, 22, 26, (c) => drawFlower(c, i));
    for (let i = 0; i < 4; i++) tex(`m12-fly-${i}`, 13, 11, (c) => drawButterfly(c, i));
    tex("m12-bed", 48, 22, drawBed); tex("m12-coffee", 9, 7, drawCup); tex("m12-pizza", 14, 6, drawPizzaBox); tex("m12-note", 9, 7, drawNote); tex("m12-thanks", 5, 6, drawThanks);
    for (let i = 0; i < 4; i++) tex(`m12-desk-${i}`, 40, 24, (c) => drawDesk(c, i));
    tex("m12-blade", 3, 7, (c) => { c.fillStyle = "#4a9b68"; c.fillRect(1, 1, 1, 6); c.fillRect(0, 3, 1, 3); c.fillStyle = "#7cc489"; c.fillRect(1, 0, 1, 2); c.fillRect(2, 4, 1, 2); });
    tex("m12-sun", 48, 48, drawSun); tex("m12-bird-0", 7, 4, (c) => drawBird(c, true)); tex("m12-bird-1", 7, 4, (c) => drawBird(c, false));
    const night = scene.textures.get("room-vista").getSourceImage() as HTMLCanvasElement;
    if (!scene.textures.exists("m12-dawn")) { scene.textures.addCanvas("m12-dawn", paintDawn(night, HORIZON)); scene.textures.get("m12-dawn").setFilter(1); }

    const v = ROOMS.vista;
    scene.add.image(FLOWER.x, FLOWER.y + 3, "m12-bed").setDepth(-5);
    for (let i = 0; i < 9; i++) this.grass.push(scene.add.image(FLOWER.x - 22 + i * 5.4, FLOWER.y + 6 + (i % 3) * 3, "m12-blade").setOrigin(0.5, 1).setDepth(FLOWER.y + 6 + (i % 3) * 3));
    this.flower = scene.add.image(FLOWER.x, FLOWER.y + 4, "m12-flower-0").setOrigin(0.5, 1).setDepth(FLOWER.y);
    this.fly = scene.add.image(this.flyAt.x, this.flyAt.y, "m12-fly-0").setDepth(9300);
    this.glow = scene.add.image(FLOWER.x, FLOWER.y - 10, "halo").setBlendMode(1 /* ADD */).setDepth(9001).setAlpha(0);
    for (let i = 0; i < 6; i++) this.pollen.push(scene.add.image(FLOWER.x, FLOWER.y, "dot").setScale(0.5).setTint(0xfff0a8).setDepth(9250));
    for (let i = 0; i < 4; i++) this.table.push(scene.add.image(HOME_TABLE.x + [-18, 18, -9, 10][i], HOME_TABLE.y - (i > 1 ? 4 : 0), "m12-coffee").setOrigin(0.5, 1).setDepth(158).setVisible(false));
    for (let i = 0; i < 4; i++) this.steam.push(scene.add.image(0, 0, "puff").setDepth(159).setScale(0.4).setVisible(false));
    this.desk = scene.add.image(DESK.x, DESK.y, "m12-desk-0").setDepth(197);
    this.lamp = scene.add.image(DESK.x, DESK.y - 6, "halo").setBlendMode(1).setDepth(9001).setAlpha(0.5);
    for (const x of [736, 784]) this.windows.push(scene.add.image(x, 138, "halo").setBlendMode(1).setDepth(9002).setAlpha(0));
    this.dawnSky = scene.add.image(v.x, v.y, "m12-dawn").setOrigin(0).setDepth(-5).setAlpha(0);
    this.sun = scene.add.image(v.x + 120, HORIZON + 24, "m12-sun").setDepth(-4.8).setVisible(false);
    for (let i = 0; i < 5; i++) this.birds.push(scene.add.image(0, 0, "m12-bird-0").setDepth(-4.5).setVisible(false));
    this.gleam = scene.add.graphics().setDepth(-4.6);
  }

  private get state() { return m012.get(this.b); }

  /** Quiet study: stop drawing altogether. Sync and chat run outside the game loop and carry on. */
  rest(on: boolean) { if (on) this.game.loop.sleep(); else this.game.loop.wake(); }

  /** A moment alone: nothing is sent, nobody is pretended to be there. */
  playSolo() { this.solo = performance.now(); }
  skip() { this.skipped = this.state?.flower?.id ?? 0; this.solo = 0; this.releaseCamera(); }
  /** A replay on this screen only; the shared start time comes from the server. */
  playDawn(at = this.b.now()) { this.dawnStart = at; this.dawnSkipped = null; }
  stopDawn() { this.dawnSkipped = this.state?.sunrise.start ?? null; this.dawnStart = null; }

  /** The game canvas only, with speech bubbles taken off first: chat never ends up in a picture. */
  capture(): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      this.hideTalk = 1;
      const limit = setTimeout(() => { this.hideTalk = 0; resolve(null); }, 4000);
      this.scene.events.once("postupdate", () => {
        this.game.renderer.snapshot((img) => {
          clearTimeout(limit); this.hideTalk = 0;
          resolve(img instanceof HTMLImageElement ? img : null);
        });
      });
    });
  }

  update(time: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000, b = this.b, now = b.now(), s = this.state, calm = getPrefs().calm;
    const me = this.scene.me, p = b.partner, role = b.me.role;
    if (this.hideTalk) for (const a of [me, this.scene.partner]) a?.bubble?.setVisible(false);
    const room = roomAt(me)?.id ?? null;
    this.updateFlower(time, dt, now, room, calm, role, p);
    this.updateHome(time, room, now);
    this.updateDawn(time, now, room, calm);
  }

  private updateFlower(time: number, dt: number, now: number, room: string | null, calm: boolean, role: "host" | "guest", p: GameBridge["partner"]) {
    const me = this.scene.me, s = this.state;
    const dist = (q: { x: number; y: number }) => Math.hypot(q.x - FLOWER.x, q.y - FLOWER.y);
    const near = !room && dist(me) <= FLOWER_NEAR, mateNear = !!p?.online && !roomAt(p) && dist(p) <= FLOWER_NEAR;
    this.view.nearFlower = near; this.view.mateNearFlower = mateNear;
    const maram = role === "guest" ? (near ? me : null) : mateNear ? p : null;
    const iheb = role === "host" ? (near ? me : null) : mateNear ? p : null;

    const f = s?.flower, t = f && f.id !== this.skipped ? now - f.at : -1;
    // A partner who leaves ends the shared moment: the butterfly simply goes home.
    const shared = t >= 0 && t < FLOWER_MS && near && !!p?.online && dist(p) <= FLOWER_NEAR + 24;
    const soloT = this.solo ? performance.now() - this.solo : -1;
    const solo = soloT >= 0 && soloT < 9000 && near;
    if (this.solo && !solo) this.solo = 0;
    this.view.moment = shared ? "shared" : solo ? "solo" : "none";

    const opening = !!maram || shared || (solo && role === "guest") || (near && mateNear);
    this.open += ((opening ? 1 : 0) - this.open) * Math.min(1, dt * 2.2);
    this.flower.setVisible(!room).setTexture(`m12-flower-${Math.round(this.open * (FLOWER_FRAMES - 1))}`);
    this.flower.x = FLOWER.x + (calm ? 0 : Math.round(Math.sin(time / 900) * 0.6));

    // Where the butterfly wants to be. It always flies there; it is never placed there.
    const bloom = { x: FLOWER.x, y: FLOWER.y - 20 };
    let goal = { x: FLOWER.x + 34 + Math.sin(time / 1700) * 10, y: FLOWER.y - 26 + Math.sin(time / 1100) * 6 }, landed = false;
    const hover = { x: Math.sin(time / 420) * 3, y: Math.sin(time / 310) * 2 };
    if (shared) {
      // take off, a wide curve, a pause in the air, an easy landing, rest, then away
      if (t < 4200) { const k = smooth(t / 4200); goal = { x: bez(FLOWER.x + 44, FLOWER.x + 62, FLOWER.x - 58, FLOWER.x - 16, k), y: bez(FLOWER.y - 16, FLOWER.y - 78, FLOWER.y - 66, FLOWER.y - 36, k) }; }
      else if (t < 5600) goal = { x: FLOWER.x - 16 + hover.x, y: FLOWER.y - 36 + hover.y };
      else if (t < 7600) { const k = smooth((t - 5600) / 2000); goal = { x: bez(FLOWER.x - 16, FLOWER.x - 14, bloom.x - 2, bloom.x, k), y: bez(FLOWER.y - 36, FLOWER.y - 42, bloom.y - 10, bloom.y, k) }; }
      else if (t < 13_600) { goal = bloom; landed = t > 8100; }
      else goal = { x: FLOWER.x + 26, y: FLOWER.y - 46 };
    } else if (solo) {
      const k = (soloT / 9000) * Math.PI * 2;
      goal = { x: FLOWER.x + Math.cos(k) * 26, y: FLOWER.y - 30 + Math.sin(k * 2) * 8 };
    } else if (near && mateNear) { goal = bloom; landed = Math.hypot(this.flyAt.x - bloom.x, this.flyAt.y - bloom.y) < 1.5; }
    else if (iheb) goal = { x: iheb.x + (iheb.x < FLOWER.x ? 11 : -11) + hover.x, y: iheb.y - 24 + hover.y };

    const k = 1 - Math.exp(-dt * (shared ? 5 : 2.4)), step = 70 * dt;
    let dx = (goal.x - this.flyAt.x) * k, dy = (goal.y - this.flyAt.y) * k;
    const len = Math.hypot(dx, dy);
    if (len > step) { dx *= step / len; dy *= step / len; }
    this.flyAt.x += dx; this.flyAt.y += dy;
    const beat = landed ? [0, 0, 1, 2, 2, 1, 0, 0, 1][Math.floor(time / 240) % 9] : [0, 1, 2, 1][Math.floor(time / (calm ? 210 : 85)) % 4];
    const bob = landed || calm ? 0 : Math.sin(time / 130) * 1.4;
    this.fly.setVisible(!room).setTexture(`m12-fly-${beat}`).setPosition(Math.round(this.flyAt.x), Math.round(this.flyAt.y + bob)).setDepth(landed ? FLOWER.y + 1 : 9300).setFlipX(dx < 0);

    this.grass.forEach((g, i) => g.setVisible(!room).setAngle(calm ? 0 : Math.sin(time / 700 + i * 0.8) * 7));
    const night = Math.max(0.12, this.open * 0.34);
    this.glow.setVisible(!room).setAlpha(night + (shared ? 0.14 : 0));
    this.pollen.forEach((q, i) => {
      const u = (time / 3400 + i / 6) % 1;
      q.setVisible(!room && !calm && this.open > 0.6).setAlpha(Math.sin(u * Math.PI) * 0.7).setPosition(FLOWER.x + Math.sin(i * 2.4 + u * 3) * (4 + u * 10), FLOWER.y - 14 - u * 20);
    });

    // Gentle camera emphasis, only for somebody standing still in the moment.
    if (shared && !calm && t < 13_000) {
      const cam = this.scene.cameras.main;
      if (!this.cam) {
        const zoom = cam.zoom, wide = this.scene.scale.width / (zoom + 1), tall = this.scene.scale.height / (zoom + 1);
        const spanX = Math.abs(me.x - (p?.x ?? me.x)), spanY = Math.abs(me.y - (p?.y ?? me.y));
        const next = wide > spanX + 90 && tall > spanY + 130 ? zoom + 1 : zoom;
        this.cam = { zoom, x: me.x, y: me.y, at: t };
        cam.stopFollow();
        cam.pan((FLOWER.x + me.x + (p?.x ?? me.x)) / 3, (FLOWER.y - 14 + me.y + (p?.y ?? me.y)) / 3, 1400, "Sine.easeInOut", true);
        if (next !== zoom) cam.zoomTo(next, 1400, "Sine.easeInOut", true);
      }
      if (Math.hypot(me.x - this.cam.x, me.y - this.cam.y) > 5) this.releaseCamera(), (this.skipped = f!.id);
    } else this.releaseCamera();
  }

  private releaseCamera() {
    const was = this.cam;
    if (!was) return;
    this.cam = null;
    const cam = this.scene.cameras.main;
    cam.panEffect.reset(); cam.zoomEffect.reset();
    // Walking into a room reframes the camera by itself; only the island zoom is ours to restore.
    if (!roomAt(this.scene.me)) cam.zoomTo(was.zoom, 700, "Sine.easeInOut", true);
    cam.startFollow(this.scene.me.sprite, true, 0.06, 0.06, 0, 10);
    this.scene.time.delayedCall(900, () => { if (!this.cam) cam.setLerp(0.12, 0.12); });
  }

  private updateHome(time: number, room: string | null, now: number) {
    const s = this.state, role = this.b.me.role;
    const waiting = (s?.gifts ?? []).filter((g) => g.collected === null);
    const thanks = (s?.gifts ?? []).find((g) => g.from === role && g.thanked !== null);
    this.table.forEach((img, i) => {
      const g = waiting[waiting.length - 1 - i];
      const key = g ? `m12-${g.kind}` : i === 3 && thanks ? "m12-thanks" : null;
      img.setVisible(room === "home-in" && !!key);
      if (key) img.setTexture(key).setOrigin(0.5, 1);
    });
    this.steam.forEach((puff, i) => {
      const g = waiting[waiting.length - 1 - i], on = room === "home-in" && g?.kind === "coffee" && !getPrefs().calm;
      const u = (time / 2200 + i * 0.3) % 1;
      puff.setVisible(!!on).setPosition(this.table[i].x + Math.sin(u * 6) * 1.5, HOME_TABLE.y - 8 - u * 11).setAlpha(Math.sin(u * Math.PI) * 0.55);
    });
    // Warm windows: something is waiting for you, or the other one has just come home.
    const mine = waiting.some((g) => g.from !== role), homeNow = now - (s?.arrived[mate(role)] ?? 0) < 90_000;
    this.windows.forEach((w) => w.setVisible(!room).setAlpha(!room && (mine || homeNow) ? 0.55 + Math.sin(time / 900) * 0.08 : 0));
    const busy = !!s && (sharedStudyPhase(s.sharedStudy, now) || studying(s.study.host, now) || studying(s.study.guest, now));
    const page = busy && !getPrefs().calm ? Math.floor(time / 650) % 4 : 0;
    if (page !== this.drawn.desk) { this.drawn.desk = page; this.desk.setTexture(`m12-desk-${page}`); if (busy && room === "gallery" && page === 1 && Math.floor(time / 2600) % 3 === 0) audio.play("page"); }
    this.desk.setVisible(room === "gallery");
    this.lamp.setVisible(room === "gallery").setAlpha(busy ? 0.75 : 0.35);
  }

  private updateDawn(time: number, now: number, room: string | null, calm: boolean) {
    const shared = this.state?.sunrise.start ?? null;
    // A shared start that is still running is picked up, also after a refresh.
    if (shared !== null && shared !== this.dawnSkipped && this.dawnStart !== shared && now >= shared - 2000 && now < shared + SUNRISE_MS && room === "vista") this.dawnStart = shared;
    let t = this.dawnStart === null ? -1 : now - this.dawnStart;
    if (this.dawnStart !== null && (t > SUNRISE_MS || room !== "vista")) { this.dawnStart = null; t = -1; }
    const on = t >= 0;
    this.view.dawn = on ? t / SUNRISE_MS : null;
    this.gleam.clear();
    if (!on) {
      if (this.sun.visible) { this.sun.setVisible(false); this.dawnSky.setAlpha(0); for (const b of this.birds) b.setVisible(false); }
      return;
    }
    const v = ROOMS.vista;
    // Night gives way, morning holds, then it returns to whatever the real hour is.
    const light = smooth((t - 1500) / 20_000) * (1 - smooth((t - (SUNRISE_MS - 5000)) / 5000));
    this.dawnSky.setAlpha(light);
    const rise = smooth((t - 8000) / 22_000), sunY = HORIZON + 24 - rise * 52, shown = Math.max(0, Math.min(48, HORIZON - (sunY - 24)));
    this.sun.setVisible(shown > 0).setPosition(v.x + 130, sunY).setCrop(0, 0, 48, shown).setAlpha(Math.min(1, light * 1.4));
    for (let i = 0; i < 26; i++) {
      const y = HORIZON + 3 + i * 3.4, w = 5 + ((i * 7) % 11) + i * 0.5, sway = calm ? 0 : Math.sin(time / 520 + i * 1.7) * (2 + i * 0.25);
      if (y < 376) this.gleam.fillStyle(0xfff0c4, rise * light * (0.85 - i * 0.022)).fillRect(Math.round(v.x + 130 - w / 2 + sway), Math.round(y), Math.round(w), 1);
    }
    for (let i = 0; i < 40; i++) {
      const x = v.x + ((i * 83 + (calm ? 0 : time / 90)) % v.w), y = HORIZON + 8 + ((i * 37) % 110);
      this.gleam.fillStyle(0xffffff, light * 0.3).fillRect(Math.round(x), y, 4 + (i % 3) * 2, 1);
    }
    this.birds.forEach((bird, i) => {
      const u = (t - 16_000 - i * 700) / 14_000;
      bird.setVisible(u > 0 && u < 1 && light > 0.4).setTexture(`m12-bird-${Math.floor(time / 220 + i) % 2}`).setPosition(v.x + 40 + u * (v.w - 80), 268 - i * 9 - Math.sin(u * 5 + i) * 8);
    });
    const warm = Math.round(light * 70);
    for (const a of [this.scene.me, this.scene.partner]) a?.tint((Math.min(255, 0xb9 + warm) << 16) | (Math.min(255, 0xbd + warm * 0.7) << 8) | Math.max(0xc8, 0xf2 - warm * 0.6));
  }
}

export function attachM012(game: Phaser.Game, bridge: GameBridge) {
  let scene: World | null = null, stage: M012Stage | null = null;
  const after = (time: number, delta: number) => {
    try { stage?.update(time, delta); } catch (e) { console.warn("[m012] switched off", e); unhook(); }
  };
  const unhook = () => { scene?.events.off("postupdate", after); stages.delete(bridge); };
  const start = () => {
    const world = game.scene.getScene("world") as World | null;
    if (!world?.sys.isActive() || !world.me) return;
    game.events.off("step", start);
    scene = world;
    attachM014(world, bridge); // its own guard: neither layer can stop the other
    try {
      stage = new M012Stage(game, world, bridge);
      stages.set(bridge, stage);
      world.events.on("postupdate", after);
    } catch (e) {
      console.warn("[m012] not attached", e);
    }
  };
  game.events.on("step", start);
  game.events.once("destroy", () => { game.events.off("step", start); unhook(); });
}
