/**
 * M018 living world. Purely visual: it reads the scene and the shared clock, never moves a player,
 * never writes anything. Anything both people can see is derived from server time, so their screens
 * agree without network traffic.
 */
import Phaser from "phaser";
import { graphics } from "@/m010/island/lite";
import { audio } from "@/game/audio";
import type { Avatar } from "@/game/avatar";
import type { Dir, GameBridge } from "@/game/bridge";
import { FRAME } from "@/game/character";
import { hash2, MAP_W, TILE } from "@/game/map";
import { route, clearStep } from "./trail";
import { nearestFree, type Point, islandMap, ROOMS, type Room } from "@/game/rooms";
import { getPrefs } from "@/lib/prefs";
import { paintCard, paintGround, paintThings } from "./art";
import { m018 } from "./link";
import { Shelter, share } from "./shelter";
import { Ambient } from "./sound";
import type { State } from "./state";
import { isWet, weatherAt, type Weather } from "./weather";

type Img = Phaser.GameObjects.Image;
/** The few private fields of the world scene this layer reads. */
export type World = Phaser.Scene & {
  me: Avatar;
  partner?: Avatar;
  room: Room | null;
  acting: unknown;
  night: number;
  butterflies?: { s: Img; p: number; ox: number; oy: number }[];
  fireflies?: { s: Img }[];
  burst(x: number, y: number, key: string, n: number): void;
};

type Bird = { s: Img; hx: number; hy: number; gone: number; vx: number; ph: number };
type Drop = { s: Img; land: number; v: number };
const FLOCKS = [
  [372, 446],
  [590, 318],
  [420, 534],
  [196, 196],
  [716, 204],
  [636, 388],
  [430, 118],
];
const CAT_PATH = [
  [430, 352],
  [428, 462],
  [524, 464],
  [534, 354],
  [480, 340],
];

export class LivingWorld {
  private owned = new Set<Phaser.GameObjects.GameObject>();
  private restoreLight: (() => void) | null = null;
  private own<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.owned.add(o);
    o.once("destroy", () => this.owned.delete(o));
    return o;
  }
  private island: Img[] = [];
  private tufts: { s: Img; x: number; y: number; bent: number }[] = [];
  private clouds: Img[] = [];
  private mists: Img[] = [];
  private birds: Bird[] = [];
  private wakes: Img[] = [];
  private pools: Img[] = [];
  private retreat = [0, 0];
  private alarm = [0, 0];
  private followUntil = 0;
  private planAt = 0;
  private path: Point[] = [];
  private drying = 0;
  private ducks: Img[] = [];
  private rabbits: Img[] = [];
  private cat: Img;
  private fish: Img;
  private fishAt = 0;
  private drops: Drop[] = [];
  private leaves: Img[] = [];
  private tint: Phaser.GameObjects.Rectangle;
  private brolly: Record<"me" | "mate" | "both", Shelter>;
  private sharing = false;
  private picnic: { blanket: Img; basket: Img; food: Record<"host" | "guest", Img> };
  private picnicSeen: number | null = null;
  private cards: Img[] = [];
  private cardKey = "";
  private motes: { s: Img; x: number; y: number; ph: number; room: string }[] = [];
  private panes: { s: Img; x: number; y: number; ph: number; room: string }[] = [];
  private bulbs: Img[] = [];
  private steam = 0;
  private still = 0;
  private zs = 0;
  private stepAt = 0;
  private last = { x: 0, y: 0 };
  private previousTick = 0;
  private lastPicnic: State["picnic"] = null;
  private packingAt = 0;
  private fps = 60;
  private hud = 0;
  readonly sound = new Ambient();
  private seated = false;
  private sheltered = false;
  private surface = () => {
    const { me, room } = this.w;
    const tile = islandMap().ground[Math.floor(me.y / TILE)]?.[Math.floor(me.x / TILE)];
    return this.sound.effect(
      room
        ? "wood"
        : this.sheltered || this.drying > 0.25
          ? "water"
          : tile === "wood" || tile === "bridge"
            ? "wood"
            : tile === "path"
              ? "stone"
              : tile === "sand"
                ? "sand"
                : "grass",
    );
  };
  /** For tests and the HUD. */
  weather: { kind: Weather; strength: number } = { kind: "clear", strength: 1 };
  forced: Weather | null = null;

  constructor(
    private w: World,
    private b: GameBridge,
  ) {
    // Keep the approved amber light pool, but restore the original when M018 is suspended.
    const pool = (w as unknown as { lightmap?: { pools?: { warm?: HTMLCanvasElement } } }).lightmap?.pools?.warm?.getContext("2d");
    if (pool) {
      const original = pool.getImageData(0, 0, 64, 64);
      this.restoreLight = () => pool.putImageData(original, 0, 0);
      pool.save();
      pool.globalCompositeOperation = "source-in";
      pool.fillStyle = "rgb(255,164,116)";
      pool.fillRect(0, 0, 64, 64);
      pool.restore();
    }
    audio.surfaceStep = this.surface;
    paintGround(w);
    paintThings(w);
    const add = (key: string, x = 0, y = 0, depth = 0) => this.own(w.add.image(x, y, key).setDepth(depth).setVisible(false));
    const isle = (o: Img) => {
      this.island.push(o);
      return o;
    };
    isle(add("m18-ground", 0, 0, -8.5).setOrigin(0));

    const map = islandMap();
    for (let ty = 2; ty < 35; ty++)
      for (let tx = 1; tx < MAP_W - 1; tx++) {
        const k = map.ground[ty][tx];
        if (map.solid[ty][tx] || (k !== "grass" && k !== "flowers" && k !== "hill") || hash2(tx, ty, 1201) > 0.13) continue;
        const x = tx * TILE + 4 + hash2(tx, ty, 1202) * 8,
          y = ty * TILE + 8 + hash2(tx, ty, 1203) * 7;
        this.tufts.push({ s: add("m18-tuft0", x, y, y).setOrigin(0.5, 1), x, y, bent: 0 });
      }
    for (let i = 0; i < 5; i++) this.clouds.push(add("m18-cloud", 0, 0, 8900).setAlpha(0.13));
    for (let i = 0; i < 12; i++) this.mists.push(add("m18-mist", 0, 0, 8960));
    for (const [fx, fy] of FLOCKS)
      for (let i = 0; i < 3; i++) {
        const hx = fx + (i - 1) * 13 + hash2(fx, i, 5) * 6,
          hy = fy + hash2(fy, i, 6) * 14;
        this.birds.push({
          s: add("m18-bird0", hx, hy, hy).setOrigin(0.5, 1),
          hx,
          hy,
          gone: 0,
          vx: i < 1 ? -1 : 1,
          ph: hash2(fx + i, fy, 7) * 9,
        });
      }
    for (let i = 0; i < 5; i++) this.ducks.push(add("m18-duck0", 0, 0, -8.2));
    for (const [x, y] of [
      [392, 150],
      [566, 116],
    ])
      this.rabbits.push(add("m18-rabbit0", x, y, y).setOrigin(0.5, 1));
    for (let i = 0; i < 5; i++) this.wakes.push(add("m18-ripple", 0, 0, -8.25));
    for (let i = 0; i < 32; i++) {
      const x = 30 + hash2(i, 23) * 880,
        y = 100 + hash2(i, 24) * 455;
      if (!map.solid[Math.floor(y / TILE)][Math.floor(x / TILE)])
        this.pools.push(add("m18-ripple", x, y, -8.4).setScale(1 + (i % 3), 0.8));
    }
    this.cat = add("m18-cat2", CAT_PATH[0][0], CAT_PATH[0][1], CAT_PATH[0][1]).setOrigin(0.5, 1);
    const spawn = nearestFree(this.cat);
    this.cat.setPosition(spawn.x, spawn.y);
    this.fish = add("m18-fish", 0, 0, -8.1);

    for (let i = 0; i < 130; i++) this.drops.push({ s: add("m18-drop", 0, 0, 9100), land: -1, v: 170 + (i % 5) * 18 });
    for (let i = 0; i < 16; i++) this.leaves.push(add("m18-leaf", 0, 0, 9050));
    this.tint = this.own(
      w.add.rectangle(0, 0, 10, 10, 0x6c7fb5).setOrigin(0).setDepth(8950).setBlendMode(Phaser.BlendModes.MULTIPLY).setVisible(false),
    );
    const rig = (key: string) => new Shelter(add(key).setOrigin(0.5, 1), this.own(w.add.graphics()), this.own(w.add.graphics()));
    this.brolly = { me: rig("m18-brolly"), mate: rig("m18-brolly"), both: rig("m18-brolly2") };
    this.picnic = {
      blanket: add("m18-blanket", 0, 0, -6),
      basket: add("m18-basket", 0, 0, 0).setOrigin(0.5, 1),
      food: { host: add("m18-food-cake", 0, 0, -5.9), guest: add("m18-food-dates", 0, 0, -5.9) },
    };

    // Rooms: dust in warm light, rain on the windows, string bulbs in the café.
    for (const [id, l, t, rw, rh, n] of [
      ["cinema-in", 70, 50, 180, 130, 26],
      ["home-in", 180, 50, 80, 90, 10],
      ["cafe-in", 60, 50, 200, 100, 12],
      ["gallery", 40, 70, 250, 120, 20],
    ] as const) {
      const r = ROOMS[id];
      for (let i = 0; i < n; i++)
        this.motes.push({
          s: add("m18-mote", 0, 0, 8990),
          x: r.x + l + hash2(i, rw, 31) * rw,
          y: r.y + t + hash2(i, rh, 32) * rh,
          ph: i,
          room: id,
        });
    }
    for (const [id, x, y, pw, ph] of [
      ["home-in", 189, 10, 14, 26],
      ["home-in", 228, 10, 14, 26],
      ["cafe-in", 41, 12, 34, 22],
    ] as const)
      for (let i = 0; i < 6; i++)
        this.panes.push({
          s: add("m18-drop", 0, 0, -6.4).setAlpha(0.8),
          x: ROOMS[id].x + x + hash2(i, x, 41) * pw,
          y: ROOMS[id].y + y,
          ph: ph,
          room: id,
        });
    for (let i = 0; i < 17; i++)
      this.bulbs.push(
        add("dot", ROOMS["cafe-in"].x + 22 + i * 16.3, 5 + Math.round(Math.sin(((i % 4) / 3) * Math.PI) * 4), -6.3).setTint(
          [0xffe27a, 0xffb86a, 0xfff2c0][i % 3],
        ),
      );
  }

  private shared(): State | null {
    return m018.get(this.b);
  }

  update(time: number, delta: number) {
    // Phaser smooths long frames back to 16 ms. Use elapsed render time for
    // particle budgets and cap catch-up on tab restore.
    const elapsed = this.previousTick ? Math.max(1, time - this.previousTick) : delta;
    this.previousTick = time;
    delta = Math.min(80, elapsed);
    const w = this.w,
      room = w.room,
      dt = delta / 1000,
      now = this.b.serverNow();
    const calm = getPrefs().calm,
      quality = graphics();
    this.fps += (1000 / Math.max(1, elapsed) - this.fps) * 0.06;
    // Automatic: a phone that struggles gets fewer particles, never a different world.
    const density = (quality === "Low" ? 0.3 : quality === "Balanced" ? 0.75 : 1) * (this.fps < 38 ? 0.55 : 1);
    const view = w.cameras.main.worldView,
      night = w.night;
    const seen = (x: number, y: number, m = 40) => x > view.left - m && x < view.right + m && y > view.top - m && y < view.bottom + m;
    const climate = this.forced
      ? { kind: this.forced, strength: 1, heavy: Number(this.forced === "rain"), drying: 0 }
      : weatherAt(now, this.b.manualEventAt);
    this.weather = climate;
    this.drying = climate.drying;
    // The letter always has a clear sky. (The celebration flags stay on for good, so they are not used.)
    if (this.b.finaleOpen) this.weather = { kind: "clear", strength: 1 };
    const { kind, strength } = this.weather,
      out = !room,
      wet = isWet(kind),
      windy = kind === "breeze" || kind === "rain";
    const me = w.me,
      mate = w.partner?.sprite.visible ? w.partner : undefined;

    const moisture = wet ? strength : this.drying;
    for (const pool of this.pools) {
      const v = out && moisture > 0 && seen(pool.x, pool.y);
      pool.setVisible(v);
      if (v) pool.setAlpha(moisture * (Math.hypot(me.x - pool.x, me.y - pool.y) < 10 ? 0.85 : 0.4));
    }
    if (out) {
      for (const m of w.butterflies ?? []) {
        if (!m.s.visible) continue;
        m.s.alpha = 1 - moisture;
        if (windy) m.s.x += Math.sin(now / 870) * 4;
        // Rest the first pair among the garden flowers.
        const pause = calm ? 0 : Math.max(0, Math.min(1, Math.sin(now / 4300 + m.p * 0.03) * 5 - 3));
        if (m.ox < 280 && m.oy < 150) {
          m.s.x += (240 + (m.ox - 180) * 0.3 - m.s.x) * pause;
          m.s.y += (108 - m.s.y) * pause;
        }
      }
      for (const m of w.fireflies ?? []) if (m.s.visible) m.s.alpha *= 1 - moisture * 0.9;
    }
    for (const o of this.island) o.setVisible(out);

    /* grass: sways with the wind and gives way underfoot */
    for (const t of this.tufts) {
      const v = out && seen(t.x, t.y, 16);
      t.s.setVisible(v);
      if (!v) continue;
      if (Math.abs(me.x - t.x) < 8 && Math.abs(me.y - t.y) < 5) t.bent = time + 600;
      else if (mate && Math.abs(mate.x - t.x) < 8 && Math.abs(mate.y - t.y) < 5) t.bent = time + 600;
      const gust = !calm && Math.sin(now / (windy ? 330 : 900) - t.x / 46 - t.y / 90) > (windy ? 0.25 : 0.8);
      t.s.setTexture(t.bent > time ? "m18-tuft2" : gust ? "m18-tuft1" : "m18-tuft0");
    }

    /* cloud shadows drift over the island */
    this.clouds.forEach((c, i) => {
      const x = ((now / 125 + i * 293) % 1300) - 170,
        y = 60 + ((i * 167) % 560);
      c.setVisible(out && !calm && quality !== "Low" && night < 0.5 && seen(x, y, 120))
        .setPosition(Math.round(x), y)
        .setAlpha((0.1 + (wet || kind === "clouds" ? 0.15 * strength : 0)) * (1 - night));
    });

    /* sky tint for wet or misty weather */
    const dim = out ? (wet ? 0.25 + 0.18 * climate.heavy : kind === "clouds" ? 0.13 : kind === "mist" ? 0.18 : 0) * strength : 0;
    this.tint
      .setVisible(dim > 0.01)
      .setPosition(view.x - 8, view.y - 8)
      .setSize(view.width + 16, view.height + 16)
      .setAlpha(dim);

    this.mists.forEach((m, i) => {
      const on = out && kind === "mist" && i < 12 * density;
      m.setVisible(on);
      if (on)
        m.setPosition(view.left + ((i * 97 + now / 90) % (view.width + 140)) - 70, view.top + ((i * 71) % view.height)).setAlpha(
          0.2 * strength * (0.7 + 0.3 * Math.sin(time / 1400 + i)),
        );
    });

    /* rain: drops land, then splash or ripple on water */
    const count = out && wet && !calm ? Math.round((55 + 75 * climate.heavy) * density * strength) : 0;
    this.drops.forEach((d, i) => {
      if (i >= count) {
        d.s.setVisible(false);
        d.land = -1;
        return;
      }
      if (d.land < 0 || !d.s.visible) {
        d.land = view.top + Math.random() * view.height;
        d.s
          .setScale(1)
          .setTexture("m18-drop")
          .setAlpha(0.75)
          .setVisible(true)
          .setPosition(view.left + Math.random() * (view.width + 30), d.land - 30 - Math.random() * 130);
      } else if (d.s.texture.key === "m18-drop") {
        d.s.y += d.v * dt;
        d.s.x -= d.v * dt * 0.22;
        const roofs = this.brolly;
        if (roofs.me.covers(d.s.x, d.s.y) || roofs.mate.covers(d.s.x, d.s.y) || roofs.both.covers(d.s.x, d.s.y)) {
          const hit = roofs.me.covers(d.s.x, d.s.y) ? roofs.me : roofs.mate.covers(d.s.x, d.s.y) ? roofs.mate : roofs.both;
          if (d.s.y < hit.rim + 3)
            d.s
              .setTexture("m18-splash")
              .setY(hit.rim - 9)
              .setAlpha(0.9);
          else {
            d.land = -1;
            d.s.setVisible(false);
          }
          return;
        }
        if (d.s.y >= d.land) {
          const water = islandMap().ground[Math.floor(d.s.y / TILE)]?.[Math.floor(d.s.x / TILE)] === "water";
          d.s.setTexture(water ? "m18-ripple" : "m18-splash").setScale(water ? 0.5 : 1);
        }
      } else {
        if (d.s.texture.key === "m18-ripple") d.s.setScale(d.s.scaleX + dt * 2);
        d.s.alpha -= dt * 3.2;
        if (d.s.alpha <= 0.05) {
          d.s.setScale(1);
          d.land = -1;
        }
      }
    });
    this.leaves.forEach((l, i) => {
      const on = out && !calm && windy && i < 16 * density;
      l.setVisible(on);
      if (on) {
        const x = view.right - ((now / (9 + (i % 3)) + i * 131) % (view.width + 60)) + 30,
          y = view.top + ((i * 53 + now / 40) % view.height) + Math.sin(now / 260 + i) * 6;
        l.setPosition(Math.round(x), Math.round(y)).setFlipY(Math.sin(now / 180 + i) > 0);
      }
    });

    /* birds: peck, then take off when somebody comes close */
    for (const bird of this.birds) {
      const near = Math.hypot(me.x - bird.hx, me.y - bird.hy) < 34 || (mate && Math.hypot(mate.x - bird.hx, mate.y - bird.hy) < 34);
      const flee = near || wet || night > 0.52;
      if (flee && !bird.gone) {
        bird.gone = time;
        if (out && near && seen(bird.hx, bird.hy)) this.sound.effect("wing", bird.hx - me.x, bird.hy - me.y);
      }
      const away = 5000 + bird.ph * 900;
      const age = bird.gone ? time - bird.gone : 0;
      if (age >= away && flee) bird.gone = time - away;
      const flight = calm ? 0 : Math.max(0, Math.min(1, age / 1300, 1 - (age - away) / 1600));
      if (age > away + 1600 && !flee) bird.gone = 0;
      const v = out && seen(bird.hx, bird.hy, 90) && flight < 1 && !(calm && flee);
      bird.s.setVisible(v);
      if (!v) continue;
      const hop = calm ? 0 : Math.max(0, Math.sin(now / 330 + bird.ph) * 12 - 10);
      bird.s
        .setPosition(bird.hx + bird.vx * flight * 61, bird.hy - hop - 48 * flight * flight)
        .setAlpha(1 - flight ** 3)
        .setDepth(flight ? 9060 : bird.hy)
        .setFlipX(flight ? (age > away ? bird.vx > 0 : bird.vx < 0) : Math.sin(now / 2900 + bird.ph) < 0)
        .setTexture("m18-bird" + (flight ? 2 + (Math.floor(time / 85) % 2) : Number(Math.sin(now / 340 + bird.ph * 3) > 0.55)));
    }

    /* ducks on the river and the garden pond */
    this.ducks.forEach((d, i) => {
      const pond = i >= 3;
      const span = pond ? 32 : [240, 150, 70][i],
        base = pond ? [108, 119][i - 3] : [70, 560, 846][i];
      const phase = (now / (pond ? 9000 : 26_000) + i * 0.37) % 2,
        k = 0.5 - 0.5 * Math.cos(phase * Math.PI);
      const x = base + k * span,
        y = (pond ? [84, 106][i - 3] : [596, 612, 590][i]) + Math.round(Math.sin(now / 1100 + i * 2));
      const wake = this.wakes[i],
        visible =
          out &&
          seen(x, y) &&
          [-7, 0, 7].every((dx) => islandMap().ground[Math.floor(y / TILE)]?.[Math.floor((x + dx) / TILE)] === "water");
      const near = Math.hypot(me.x - x, me.y - y) < 44 || (mate && Math.hypot(mate.x - x, mate.y - y) < 44);
      const dive = calm ? 0 : Math.max(0, Math.sin(now / 3100 + i) * 25 - 24);
      const wave = (now / 1450 + i * 0.3) % 1;
      wake
        .setVisible(visible && !calm)
        .setPosition(x + (phase < 1 ? -4 : 4), y + 4)
        .setScale(0.6 + wave * 1.6)
        .setAlpha((1 - wave) * (0.5 + dive * 0.4));
      if (visible && near && wave < 0.1) this.sound.effect(dive > 0.5 ? "water" : "duck", x - me.x, y - me.y);
      d.setScale(1, 1 - 0.65 * dive);
      d.setVisible(visible)
        .setPosition(Math.round(x), y)
        .setFlipX(phase >= 1)
        .setTexture(`m18-duck${Math.floor(now / 700 + i) % 2}`);
    });

    /* a fish jumps now and then */
    if (out && !calm && time > this.fishAt) {
      const x = Phaser.Math.Between(40, 920);
      if (Math.abs(x - 480) > 60 && seen(x, 604, 0)) {
        this.fish.setPosition(x, 606).setVisible(true).setAngle(-50);
        w.tweens.add({ targets: this.fish, x: x + 18, angle: 55, duration: 620, onComplete: () => this.fish.setVisible(false) });
        w.tweens.add({ targets: this.fish, y: 588, duration: 310, yoyo: true, ease: "Sine.easeOut" });
        this.fishAt = time + Phaser.Math.Between(5000, 11000);
      } else this.fishAt = time + 900;
    }

    this.rabbits.forEach((r, i) => {
      const x = i ? 566 : 392,
        y = i ? 116 : 150;
      const near = Math.hypot(me.x - x, me.y - y) < 46 || (mate && Math.hypot(mate.x - x, mate.y - y) < 46);
      if ((near || wet) && !this.alarm[i]) {
        this.alarm[i] = time;
        if (near && out) this.sound.effect("grass", x - me.x, y - me.y);
      }
      if (!near && !wet && time - this.alarm[i] > 4000) this.alarm[i] = 0;
      const u = (this.retreat[i] = Math.min(
        1,
        Math.max(0, this.retreat[i] + dt * (this.alarm[i] ? (time - this.alarm[i] > 380 ? 0.76 : 0) : -0.35)),
      ));
      const hop = calm ? 0 : Math.abs(Math.sin(u * Math.PI * 4)) * 5;
      r.setPosition(x + (i ? 1 : -1) * u * 25, y - hop - u * 6)
        .setVisible(out && night < 0.88 && seen(x, y) && u < 1)
        .setAlpha(Math.min(1, (1 - u) * 4))
        .setFlipX(Boolean(i) === !!this.alarm[i])
        .setTexture("m18-rabbit" + Number(!near && Math.sin(now / 420 + i * 3) > 0.5));
    });

    this.moveCat(now, dt, out, seen);
    this.people(time, delta, now, out && wet && strength > 0.2, night);
    this.drawPicnic(out);
    this.rooms(time, now, room, wet, calm);

    if ((wet && strength > Math.random()) || (!wet && this.drying > Math.random() && time % 1700 < 90)) {
      this.sound.effect(
        room ? "roof" : this.sheltered && time % 500 < 230 ? "fabric" : this.b.local.zone === "pier" ? "water" : "leaf",
        Math.sin(time / 380) * 36,
      );
    }
    this.hud -= delta;
    if (this.hud <= 0) {
      this.hud = 500;
      const zone = this.b.local.zone;
      this.sound.set({ zone, night, weather: kind, strength, indoors: !!room, on: audio.sfxOn && !document.hidden });
    }
  }

  canPet() {
    return !this.w.room && this.cat.visible && Math.hypot(this.cat.x - this.w.me.x, this.cat.y - this.w.me.y) < 32;
  }
  pet() {
    if (!this.canPet() || this.followUntil > this.b.serverNow() + 5000) return;
    this.sound.effect("meow", this.cat.x - this.w.me.x, this.cat.y - this.w.me.y);
    this.followUntil = this.b.serverNow() + 8500;
    this.planAt = 0;
    this.w.burst(this.cat.x, this.cat.y - 12, "heart", 3);
    this.sound.effect("purr", this.cat.x - this.w.me.x, this.cat.y - this.w.me.y);
  }
  private moveCat(now: number, dt: number, out: boolean, seen: (x: number, y: number) => boolean) {
    const cat = this.cat,
      me = this.b.local,
      mate = this.b.partner;
    const wet = isWet(this.weather.kind),
      near = this.canPet();
    const i = Math.floor(now / 16000) % CAT_PATH.length;
    const seated = out && me.pose === "sit" ? me : mate?.online && mate.pose === "sit" && mate.x < 960 ? mate : null;
    const friend = now < this.followUntil && out ? me : seated;
    const calm = getPrefs().calm;
    const [x, y] = wet ? [194, 373] : CAT_PATH[i];
    const target = !wet && friend ? { x: friend.x + 15, y: friend.y + 5 } : { x, y };
    if (now >= this.planAt) {
      this.planAt = now + (friend ? 950 : 4000);
      this.path = route(cat, target);
    }
    const q = this.path[0],
      running = wet || !!friend;
    let frame = seated && friend && Math.hypot(cat.x - friend.x, cat.y - friend.y) < 25 ? 3 : near ? 2 : i % 2 ? 3 : 2;
    if (q) {
      const dx = q.x - cat.x,
        dy = q.y - cat.y,
        d = Math.hypot(dx, dy);
      const k = Math.min(1, (dt * (running ? 48 : 24)) / Math.max(0.01, d));
      const next = { x: cat.x + dx * k, y: cat.y + dy * k };
      if (clearStep(cat, next)) cat.setPosition(next.x, next.y);
      if (k === 1) this.path.shift();
      if (Math.abs(dx) > 0.1) cat.setFlipX(dx < 0);
      frame = [0, 6, 1, 7][Math.floor(now / (running ? 68 : 110)) % 4];
      if (near) this.sound.effect("paw", cat.x - me.x, cat.y - me.y);
    } else if (near) cat.setFlipX(me.x < cat.x);
    if (!q && frame === 2 && now % 4800 < 240) frame = 4;
    if (!q && frame === 2 && now % 9100 < 1400) frame = 5;
    if (!calm && !q && frame === 3 && now % 16000 > 13900) frame = 8;
    if (!calm && !q && frame === 2 && now % 2700 < 450) frame = 9;
    cat
      .setVisible(out && seen(cat.x, cat.y))
      .setTexture("m18-cat" + frame)
      .setDepth(cat.y);
  }

  /** Small signs of life on the two people: glances, umbrellas, footprints, sleepiness. */
  private people(time: number, delta: number, now: number, raining: boolean, night: number) {
    const w = this.w,
      me = w.me,
      mate = w.partner?.sprite.visible ? w.partner : undefined;
    const local = this.b.local,
      remote = this.b.partner;
    const idle = (a: Avatar, moving: boolean, pose: string) =>
      !moving && pose === "none" && !a.solo && !w.acting && a.sprite.visible && a.sprite.alpha > 0.9;
    const glance = (a: Avatar, other: Avatar | undefined, offset: number) => {
      const t = (((now / 1000 + offset) % 9) + 9) % 9;
      let dir: Dir | null = null;
      const dx = other ? other.x - a.x : 0,
        dist = other ? Math.hypot(dx, other.y - a.y) : 1e9;
      if (dist > 11 && dist < 90 && Math.abs(dx) > 8) {
        if (t < 3.2) dir = dx < 0 ? "left" : "right";
      } else if (dist >= 90) {
        if (t > 6.4 && t < 7.3) dir = "left";
        else if (t > 7.3 && t < 8.2) dir = "right";
      }
      if (dir && a.dir !== "up") a.sprite.setFrame(FRAME[`${dir}-idle0`] ?? 0);
    };
    if (idle(me, local.moving, local.pose)) glance(me, mate, this.b.me.role === "host" ? 0 : 4.5);
    if (mate && remote && idle(mate, remote.moving, remote.pose)) glance(mate, me, this.b.me.role === "host" ? 4.5 : 0);

    // Rain: an umbrella each, or one shared when you stand close.
    const can = (a: Avatar, pose: string) => raining && a.sprite.visible && !w.acting && (pose === "none" || pose === "sit");
    const mine = can(me, local.pose),
      theirs = !!mate && can(mate, remote?.pose ?? "none");
    if (this.seated !== (local.pose === "sit")) {
      this.seated = !this.seated;
      this.sound.effect("rustle");
    }
    if (mine !== this.sheltered) {
      this.sound.effect(mine ? "open" : "fold");
      this.sheltered = mine;
    }
    this.sharing = mine && theirs && share(Math.hypot(me.x - mate!.x, me.y - mate!.y), this.sharing);
    const host = this.b.me.role === "host",
      calm = getPrefs().calm;
    const active = !w.room && !w.acting;
    const a = active && me.sprite.visible ? me : undefined,
      b = active ? mate : undefined;
    this.brolly.me.draw(a, this.b.me.appearance, b, false, mine && !this.sharing, delta, time, calm);
    this.brolly.mate.draw(b, remote?.appearance, a, false, theirs && !this.sharing, delta, time, calm);
    this.brolly.both.draw(
      a && b ? (host ? a : b) : undefined,
      host ? this.b.me.appearance : remote?.appearance,
      host ? b : a,
      true,
      this.sharing,
      delta,
      time,
      calm,
    );

    // Footprints in the sand.
    const moved = Math.hypot(me.x - this.last.x, me.y - this.last.y);
    this.still = moved > 0.2 ? 0 : this.still + delta;
    this.last = { x: me.x, y: me.y };
    if (local.moving && time > this.stepAt && !w.room) {
      this.stepAt = time + 210;
      if (
        !calm &&
        (raining || this.drying > 0.3 || islandMap().ground[Math.floor(me.y / TILE)]?.[Math.floor(me.x / TILE)] === "sand")
      ) {
        const s = this.own(
          w.add.image(Math.round(me.x + (Math.floor(time / 210) % 2 ? 2 : -2)), Math.round(me.y - 1), "m18-print").setDepth(-8.3),
        );
        w.tweens.add({ targets: s, alpha: 0, delay: 3500, duration: 3000, onComplete: () => s.destroy() });
      }
    }
    // Late and quiet: a little sleepy.
    if (night > 0.8 && this.still > 45_000 && time > this.zs && me.sprite.visible) {
      this.zs = time + 1600;
      const s = this.own(w.add.image(me.x + 7, me.y - 24, "m18-z").setDepth(9700));
      w.tweens.add({ targets: s, x: s.x + 6, y: s.y - 14, alpha: 0, duration: 1500, onComplete: () => s.destroy() });
    }
  }

  private drawPicnic(out: boolean) {
    const current = this.shared()?.picnic,
      now = this.b.serverNow();
    if (current) {
      this.lastPicnic = current;
      this.packingAt = 0;
    } else if (this.lastPicnic && !this.packingAt) this.packingAt = now;
    const pack = this.packingAt ? Math.max(0, 1 - (now - this.packingAt) / 480) : 1;
    if (!pack || (getPrefs().calm && !current)) this.lastPicnic = null;
    const p = this.lastPicnic,
      show = out && !!p,
      x = p?.x ?? 0,
      y = p?.y ?? 0;
    const k = p && !getPrefs().calm ? Phaser.Math.Clamp((this.b.serverNow() - p.at) / 600, 0, 1) : 1;
    this.picnic.blanket
      .setScale((0.1 + 0.9 * k) * pack, (0.4 + 0.6 * k) * pack)
      .setVisible(show)
      .setPosition(x, y - 3);
    this.picnic.basket
      .setScale(pack * Phaser.Math.Clamp((k - 0.55) * 2.25, 0, 1))
      .setVisible(show)
      .setPosition(x + 20, y - 4)
      .setDepth(y - 4);
    for (const role of ["host", "guest"] as const) {
      const food = p?.food[role],
        s = this.picnic.food[role];
      s.setVisible(show && !!food);
      if (food) {
        const t = p?.shared ? (now - p.shared) / 1700 : 2;
        const lift = t > 0 && t < 1 && !getPrefs().calm ? Math.sin(t * Math.PI) : 0;
        const side = role === "host" ? -1 : 1;
        s.setScale(pack)
          .setTexture("m18-food-" + food)
          .setPosition(x + side * (7 - 4 * lift), y + 4 - 8 * lift);
      }
    }
    const shared = p?.shared ?? null;
    if (shared && this.picnicSeen !== shared) {
      if (show && this.b.serverNow() - shared < 15_000) {
        this.w.burst(x, y - 14, "heart", 9);
        audio.play("done");
      }
      this.picnicSeen = shared;
    }
  }

  private rooms(time: number, now: number, room: Room | null, wet: boolean, calm: boolean) {
    const id = room?.id;
    for (const m of this.motes) {
      const on = m.room === id && !calm;
      m.s.setVisible(on);
      if (on)
        m.s
          .setPosition(Math.round(m.x + Math.sin(time / 2600 + m.ph) * 9), Math.round(m.y + Math.cos(time / 3400 + m.ph * 2) * 7))
          .setAlpha(0.25 + 0.4 * Math.max(0, Math.sin(time / 900 + m.ph)));
    }
    this.panes.forEach((p, i) => {
      const on = p.room === id && wet;
      p.s.setVisible(on);
      if (on)
        p.s.setAlpha(this.weather.strength).setPosition(Math.round(p.x), Math.round(p.y + ((now / 40 + i * 13) % (p.ph - 7)) + 3));
    });
    this.bulbs.forEach((s, i) => s.setVisible(id === "cafe-in").setAlpha(calm ? 0.9 : 0.75 + 0.25 * Math.sin(time / 500 + i)));
    if (id === "cafe-in" && !calm && time > this.steam) {
      this.steam = time + 700;
      const s = this.own(
        this.w.add
          .image(ROOMS["cafe-in"].x + 84, 134, "puff")
          .setDepth(160)
          .setAlpha(0.4)
          .setScale(0.35),
      );
      this.w.tweens.add({ targets: s, y: s.y - 14, x: s.x + 3, alpha: 0, scale: 0.8, duration: 2000, onComplete: () => s.destroy() });
    }
    // Postcards you finished together hang on the wall at home.
    const wall = this.shared()?.wall.slice(-2) ?? [],
      key = wall.map((c) => c.at).join();
    if (key !== this.cardKey) {
      this.cardKey = key;
      for (const c of this.cards) c.destroy();
      this.cards = wall.map((c, i) => {
        paintCard(this.w, `m18-wall${i}`, c.cells);
        return this.own(
          this.w.add
            .image(ROOMS["home-in"].x + 88, 6 + i * 22, `m18-wall${i}`)
            .setOrigin(0)
            .setDepth(-6.2),
        );
      });
    }
    for (const c of this.cards) c.setVisible(id === "home-in");
  }

  destroy() {
    if (audio.surfaceStep === this.surface) audio.surfaceStep = undefined;
    this.restoreLight?.();
    this.restoreLight = null;
    this.sound.close();
    for (const o of [...this.owned]) {
      this.w.tweens.killTweensOf(o);
      o.destroy();
    }
    this.owned.clear();
  }
}
