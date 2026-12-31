import { attachM010 } from "@/m010/attach";
import { attachM018 } from "@/m018/attach";
import Phaser from "phaser";
import type { Appearance } from "@/db/schema";
import { gardenFlowers, MAX_FLOWERS, other, TASK_STEPS, treeStage, tunisDay, type Role, type WorldView } from "@/lib/activities";
import { wearsBloom } from "@/lib/reactions";
import { audio, type Ambience } from "./audio";
import { Avatar } from "./avatar";
import { EMOJI, type Dir, type GameBridge, type HudState } from "./bridge";
import { FRAME_H, makeCharacterSheet } from "./character";
import { lengthOf, solo, soloLength, SOLO_CUES, SOLOS, type Fx, type Solo } from "./choreography";
import { BookshopStage } from "./bookshop-stage";
import { Trail } from "./interp";
import { graphics } from "@/m010/island/lite";
import { getPrefs } from "@/lib/prefs";
import { CinemaStage } from "./cinema-stage";
import { linkTarget, shootingStar } from "./couple";
import { COUNTER_ANCHORS, GALLERY, SHOP_SPOTS } from "./gallery";
import { findMatchingCustomer, ITEM_BY_ID } from "@/lib/bookshop";
import { HEART, HORIZON, makeInteriors, ROOM_LIGHT, VISTA_EXTRA, type Light } from "./interiors";
import { LightMap } from "./light";
import { hash2, MAP_H, MAP_W, TILE, zoneAt } from "./map";
import { addTexture, canvas, dither, R } from "./pixels";
import { FACADE_H, makeFacades, makeProps, VARIANTS } from "./props";
import { makeReactionTextures, playFx } from "./reaction-fx";
import { ReactionStage, type Act, type Shot } from "./reaction-stage";
import { actionAt, blocked, CINEMA_SCREEN, islandMap, LOVE_SEATS, nearestFree, pathToSeat, roomAt, ROOMS, roomSpawn, seatNear, seatsHere, TREE_PLOT, type Point, type Room, type RoomId, type Seat } from "./rooms";
import { CASTLE_TRAIL, makeGround, TRAIL, WATER_FRAMES } from "./terrain";

const SPEED = 62; // native px / second
type RGB = [number, number, number];

/** [hour, rgb] keyframes for the ambient light. Nights stay blue and readable, never black. */
const SKY: [number, RGB][] = [
  [0, [88, 104, 166]], [5, [94, 109, 168]], [6.5, [232, 178, 186]], [8, [255, 252, 246]], [10, [255, 255, 255]], [16.5, [255, 255, 255]],
  [18, [255, 204, 160]], [19.2, [214, 146, 162]], [20.5, [124, 112, 178]], [21.5, [94, 109, 168]], [24, [88, 104, 166]],
];
function skyAt(hour: number): { c: RGB; night: number } {
  const i = Math.max(0, Math.min(SKY.length - 2, SKY.findIndex(([h], k) => hour >= h && hour <= (SKY[k + 1]?.[0] ?? 24))));
  const [h0, a] = SKY[i], [h1, b] = SKY[i + 1], t = (hour - h0) / (h1 - h0);
  const c = a.map((v, k) => v + (b[k] - v) * t) as RGB;
  return { c, night: Math.max(0, Math.min(1, (0.93 - (c[0] + c[1] + c[2]) / 765) / 0.4)) };
}

/** Somebody else's pose as this screen may show it: anything shared is drawn from the server's plan instead. */
const plainPose = (pose: string) => (pose.startsWith("comfort-") ? "sit" : pose.includes("-") ? "none" : pose);

type Mote = { s: Phaser.GameObjects.Image; ox: number; oy: number; p: number };

class WorldScene extends Phaser.Scene {
  private b!: GameBridge;
  private me!: Avatar;
  private partner?: Avatar;
  private trail = new Trail();
  private reunionAt = -1e9;
  private trailed: unknown = null;
  private partnerKey = "";
  private pose = "none";
  private dir: Dir = "down";
  private moving = false;
  private seat: Seat | null = null;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private room: Room | null = null;
  private island: (Phaser.GameObjects.Image | Phaser.GameObjects.Graphics)[] = [];
  /** Scenery that never moves: only what the camera can see is drawn. */
  private statics: { o: Phaser.GameObjects.Image; l: number; t: number; r: number; b: number }[] = [];
  private roomArt: { id: RoomId; o: Phaser.GameObjects.Image }[] = [];
  private cullTimer = 0;
  private lightmap!: LightMap;
  private lamps: Light[] = [];
  private halos: Phaser.GameObjects.Image[] = [];
  private glints: Mote[] = [];
  private fireflies: Mote[] = [];
  private butterflies: Mote[] = [];
  private petals: { s: Phaser.GameObjects.Image; vy: number; ph: number }[] = [];
  private stars: Phaser.GameObjects.Image[] = [];
  private sky!: Phaser.GameObjects.Graphics;
  private bothSince = 0;
  private flames: { s: Phaser.GameObjects.Image; on: () => boolean }[] = [];
  private frameTick = 0;
  private lastEmoteAt = -1;
  private lastZone = "";
  private zoneTimer = 0;
  private stepTimer = 0;
  private idleTimer = 0;
  private night = 0;
  // shared-state visuals
  private seen?: WorldView;
  private tree!: Phaser.GameObjects.Image;
  private blooms: Phaser.GameObjects.Image[] = [];
  private fairy: Phaser.GameObjects.Image[] = [];
  private wip!: Phaser.GameObjects.Image;
  private served!: Phaser.GameObjects.Image;
  private deco: Record<string, Phaser.GameObjects.Image> = {};
  private vase!: Phaser.GameObjects.Image;
  private bridgeLamps: Record<"host" | "guest", Phaser.GameObjects.Image> = {} as never;
  private arrows: Phaser.GameObjects.Image[] = [];
  // shared reactions
  private acts!: ReactionStage;
  /** What was being played in the previous frame. */
  private acting: Shot | null = null;
  /** Hand in hand: where the follower walks, relative to the leader. */
  private link: { leads: boolean; ox: number; oy: number; lost: number; doubt: number } | null = null;
  /** How long this player has been pushing to walk away, in ms. */
  private push = 0;
  private workUntil = 0;
  // bookshop & cinema
  private shopStage!: BookshopStage;
  private stage!: CinemaStage;
  private marquee: Phaser.GameObjects.Image[] = [];
  private walk: { pts: Point[]; seat: Seat } | null = null;
  private centred = false;

  constructor() {
    super("world");
  }

  create() {
    this.b = this.registry.get("bridge") as GameBridge;
    const b = this.b, map = islandMap();
    this.cameras.main.setRoundPixels(true);

    // --- island
    const water = makeGround(this, map);
    makeProps(this);
    makeFacades(this);
    this.tinyTextures();
    makeReactionTextures(this);
    const isle = <T extends Phaser.GameObjects.Image | Phaser.GameObjects.Graphics>(o: T) => { this.island.push(o); return o; };
    isle(this.add.image(0, 0, "ground").setOrigin(0).setDepth(-10));
    const waves = water.map((r, i) => {
      const s = this.add.image(r.x, r.y, `water-${i}-0`).setOrigin(0).setDepth(-9);
      this.statics.push({ o: s, l: r.x, r: r.x + r.w, t: r.y, b: r.y + r.h });
      return s;
    });
    let fountain: Phaser.GameObjects.Image | null = null;

    for (const o of map.objects) {
      const cx = o.tx * TILE + (o.w * TILE) / 2, by = (o.ty + o.h) * TILE;
      const put = (key: string, dy = 0, depth = by) => {
        const s = this.add.image(cx, by + dy, key).setOrigin(0.5, 1).setDepth(depth);
        this.statics.push({ o: s, l: cx - s.width / 2, r: cx + s.width / 2, t: by + dy - s.height, b: by + dy });
        return s;
      };
      const v = Math.floor(hash2(o.tx, o.ty, 77) * VARIANTS);
      switch (o.kind) {
        case "tree": case "pine": case "sakura": case "hedge": put(`${o.kind}-${v}`); break;
        case "building":
          put(`bld-${o.variant}`, 0, by - 4);
          this.lamps.push({ x: cx - o.w * 5, y: by - 26, r: 46, c: "warm", a: 0.75 }, { x: cx + o.w * 5, y: by - 26, r: 46, c: "warm", a: 0.75 }, { x: cx, y: by - FACADE_H[o.variant ?? "home"] * 0.62, r: 40, c: "warm", a: 0.5 });
          // The marquee chases while a film is showing inside.
          if (o.variant === "cinema") for (let i = 0; i < 22; i += 2) for (const ly of [5, 33]) this.marquee.push(isle(this.add.image(cx - 42 + i * 4, by - FACADE_H.cinema + ly, "dot").setDepth(9001).setBlendMode(Phaser.BlendModes.ADD).setVisible(false)));
          break;
        case "lamp":
          put("lamp");
          this.lamps.push({ x: cx, y: by - 30, r: 68, c: "warm", a: 0.92, flicker: 0.35 });
          this.halos.push(isle(this.add.image(cx, by - 32, "halo").setBlendMode(Phaser.BlendModes.ADD).setDepth(9001).setAlpha(0)));
          break;
        case "fountain":
          fountain = put("fountain-0", 4, by - 2);
          this.lamps.push({ x: cx, y: by - 24, r: 58, c: "cool", a: 0.5 });
          break;
        case "plot": break; // the living tree is drawn from shared state
        case "picnic": put("picnic", 0, by - 34); break;
        case "boat": this.boat = put("boat", 6, by - 14); break;
        default: put(o.kind);
      }
    }
    isle(this.add.image(ROOMS.gallery.door.x, 114, "castle").setOrigin(0.5, 1).setDepth(112));
    this.lamps.push({ x: 568, y: 74, r: 46, c: "warm", a: 0.8 }, { x: 548, y: 62, r: 24, c: "warm", a: 0.7 }, { x: 590, y: 62, r: 24, c: "warm", a: 0.7 });
    for (const [x, y] of [...TRAIL, ...CASTLE_TRAIL]) this.lamps.push({ x: x * TILE, y: y * TILE, r: 19, c: "warm", a: 0.6 });
    for (const [i, role] of (["host", "guest"] as const).entries()) this.bridgeLamps[role] = isle(this.add.image(i ? 505 : 455, 602, "lantern-off").setOrigin(0.5, 1).setDepth(602));

    // --- the shared garden
    this.tree = isle(this.add.image(TREE_PLOT.x, TREE_PLOT.y + 8, "tree-s0").setOrigin(0.5, 1).setDepth(TREE_PLOT.y));
    const beds: Point[] = [];
    for (let ty = 4; ty <= 13; ty++) for (let tx = 3; tx <= 19; tx++) {
      if (map.solid[ty][tx] || map.ground[ty][tx] === "path" || map.ground[ty][tx] === "water" || (Math.abs(tx - 14.5) < 2 && Math.abs(ty - 8) < 2)) continue;
      beds.push({ x: tx * TILE + 3 + hash2(tx, ty, 78) * 9, y: ty * TILE + 8 + hash2(tx, ty, 79) * 7 });
    }
    beds.sort((p, q) => hash2(Math.round(p.x), Math.round(p.y), 80) - hash2(Math.round(q.x), Math.round(q.y), 80));
    this.blooms = beds.slice(0, MAX_FLOWERS).map((p, i) => isle(this.add.image(p.x, p.y, `bloom-${i % 4}`).setOrigin(0.5, 1).setDepth(p.y).setVisible(false)));
    this.fairy = Array.from({ length: 9 }, (_, i) => isle(this.add.image(TREE_PLOT.x - 30 + i * 7.5, TREE_PLOT.y - 44 + Math.sin(i * 0.8) * 9 + (i % 2) * 5, "dot").setTint([0xffe27a, 0xff9ac0, 0x9fd0ff][i % 3]).setScale(1.5).setDepth(9002).setVisible(false)));

    // --- ambience
    for (let i = 0; i < 46; i++) {
      const s = isle(this.add.image(0, 0, "dot").setBlendMode(Phaser.BlendModes.ADD).setDepth(9002).setAlpha(0).setTint(i % 4 ? 0xe6ff8f : 0xffe08a));
      this.fireflies.push({ s, ox: 24 + hash2(i, 1, 81) * (MAP_W * TILE - 48), oy: 24 + hash2(i, 2, 81) * 33 * TILE, p: hash2(i, 3, 81) * 10 });
    }
    for (let i = 0; i < 40; i++) {
      const lampX = [440, 520, 744, 824][i % 4], reflect = i < 20;
      const ox = reflect ? lampX - 1 + (hash2(i, 1, 82) - 0.5) * 5 : hash2(i, 1, 82) * MAP_W * TILE, oy = reflect ? 582 + Math.floor(i / 4) * 9 : 584 + hash2(i, 2, 82) * 52;
      if (!reflect && ox > 440 && ox < 520) continue;
      this.glints.push({ s: isle(this.add.image(ox, oy, "glint").setBlendMode(Phaser.BlendModes.ADD).setDepth(9001).setAlpha(0).setTint(reflect ? 0xffc879 : 0xcfdcff)), ox, oy, p: hash2(i, 3, 82) * 6 });
    }
    for (let i = 0; i < 6; i++) this.butterflies.push({ s: isle(this.add.image(0, 0, "butterfly-0").setDepth(8900).setTint([0xffffff, 0xffd9a0, 0xffc0dc][i % 3])), ox: [180, 260, 340, 660, 150, 860][i], oy: [110, 90, 480, 470, 500, 200][i], p: i * 2.2 });
    for (let i = 0; i < 20; i++) this.petals.push({ s: isle(this.add.image(-50, -50, "petal").setDepth(9003).setAlpha(0.9)), vy: 6 + Math.random() * 8, ph: Math.random() * 10 });

    // --- rooms
    makeInteriors(this);
    for (const r of Object.values(ROOMS)) this.roomArt.push({ id: r.id, o: this.add.image(r.x, r.y, `room-${r.id}`).setOrigin(0).setDepth(-8) });
    this.shopStage = new BookshopStage(this);
    this.stage = new CinemaStage(this);
    const cafe = ROOMS["cafe-in"], home = ROOMS["home-in"], vista = ROOMS.vista;
    this.wip = this.add.image(cafe.x + 164, 75, "wip-pizza-0").setOrigin(0.5, 1).setDepth(75).setVisible(false);
    this.served = this.add.image(cafe.x + 84, 148, "served-pizza").setOrigin(0.5, 1).setDepth(150).setVisible(false);
    this.flames.push({ s: this.add.image(cafe.x + 272, 60, "fire-0").setOrigin(0.5, 1).setDepth(60), on: () => true });
    this.flames.push({ s: this.add.image(home.x + 144, 67, "fire-0").setOrigin(0.5, 1).setDepth(60), on: () => b.world.home.fire });
    this.deco = {
      rug: this.add.image(home.x + 144, 118, "rug-0").setDepth(-7),
      wall: this.add.image(home.x + 72, 29, "wall-0").setDepth(-7),
      sofa: this.add.image(home.x + 50, 140, "sofa-0").setOrigin(0.5, 1).setDepth(120),
      plant: this.add.image(home.x + 93, 75, "plant-0").setOrigin(0.5, 1).setDepth(74),
      light: this.add.image(home.x + 212, 77, "light-0").setOrigin(0.5, 1).setDepth(76),
    };
    this.vase = this.add.image(home.x + 218, 145, "vase-0").setOrigin(0.5, 1).setDepth(157);
    const cat = this.add.image(home.x + 187, 85, "cat-0").setOrigin(0.5, 1).setDepth(85);
    this.add.image(vista.x, vista.h, "vista-extra").setOrigin(0).setDepth(-8);
    const sea = this.add.image(vista.x, HORIZON, "sea-0").setOrigin(0).setDepth(-7);
    this.sky = this.add.graphics().setDepth(-6);
    for (let i = 0; i < 34; i++) this.stars.push(this.add.image(vista.x + hash2(i, 1, 83) * vista.w, hash2(i, 2, 83) * 290, i % 5 ? "dot" : "sparkle").setDepth(-7).setScale(i % 5 ? 0.5 : 1).setTint(i % 3 ? 0xffffff : 0xcfdcff));
    this.arrows = [0, 1, 2].map(() => this.add.image(0, 0, "arrow").setDepth(9400).setVisible(false));

    this.lightmap = new LightMap(this);
    this.time.addEvent({ delay: 240, loop: true, callback: () => {
      const f = ++this.frameTick;
      if (!this.room) { waves.forEach((w, i) => w.setTexture(`water-${i}-${f % WATER_FRAMES}`)); fountain?.setTexture(`fountain-${f % 4}`); }
      if (this.room?.id === "vista" && f % 2 === 0) sea.setTexture(`sea-${(f / 2) % 4}`);
      for (const fl of this.flames) fl.s.setVisible(fl.on()).setTexture(`fire-${f % 4}`);
      if (f % 4 === 0) cat.setTexture(`cat-${(f / 4) % 2}`);
      this.smoke(f);
    } });

    // --- avatars
    makeCharacterSheet(this, "char-me", b.me.appearance);
    this.me = new Avatar(this, "char-me", b.me.name, b.local.x, b.local.y, true, b.me.appearance);
    this.dir = b.local.dir;
    this.acts = new ReactionStage(b, (c) => { if (c.fx) playFx(this, c.fx, c.x, c.y, c.n, c.seed); if (c.sfx) audio.play(c.sfx); });
    // Procedural canvases are created after the game config, so force crisp sampling once for all of them.
    this.textures.each((t: Phaser.Textures.Texture) => { if (!t.key.startsWith("_") && t.source[0]?.image instanceof HTMLCanvasElement && !(t instanceof Phaser.Textures.CanvasTexture && /^[0-9a-f]{8}-/.test(t.key))) t.setFilter(Phaser.Textures.FilterMode.NEAREST); }, this);

    this.room = roomAt(b.local);
    this.frameCamera();
    this.scale.on("resize", this.frameCamera, this);

    const kb = this.input.keyboard!;
    kb.disableGlobalCapture();
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = { up: kb.addKey(K.UP), down: kb.addKey(K.DOWN), left: kb.addKey(K.LEFT), right: kb.addKey(K.RIGHT), w: kb.addKey(K.W), a: kb.addKey(K.A), s: kb.addKey(K.S), d: kb.addKey(K.D) };

    b.scene = {
      showBubble: (mine, text) => { (mine ? this.me : this.partner)?.say(text); audio.play("pop"); },
      localEmote: (e) => this.showEmote(true, e),
      toggleSit: () => this.toggleSit(),
      working: (on) => { if (on && (this.pose === "none" || this.pose === "work")) { this.pose = "work"; this.dir = "up"; this.workUntil = this.time.now + 650; b.wake(); } else if (!on && this.pose === "work") this.pose = "none"; },
      burst: (kind, n, at) => this.burst(at?.x ?? this.me.x, at?.y ?? this.me.y - 18, kind, n),
      teleport: (x, y, dir) => this.teleport(x, y, dir),
      enterRoom: (id) => { this.goFirst(); const s = roomSpawn(ROOMS[id], b.me.role); audio.play("door"); this.teleport(s.x, s.y, s.dir); },
      leaveRoom: (id) => { this.goFirst(); const d = nearestFree(ROOMS[id].door); audio.play("door"); this.teleport(d.x, d.y, id === "vista" ? "up" : "down"); },
    };
    this.applyWorld(b.world, true);
    // Back from a refresh: straight into the same seat.
    const seat = this.room?.id === "cinema-in" ? this.room.seats.find((s) => s.id === b.cinema.resume) : undefined;
    if (seat) this.sitOn(seat);
    this.events.on("render", this.publishScreen, this);
  }
  private boat?: Phaser.GameObjects.Image;

  private tinyTextures() {
    const tex = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const [cv, c] = canvas(w, h); draw(c); addTexture(this, key, cv); };
    tex("dot", 2, 2, (c) => R(c, "#ffffff", 0, 0, 2, 2));
    tex("glint", 4, 1, (c) => R(c, "#ffffff", 0, 0, 4, 1));
    tex("arrow", 9, 7, (c) => { R(c, "#4a2f1a", 0, 0, 9, 3); R(c, "#4a2f1a", 1, 3, 7, 2); R(c, "#4a2f1a", 3, 5, 3, 2); R(c, "#ffd27a", 1, 1, 7, 1); R(c, "#ffd27a", 2, 2, 5, 1); R(c, "#ffefb8", 3, 3, 3, 1); R(c, "#ffd27a", 4, 4, 1, 2); });
    tex("halo", 34, 34, (c) => { const d = c.createImageData(34, 34); for (let y = 0; y < 34; y++) for (let x = 0; x < 34; x++) { const k = Math.max(0, 1 - Math.hypot(x - 16.5, y - 16.5) / 17), v = Math.floor(k * k * 6 + 0.5 + dither(x, y) * 0.8) / 6, o = (y * 34 + x) * 4; d.data[o] = 255; d.data[o + 1] = 196; d.data[o + 2] = 116; d.data[o + 3] = Math.max(0, v) * 200; } c.putImageData(d, 0, 0); });
  }

  /* ---------------------------------------------------------------- camera */

  private frameCamera() {
    const cam = this.cameras.main, w = this.scale.width, h = this.scale.height, r = this.room;
    for (const o of this.island) o.setVisible(!r);
    for (const a of this.roomArt) a.o.setVisible(a.id === r?.id);
    this.shopStage?.setVisible(r?.id === "gallery");
    if (r) { for (const m of [...this.butterflies]) m.s.setVisible(false); } else { this.seen = undefined; }
    const wide = Math.max(2, Math.min(4, Math.floor(Math.min(w / 300, h / 190))));
    cam.stopFollow();
    this.centred = false;
    if (!r) {
      cam.setBackgroundColor("#14122a").setZoom(wide).setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    } else if (r.id === "vista") {
      // Always fill the width: this scene is a picture, never a box with borders.
      const z = Math.max(2, Math.ceil(w / r.w)), low = Math.min(VISTA_EXTRA, (w > 700 ? 62 : 214) / z);
      cam.setBackgroundColor("#0a0d2a").setZoom(z).setBounds(r.x, r.y + Math.min(0, r.h + low - h / z), r.w, Math.max(r.h + low, h / z));
    } else if (r.id === "cinema-in") {
      // The film comes first: the screen sits just under the top bar, the seats below it.
      const z = Math.max(2, Math.min(6, Math.floor(Math.min(w / r.w, (h - 130) / 172))));
      const top = CINEMA_SCREEN.y * z;
      const offset = h < 520 ? 40 - top : w < 700 ? 64 - top : Math.max(48 - top, Math.min(Math.max(0, (h - r.h * z) / 2), h - 150 - 196 * z));
      const view = w / z, [bx, bw] = r.w + 12 <= view ? [r.x + r.w / 2 - view / 2, view] : [r.x - 6, r.w + 12];
      cam.setBackgroundColor("#120d20").setZoom(z).setBounds(bx, r.y - offset / z, bw, h / z);
    } else {
      // Whole room when it fits; otherwise follow the player inside it. Controls get their own margin.
      const z = Math.max(2, Math.min(4, Math.floor(Math.min((w - 16) / r.w, (h - 84) / r.h)))), touch = w < 700;
      const axis = (start: number, size: number, view: number, shift: number): [number, number] => (size + 12 <= view ? [start + size / 2 - view / 2 + shift, view] : [start - 6, size + 12]);
      const [bx, bw] = axis(r.x, r.w, w / z, 0), [by, bh] = axis(r.y, r.h, h / z, (touch ? 74 : 8) / z);
      cam.setBackgroundColor("#14122a").setZoom(z).setBounds(bx, by, bw, bh);
    }
    this.lift = 0; this.raised = 0;
    cam.startFollow(this.me.sprite, true, 0.12, 0.12, 0, 10);
    cam.centerOn(this.me.x, this.me.y - 10);
    this.cull(true);
  }
  /** During the finale the view tilts up: the couple stays in the lower third, the sky opens above them. */
  private lift = 0;
  private lookUp(dt: number) {
    const want = this.b.finaleOpen && !this.room ? 1 : 0;
    if (this.lift === want) return;
    this.lift = Math.abs(want - this.lift) < 0.004 ? want : this.lift + (want - this.lift) * Math.min(1, dt * 1.8);
    if (this.room) return;
    const cam = this.cameras.main, h = this.scale.height / cam.zoom, k = this.scale.width < 700 ? 0.13 : 0.2;
    cam.setBounds(0, -this.lift * h * 0.6, MAP_W * TILE, MAP_H * TILE + this.lift * h * 0.6).setFollowOffset(0, 10 + this.lift * h * k);
  }
  /** While a sheet covers the lower half of a phone, the couple moves up into the part that is still visible. */
  private raised = 0;
  private makeRoom(dt: number) {
    const cam = this.cameras.main, want = this.b.finaleOpen ? 0 : (this.b.sheet * 0.31) / cam.zoom;
    if (this.raised === want) return;
    this.raised = Math.abs(want - this.raised) < 0.3 ? want : this.raised + (want - this.raised) * (1 - Math.exp(-7.5 * dt));
    if (!this.b.finaleOpen) cam.setFollowOffset(0, 10 - this.raised);
  }
  private cull(all = false) {
    const v = this.cameras.main.worldView, m = 48, on = !this.room; // margin covers the time until the next check
    for (const s of this.statics) s.o.setVisible(on && (all || (s.r > v.left - m && s.l < v.right + m && s.b > v.top - m && s.t < v.bottom + m)));
  }

  private teleport(x: number, y: number, dir: Dir) {
    // Moved away in the middle of something: it is over. Hand in hand, the other one comes along.
    if (this.acting && !this.link) this.b.reaction.leave();
    this.seat = null; this.pose = "none"; this.walk = null; this.me.solo = null;
    this.me.ox = this.me.oy = 0;
    this.me.x = x; this.me.y = y; this.dir = dir;
    const before = this.room;
    this.room = roomAt({ x, y });
    this.b.local = { x, y, dir, moving: false, pose: "none", zone: this.zoneNow() };
    this.me.render(`${dir}-idle0`, "none", dir, 0, 0, false);
    if (before !== this.room) { this.frameCamera(); if (!getPrefs().calm) this.cameras.main.fadeIn(240, 20, 18, 42); }
    this.lastZone = this.b.local.zone;
    this.b.onZone(this.lastZone);
    this.b.wake();
  }
  private zoneNow() {
    return this.room?.id ?? zoneAt(Math.floor(this.me.x / TILE), Math.floor(this.me.y / TILE))?.id ?? "wild";
  }

  /* --------------------------------------------------------- shared world */

  private applyWorld(w: WorldView, first = false) {
    const old = this.seen ?? w, silent = first || !this.seen;
    this.seen = w;
    const g = w.garden, stage = treeStage(g), inGarden = !this.room && Math.hypot(this.me.x - TREE_PLOT.x, this.me.y - TREE_PLOT.y) < 160;
    this.tree.setTexture(g.plantedAt ? `tree-s${stage}` : g.dug ? "tree-dug" : "tree-s0");
    if (!silent && inGarden && (g.points !== old.garden.points || g.dug !== old.garden.dug || g.plantedAt !== old.garden.plantedAt)) {
      if (g.points !== old.garden.points) { this.burst(TREE_PLOT.x, TREE_PLOT.y - 14, "drop", 8); audio.play("water"); }
      if (stage !== treeStage(old.garden) || g.points === old.garden.points) { this.burst(TREE_PLOT.x, TREE_PLOT.y - 20, "sparkle", 9); audio.play("done"); }
    }
    const n = gardenFlowers(w.together.minutes);
    this.blooms.forEach((s, i) => s.setVisible(!this.room && i < n));
    this.fairy.forEach((s) => s.setVisible(!this.room && stage >= 5));

    const c = w.cafe;
    this.wip.setVisible(!!c.recipe);
    if (c.recipe) this.wip.setTexture(`wip-${c.recipe}-${Math.min(TASK_STEPS, c.step)}`);
    this.served.setVisible(!!c.served);
    if (c.served) this.served.setTexture(`served-${c.served.recipe}`);
    if (!silent && this.room?.id === "cafe-in") {
      if (c.served && c.served.at !== old.cafe.served?.at) {
        const x = ROOMS["cafe-in"].x;
        this.burst(x + 84, 132, "heart", 10); this.burst(x + 164, 62, "sparkle", 8);
        audio.play("hiss"); audio.play("done");
        this.served.setScale(0.2); this.tweens.add({ targets: this.served, scale: 1, duration: 420, ease: "Back.easeOut" });
      } else if (c.recipe && c.step !== old.cafe.step) { this.burst(ROOMS["cafe-in"].x + 164, 62, "sparkle", 6); audio.play("done"); }
    }

    const h = w.home;
    for (const k of ["rug", "wall", "sofa", "plant", "light"] as const) {
      const key = `${k}-${h[k]}`;
      if (this.deco[k].texture.key === key) continue;
      this.deco[k].setTexture(key);
      if (!silent && this.room?.id === "home-in") { this.burst(this.deco[k].x, this.deco[k].y - 16, "sparkle", 5); audio.play("pop"); }
    }
    const hx = ROOMS["home-in"].x;
    this.deco.light.setPosition(hx + (h.light === 1 ? 144 : 212), h.light === 0 ? 77 : h.light === 1 ? 26 : 46);
    this.vase.setTexture(`vase-${Math.min(7, w.flowers.n)}`);
  }

  private smoke(f: number) {
    const puff = (x: number, y: number, depth: number, a = 0.5) => {
      const s = this.add.image(x, y, "puff").setDepth(depth).setAlpha(a).setScale(0.7);
      this.tweens.add({ targets: s, y: y - 22, x: x + 5 + Math.sin(f) * 4, alpha: 0, scale: 1.5, duration: 2600, onComplete: () => s.destroy() });
    };
    if (!this.room && f % 5 === 0) {
      const v = this.cameras.main.worldView;
      for (const [x, y] of [[231, 270], [799, 58]] as const) if (v.contains(x, y)) puff(x, y, 8000);
    } else if (this.room?.id === "cafe-in" && this.b.world.cafe.served && f % 3 === 0) puff(this.served.x + (f % 2 ? 6 : -6), 132, 160, 0.4);
  }

  /* ------------------------------------------------------------- feedback */

  private showEmote(mine: boolean, e: string) {
    const av = mine ? this.me : this.partner;
    if (!av || !av.sprite.visible) return;
    this.b.cinema.onReaction(mine, e);
    this.b.onEmote(mine, e);
    const kind = SOLOS.find((k) => k === e);
    if (kind) {
      const moving = mine ? this.moving : !!this.b.partner?.moving;
      if (this.acting || moving) return this.hint(av, kind); // the body is busy: only a small sign
      av.solo = { kind, at: this.time.now, heard: -1, step: -1, rig: null };
      if (mine && this.pose !== "sit") {
        const dx = this.partner?.sprite.visible ? this.partner.x - av.x : 0;
        this.dir = kind === "heart" && Math.abs(dx) > 6 && Math.abs(dx) < 130 ? (dx < 0 ? "left" : "right") : "down";
      }
      return;
    }
    if (e === "popcorn" && this.room?.id === "cinema-in") this.stage.popcorn(mine ? "me" : "mate", () => ({ x: av.x, y: av.y, depth: av.sprite.depth, visible: av.sprite.visible }));
    const t = this.add.text(av.x + av.side * 13, av.y - (av.side ? 14 : FRAME_H + 12), EMOJI[e] ?? "✨", { fontSize: "11px" }).setOrigin(0.5, 1).setDepth(9700).setResolution(4).setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 200, ease: "Back.easeOut" });
    this.tweens.add({ targets: t, y: t.y - (av.side ? 6 : 15), alpha: 0, delay: 700, duration: 1500, ease: "Sine.easeIn", onUpdate: () => (t.x = av.x + av.side * 13), onComplete: () => t.destroy() });
    audio.play("pop");
  }
  private hint(av: Avatar, kind: Solo) {
    const fx: Partial<Record<Solo, Fx>> = { heart: "hearts", laugh: "ha", sparkle: "spark", flower: "petals", shy: "hearts", sad: "tear", sleepy: "zz" }, f = fx[kind];
    if (f) playFx(this, f, av.x, av.y - 28, f === "petals" ? 7 : f === "spark" ? 6 : 2, Math.floor(this.time.now));
    audio.play(kind === "heart" ? "heart" : "pop");
  }
  /** Laughing, waving, being shy: the pose for this frame, unless the body is needed for something else. */
  private express(av: Avatar, time: number, busy: boolean, sit: boolean, dir: Dir, near: Avatar | undefined, role: Role): Act | null {
    const s = av.solo;
    if (!s) return null;
    const t = time - s.at, up = sit && dir === "up";
    if (busy || t >= soloLength(s.kind)) { av.solo = null; return null; }
    const dx = near?.sprite.visible ? near.x - av.x : 0, toward = Math.abs(dx) > 6 && Math.abs(dx) < 130 ? (Math.sign(dx) as -1 | 1) : 0;
    const step = Math.floor(t / 50) * 50;
    if (step !== s.step) { s.step = step; s.rig = solo(s.kind, step, { up, sit, toward }); }
    SOLO_CUES[s.kind].forEach((c, i) => {
      if (c.at <= s.heard || c.at > t || t - c.at > 700 || (up && c.fx === "tear")) return;
      if (c.fx) playFx(this, c.fx, av.x + (c.fx === "fly" ? toward * 8 : c.x ?? 0), av.y + (c.y ?? 0) + (sit ? 3 : 0), c.n ?? 1, Math.floor(s.at) + i, c.fx === "fly" && toward ? { x: near!.x - toward * 5, y: near!.y - 18 } : null);
      if (c.sfx) audio.play(c.sfx === "laugh" || c.sfx === "giggle" ? (role === "host" ? "laugh" : "giggle") : c.sfx);
    });
    s.heard = t;
    const depth = av.y + (sit ? (up ? 2 : 9) : 0);
    return s.rig && { rig: s.rig, at: { far: depth - 0.4, body: depth, near: depth + 0.4 }, ground: !sit };
  }

  private burst(x: number, y: number, key: string, n: number) {
    for (let i = 0; i < n; i++) {
      const s = this.add.image(x + (Math.random() - 0.5) * 18, y, key).setDepth(9700).setAlpha(0);
      this.tweens.add({ targets: s, alpha: { from: 1, to: 0 }, y: key === "drop" ? y + 14 : y - 16 - Math.random() * 18, x: s.x + (Math.random() - 0.5) * 20, delay: i * 70, duration: 1200, ease: "Sine.easeOut", onComplete: () => s.destroy() });
    }
  }

  /* --------------------------------------------------------------- couple */

  private toggleSit(): "sat" | "stood" | "busy" {
    if (this.link) { this.b.reaction.leave(); this.wrapUp(); }
    const { x, y } = this.me;
    if (this.pose === "sit") {
      const to = nearestFree(this.seat?.stand ?? { x, y });
      this.me.x = to.x; this.me.y = to.y; this.me.glideFrom(x, y);
      this.pose = "none"; this.seat = null;
      this.b.wake();
      return "stood";
    }
    if (this.pose !== "none") return "busy";
    if (this.room?.id === "cinema-in") return this.takeSeat();
    const p = this.b.partner;
    this.seat = seatNear({ x, y }, p?.online && p.pose === "sit" ? p : null);
    if (this.seat) { this.me.x = this.seat.x; this.me.y = this.seat.y; this.me.glideFrom(x, y); this.dir = this.seat.dir; }
    else this.dir = "down";
    this.pose = "sit";
    audio.play("sit");
    this.b.wake();
    return "sat";
  }

  private sitOn(seat: Seat) {
    const { x, y } = this.me;
    this.seat = seat; this.me.x = seat.x; this.me.y = seat.y; this.me.glideFrom(x, y); this.dir = seat.dir;
    this.pose = "sit";
    audio.play("sit");
    this.b.wake();
  }
  /** In the cinema, Sit means "go to your seat": beside them on the love sofa when possible. */
  private takeSeat(): "sat" | "busy" {
    if (this.walk) return "sat";
    const p = this.b.partner, mate = p?.online && p.pose === "sit" && roomAt(p) === this.room ? p : null;
    const free = (s: Seat) => !mate || Math.hypot(s.x - mate.x, s.y - mate.y) > 6;
    const seats = ROOMS["cinema-in"].seats, love = seats.filter((s) => s.id.startsWith("m-love"));
    const mine = love.find((s) => s.id === LOVE_SEATS[this.b.me.role])!;
    // Standing right behind a particular seat means that one; otherwise your side of the sofa.
    const seat = seatNear(this.me, mate, 15) ?? [mine, ...love].find(free) ?? seatNear(this.me, mate, Infinity);
    if (!seat) return "busy";
    const path = pathToSeat(this.me, seat);
    const end = path?.[path.length - 1];
    if (path && end && Math.hypot(end.x - this.me.x, end.y - this.me.y) > 2) { this.walk = { pts: path, seat }; this.b.wake(); }
    else this.sitOn(seat);
    return "sat";
  }
  /** The walk to the seat, at strolling pace, so the other screen sees it too. */
  private stroll(delta: number) {
    const walk = this.walk!;
    let step = (SPEED * 1.2 * Math.min(delta, 250)) / 1000;
    while (step > 0 && walk.pts.length) {
      const to = walk.pts[0], dx = to.x - this.me.x, dy = to.y - this.me.y, d = Math.hypot(dx, dy);
      if (d <= step) { this.me.x = to.x; this.me.y = to.y; step -= d; walk.pts.shift(); continue; }
      this.me.x += (dx / d) * step; this.me.y += (dy / d) * step; step = 0;
      this.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    }
    this.moving = true;
    this.footsteps(delta);
    if (!walk.pts.length) { this.walk = null; this.moving = false; this.sitOn(walk.seat); }
  }
  /** Once seated, a narrow screen settles on the film instead of following the player. */
  private cinemaCamera(dt: number) {
    if (this.room?.id !== "cinema-in") return;
    const cam = this.cameras.main, r = this.room, want = this.settled && cam.width / cam.zoom < r.w + 12;
    if (want !== this.centred) {
      this.centred = want;
      const x = cam.scrollX;
      if (want) cam.stopFollow(); else { cam.startFollow(this.me.sprite, true, 0.12, 0.12, 0, 10); cam.scrollX = x; }
    }
    if (want) cam.scrollX += (r.x + CINEMA_SCREEN.x + CINEMA_SCREEN.w / 2 - cam.width / 2 - cam.scrollX) * (1 - Math.exp(-6.32 * dt));
  }
  /** Where the in-world screen is on the page, so the video can be laid exactly over it. */
  private publishScreen() {
    const link = this.b.cinema;
    let rect = null;
    if (this.room?.id === "cinema-in") {
      const cam = this.cameras.main, v = cam.worldView, r = this.room;
      rect = { x: (r.x + CINEMA_SCREEN.x - v.x) * cam.zoom, y: (r.y + CINEMA_SCREEN.y - v.y) * cam.zoom, w: CINEMA_SCREEN.w * cam.zoom, h: CINEMA_SCREEN.h * cam.zoom };
    }
    const old = link.rect;
    if (!rect ? !old : old && Math.abs(old.x - rect.x) < 0.5 && Math.abs(old.y - rect.y) < 0.5 && old.w === rect.w && old.h === rect.h) return;
    link.rect = rect;
    link.onFrame();
  }

  /** It ended, for whatever reason: both are ordinary walkers again, standing somewhere sensible. */
  private wrapUp() {
    const shot = this.acting, { x, y } = this.me;
    this.acting = null; this.link = null; this.push = 0;
    audio.endSong();
    if (!shot) return;
    this.pose = "none";
    const { kind, stage } = shot.duet, seated = shot.me.act?.ground === false;
    if (seated || (kind === "comfort" && shot.t > lengthOf(kind, stage) - 500)) {
      // They stay next to each other, until somebody feels like walking. Stopping early does not push anybody off a bench.
      const far = (s: Point) => Math.hypot(s.x - x, s.y - y), seat = seatsHere(this.me).filter((s) => far(s) < 9).sort((a, b) => far(a) - far(b))[0] ?? null;
      this.seat = seat; this.pose = "sit"; this.dir = seat?.dir ?? "down";
      if (seat) { this.me.x = seat.x; this.me.y = seat.y; this.me.glideFrom(x, y); }
    } else {
      const to = nearestFree(this.me);
      this.me.x = to.x; this.me.y = to.y; this.me.glideFrom(x, y);
    }
    this.b.wake();
  }
  /** Sitting, or leaning on somebody on the same bench: the film, the stars and the camera treat both alike. */
  private get settled() {
    return this.pose === "sit" || (this.pose.startsWith("comfort-") && this.acting?.me.act?.ground === false);
  }
  /** Whoever opens a door while walking hand in hand goes first; the other one follows. */
  private goFirst() {
    if (this.link && !this.link.leads) this.b.reaction.takeLead();
  }
  /** Adds or removes the rose in somebody's hair, on the walking sheet too. */
  private dress(av: Avatar, key: string, look: Appearance, wear: boolean) {
    if (av.wear === wear) return;
    av.wear = wear;
    makeCharacterSheet(this, key, look, wear);
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    av.sprite.setTexture(key, 0);
  }

  /* ----------------------------------------------------------------- loop */

  update(time: number, delta: number) {
    const b = this.b, dt = Math.min(delta, 50) / 1000, now = b.now();
    this.lookUp(dt);
    this.makeRoom(dt);
    if (b.world !== this.seen) this.applyWorld(b.world);
    const p = b.partner, sameRoom = !!p && p.online && roomAt(p) === this.room;

    // --- input
    const typing = ["INPUT", "TEXTAREA"].includes((document.activeElement?.tagName ?? "").toUpperCase());
    let ix = 0, iy = 0;
    if (!typing && !b.uiOpen) {
      const k = this.keys;
      if (k.left.isDown || k.a.isDown) ix -= 1;
      if (k.right.isDown || k.d.isDown) ix += 1;
      if (k.up.isDown || k.w.isDown) iy -= 1;
      if (k.down.isDown || k.s.isDown) iy += 1;
    }
    if (b.joystick.x || b.joystick.y) { ix = b.joystick.x; iy = b.joystick.y; }
    const wantsMove = !b.uiOpen && Math.abs(ix) + Math.abs(iy) > 0.15;

    // --- shared reactions: one plan and one clock for both screens
    const shot = this.acts.frame(now, this.me, this.partner?.sprite.visible ? this.partner : null);
    const linked = shot?.phase === "link", staged = !!shot && !linked, leads = linked && shot.leads;
    if (!shot && this.acting) this.wrapUp();
    if (shot && this.acting?.duet.id !== shot.duet.id) { this.link = null; this.me.solo = null; this.push = wantsMove ? -900 : 0; b.wake(); }
    this.acting = shot;
    if (staged) {
      this.seat = null; this.walk = null;
      this.pose = shot.phase === "act" ? `${shot.duet.kind}-${shot.side}` : "none";
      // A fresh press walks away and ends it for both. A key still held from before does not count.
      this.push = wantsMove ? this.push + Math.min(delta, 50) : 0;
      if (this.push > 160) b.reaction.leave();
    } else if (linked) {
      const at = this.partner?.sprite.visible ? { x: this.partner.x - this.me.x, y: this.partner.y - this.me.y } : { x: leads ? 11 : -11, y: 0 }, k = leads ? 1 : -1;
      this.link ??= { leads, ox: at.x * k, oy: at.y * k, lost: 0, doubt: 0 };
      if (this.link.leads !== leads) Object.assign(this.link, { leads, ox: -this.link.ox, oy: -this.link.oy });
      this.pose = leads ? "link-a" : "link-b"; this.seat = null; this.walk = null;
      // Either of them can lead: whoever starts walking.
      if (!leads && wantsMove && !p?.moving) b.reaction.takeLead();
      // Through a door hand in hand: the follower arrives right beside.
      if (!leads && p?.online && roomAt(p) !== this.room) { const s = nearestFree({ x: p.x + 11, y: p.y }); this.teleport(s.x, s.y, p.dir); }
      this.link.lost = sameRoom ? 0 : this.link.lost + delta;
      if (this.link.lost > 6000 || performance.now() - b.syncedAt > 9000) b.reaction.leave();
    } else {
      if (this.pose === "work" && (time > this.workUntil || wantsMove)) this.pose = "none";
      if (this.pose === "sit" && wantsMove) this.toggleSit();
    }

    const wasMoving = this.moving;
    this.moving = false;
    const free = leads || (!shot && this.pose === "none");
    if (this.walk && (wantsMove || this.pose !== "none")) this.walk = null;
    if (staged) {
      const m = shot.me;
      this.me.x = m.x; this.me.y = m.y; this.dir = m.dir; this.moving = m.moving;
      if (m.moving) this.footsteps(delta);
    } else if (this.walk) this.stroll(delta);
    else if (free && wantsMove) {
      const len = Math.hypot(ix, iy) || 1, mag = Math.min(1, len), x0 = this.me.x, y0 = this.me.y;
      // Small fixed steps: a slow phone walks exactly as fast as a fast one, and never through a wall.
      for (let left = Math.min(delta, 250) / 1000; left > 0; left -= 0.03) {
        const d = (SPEED * mag * Math.min(left, 0.03)) / len, vx = ix * d, vy = iy * d;
        if (!blocked({ x: this.me.x + vx, y: this.me.y })) this.me.x += vx;
        if (!blocked({ x: this.me.x, y: this.me.y + vy })) this.me.y += vy;
      }
      this.moving = Math.abs(this.me.x - x0) + Math.abs(this.me.y - y0) > 0.01;
      this.dir = Math.abs(ix) > Math.abs(iy) ? (ix > 0 ? "right" : "left") : iy > 0 ? "down" : "up";
      this.footsteps(delta);
    }

    // --- cinema: who is here, who sits, and where words may appear
    const link = b.cinema, here = this.room?.id === "cinema-in", showing = !!link.view?.show;
    link.inside = here;
    link.mateInside = !!p?.online && roomAt(p)?.id === "cinema-in";
    link.mateSeated = link.mateInside && plainPose(p!.pose) === "sit";
    link.seated = here && this.settled;
    const wide = this.cameras.main.width / this.cameras.main.zoom >= 300;
    const talk = (a: Avatar, seated: boolean) => {
      const watching = here && showing && seated;
      a.side = watching ? (a.x < ROOMS["cinema-in"].x + 160 ? -1 : 1) : 0;
      a.hush = watching && !wide;
      a.ceiling = CINEMA_SCREEN.y + CINEMA_SCREEN.h + 2;
    };
    talk(this.me, this.settled);
    if (this.partner) talk(this.partner, sameRoom && plainPose(p!.pose) === "sit");
    const dancing = staged && shot.duet.kind === "dance", film = here && showing;
    audio.duck(film || (dancing && audio.songOn));
    if (dancing && shot.t >= 0 && !film) audio.song(shot.t);

    const gentle = getPrefs().calm;
    // --- partner
    if (p !== this.trailed) { this.trailed = p; if (p) this.trail.push(p.x, p.y, performance.now()); }
    if (p && (sameRoom || staged)) {
      const key = JSON.stringify([p.name, p.appearance]);
      if (!this.partner || this.partnerKey !== key) {
        this.partner?.destroy();
        this.partnerKey = key;
        makeCharacterSheet(this, "char-partner", p.appearance);
        this.textures.get("char-partner").setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.partner = new Avatar(this, "char-partner", p.name, p.x, p.y, false, p.appearance);
        this.lastEmoteAt = p.emoteAt; // don't replay old emotes
      }
      const av = this.partner, theirs = other(b.me.role), pose = plainPose(p.pose);
      const appeared = !av.sprite.visible;
      // The reunion: the first time you find each other in a while, a few hearts rise between you.
      if (appeared && Math.hypot(p.x - this.me.x, p.y - this.me.y) < 90 && time - this.reunionAt > 180_000) {
        this.reunionAt = time;
        this.burst((p.x + this.me.x) / 2, Math.min(p.y, this.me.y) - 24, "heart", gentle ? 3 : 9);
      }
      av.setShown(true);
      this.dress(av, "char-partner", p.appearance, wearsBloom(b.reaction.view, theirs, now));
      let frame: string, dir = p.dir, act: Act | null = null;
      if (staged) {
        const m = shot.mate;
        av.x = m.x; av.y = m.y; dir = m.dir; act = m.act;
        frame = av.frameFor("none", dir, m.moving, now);
      } else if (leads) {
        this.followOffset(this.me, this.dir, dt, p.x - this.me.x);
        const { ox, oy } = this.link!;
        av.x = this.me.x + ox; av.y = this.me.y + oy;
        dir = this.dir; frame = av.frameFor("none", dir, this.moving, now);
        act = this.acts.linked("mate", now, dir, this.moving, av, { x: -ox, y: -oy });
      } else {
        const d = Math.hypot(p.x - av.x, p.y - av.y);
        let walking = false;
        if (d > 140 || appeared) { av.x = p.x; av.y = p.y; this.trail.clear(); this.trail.push(p.x, p.y, performance.now()); }
        else if (pose === "sit" && d > 3) { const ox = av.x, oy = av.y; av.x = p.x; av.y = p.y; av.glideFrom(ox, oy); this.trail.clear(); this.trail.push(p.x, p.y, performance.now()); }
        else {
          const at = this.trail.at(performance.now()) ?? { x: p.x, y: p.y, moving: false };
          // Still eased a little, so a late update never shows as a jump.
          const k = 1 - Math.pow(0.000001, dt); av.x += (at.x - av.x) * k; av.y += (at.y - av.y) * k;
          walking = at.moving;
        }
        frame = av.frameFor(pose, dir, pose !== "sit" && (p.moving || walking), linked ? now : time);
        if (linked) act = this.acts.linked("mate", now, dir, p.moving, av, { x: this.link!.ox, y: this.link!.oy });
      }
      act ??= this.express(av, time, !!shot || p.moving, pose === "sit", dir, this.me, theirs);
      av.render(frame, staged ? "none" : pose, dir, time, dt, !shot && !(here && showing && pose === "sit"), act);
      this.tint(av);
      if (p.emoteAt > this.lastEmoteAt && p.emote) { this.lastEmoteAt = p.emoteAt; this.showEmote(false, p.emote); }
    } else this.partner?.setShown(false);

    // --- me
    this.dress(this.me, "char-me", b.me.appearance, wearsBloom(b.reaction.view, b.me.role, now));
    let act = staged ? shot.me.act : null;
    if (linked && this.partner?.sprite.visible) {
      if (!leads) {
        this.followOffset(this.partner, p!.dir, dt);
        this.me.x = this.partner.x + this.link!.ox; this.me.y = this.partner.y + this.link!.oy;
        this.dir = p!.dir; this.moving = p!.moving;
        if (this.moving) this.footsteps(delta);
      }
      const k = leads ? 1 : -1;
      act = this.acts.linked("me", now, this.dir, this.moving, this.me, { x: this.link!.ox * k, y: this.link!.oy * k });
    }
    act ??= this.express(this.me, time, !!shot || this.moving, this.pose === "sit", this.dir, this.partner, b.me.role);
    const frame = this.me.frameFor(shot ? "none" : this.pose, this.dir, this.moving, shot ? now : time);
    const gap = this.partner?.sprite.visible ? Math.hypot(this.partner.x - this.me.x, this.partner.y - this.me.y) : 999;
    this.me.render(frame, shot ? "none" : this.pose, this.dir, time, dt, gap > 44 && gap < 900 && !(showing && link.seated), act);
    this.tint(this.me);
    if (b.probe) b.probe = { at: Date.now(), id: shot?.duet.id ?? 0, kind: shot?.duet.kind ?? null, phase: shot?.phase ?? "free", t: shot ? Math.round(shot.t) : 0, me: [this.me.x, this.me.y], mate: this.partner?.sprite.visible ? [this.partner.x, this.partner.y] : null };
    if (this.moving !== wasMoving) b.wake();

    // --- zones and HUD
    this.cullTimer += delta;
    if (this.cullTimer > 150) { this.cullTimer = 0; if (!this.room) this.cull(); }
    this.zoneTimer += delta;
    if (this.zoneTimer > 200) {
      this.zoneTimer = 0;
      const z = this.zoneNow();
      if (z !== this.lastZone) { this.lastZone = z; b.onZone(z); }
      this.soundscape();
    }
    b.local = { x: this.me.x, y: this.me.y, dir: this.dir, moving: this.moving, pose: this.pose, zone: this.lastZone || this.zoneNow() };
    const bothSitting = this.settled && sameRoom && plainPose(p!.pose) === "sit" && gap < 60;
    const star = this.room?.id === "vista" ? shootingStar(b.serverNow()) : null;
    b.hud = { action: actionAt(this.me), near: sameRoom && gap <= 56, sitting: this.pose === "sit", bothSitting, linked, playing: staged ? shot.duet.kind : null, canSit: this.pose === "none" && !!seatNear(this.me, p?.online && p.pose === "sit" ? p : null, 40), star: star?.recent ? star.id : 0 } satisfies HudState;

    if (!document.hidden) this.environment(time, delta, dt, bothSitting, star);
    this.cinemaCamera(dt);
  }

  /** `seen`: how far to the side the other screen says the follower is. */
  private followOffset(leader: Point, dir: Dir, dt: number, seen = 0) {
    const l = this.link!, here = l.ox < 0 ? -1 : 1;
    // A quick turn can be missed between two syncs. If both screens disagree for a while, the follower's own one is right.
    l.doubt = Math.abs(seen) > 6 && Math.sign(seen) !== here ? l.doubt + dt : 0;
    const t = linkTarget(leader, dir, l.doubt > 0.7 ? (-here as 1 | -1) : here), k = 1 - Math.pow(0.0008, dt);
    // When they do change sides, the follower passes behind the leader instead of through them.
    const cross = t.x !== 0 && Math.sign(t.x) !== here && Math.abs(l.ox) > 1 ? (blocked({ x: leader.x, y: leader.y - 8 }) ? 7 : -9) : 0;
    l.ox += (t.x - l.ox) * k; l.oy += (t.y + cross - l.oy) * k;
  }
  private tint(a: Avatar) {
    a.tint(this.room?.id === "vista" ? 0xb9bdf2 : null);
  }
  private footsteps(delta: number) {
    this.stepTimer += delta;
    if (this.stepTimer < 270) return;
    this.stepTimer = 0;
    audio.play("step");
    if (this.room) return;
    const s = this.add.image(this.me.x + (Math.random() - 0.5) * 5, this.me.y, "dust").setDepth(this.me.y - 2).setAlpha(0.6);
    this.tweens.add({ targets: s, y: s.y - 4, alpha: 0, scale: 1.8, duration: 420, onComplete: () => s.destroy() });
  }
  private soundscape() {
    const z = this.lastZone;
    const a: Ambience = z === "vista" || z === "pier" || z === "arrival" ? "sea" : z === "gallery" || (z === "home-in" && this.b.world.home.fire) ? "fire" : !this.room && this.night > 0.4 ? "night" : "none";
    audio.ambience(a);
  }

  private environment(time: number, delta: number, dt: number, bothSitting: boolean, star: ReturnType<typeof shootingStar> | null) {
    const b = this.b, view = this.cameras.main.worldView, room = this.room;

    // guidance arrows float only where the shared activity needs somebody
    const spots: Point[] = [];
    const c = b.world.cafe, g = b.world.garden;
    if (room?.id === "cafe-in" && c.recipe) {
      const x = ROOMS["cafe-in"].x;
      if (c.step >= TASK_STEPS || (!c.a && c.b !== b.me.role)) spots.push({ x: x + 126, y: 58 });
      if (c.step >= TASK_STEPS || (!c.b && c.a !== b.me.role)) spots.push({ x: x + 202, y: 58 });
    }
    if (room?.id === "gallery" && b.bookshop.view) {
      const sv = b.bookshop.view;
      const myHand = sv.hands[b.me.role];
      const paying = sv.customers.some((cu) => cu.phase === "at_register");
      if (paying && (b.me.role === "host" || !sv.customers.some((cu) => cu.phase === "waiting"))) {
        spots.push({ x: COUNTER_ANCHORS.register.x, y: 74 });
      }
      if (myHand?.items.length) {
        const match = findMatchingCustomer(sv, myHand);
        if (match) {
          if (match.wantWrap && !myHand.wrapped) spots.push({ x: GALLERY.x + 160, y: 100 });
          else spots.push({ x: COUNTER_ANCHORS.parcel.x, y: 84 });
        } else {
          const need = sv.customers.find((cu) => cu.phase === "waiting" || cu.phase === "browsing");
          const miss = need?.items.find((id) => !myHand.items.includes(id));
          if (miss) {
            const sp = SHOP_SPOTS.find((q) => q.id === ITEM_BY_ID[miss].source);
            if (sp) spots.push({ x: sp.x - 18, y: sp.y - 24 });
          }
        }
      } else {
        const waiting = sv.customers.find((cu) => cu.phase === "waiting" || cu.phase === "browsing");
        if (waiting && (b.me.role === "guest" || !paying)) {
          const sp = SHOP_SPOTS.find((q) => q.id === ITEM_BY_ID[waiting.items[0]].source);
          if (sp) spots.push({ x: sp.x - 18, y: sp.y - 24 });
        }
      }
    }
    if (!room && !(g.plantedAt && g.day === tunisDay(b.serverNow()) && g.today[b.me.role]) && !(g.dug === b.me.role && !g.plantedAt)) spots.push({ x: TREE_PLOT.x, y: TREE_PLOT.y - 24 - treeStage(g) * 13 });
    this.arrows.forEach((s, i) => { const q = spots[i]; s.setVisible(!!q); if (q) s.setPosition(q.x, Math.round(q.y + Math.sin(time / 260) * 2)); });

    // light
    const now = new Date();
    const real = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    const hour = b.midnight.celebration || (b.midnight.nightfall && b.local.zone === "hill") ? 0 : b.hourOverride ?? real;
    const { c: ambient, night } = skyAt(hour);
    this.night = night;
    for (const role of ["host", "guest"] as const) this.bridgeLamps[role].setTexture(b.midnight.lit[role] || b.midnight.celebration ? "lantern-on" : "lantern-off");
    const avatars: Light[] = [this.me, ...(this.partner?.sprite.visible ? [this.partner] : [])].map((a) => ({ x: a.x, y: a.y - 12, r: 30, c: "warm" as const, a: 0.42 }));
    if (!room) {
      const extra: Light[] = (["host", "guest"] as const).filter((r) => b.midnight.lit[r] || b.midnight.celebration).map((r) => ({ x: this.bridgeLamps[r].x, y: 591, r: 52, c: "fire" as const, a: 0.9, flicker: 1 }));
      if (treeStage(g) >= 5) extra.push({ x: TREE_PLOT.x, y: TREE_PLOT.y - 40, r: 64, c: "warm", a: 0.7 });
      this.lightmap.draw(view, ambient, night, [...this.lamps, ...extra, ...avatars], time);
    } else if (room.id === "vista") this.lightmap.hide();
    else if (room.id === "cinema-in") {
      const c = b.cinema, fx = this.stage.update(time, delta, c.view, c.now(() => b.serverNow()), c.names, c.ended);
      this.lightmap.draw(view, fx.ambient, 1, [...fx.lights, ...avatars], time);
    } else {
      const l = ROOM_LIGHT[room.id], hx = ROOMS["home-in"].x, h = b.world.home;
      let extra: Light[] = room.id !== "home-in" ? [] : [
        ...(h.fire ? [{ x: hx + 144, y: 66, r: 104, c: "fire" as const, a: 0.95, flicker: 1.2 }] : []),
        ...(h.light === 1 ? [0, 1, 2, 3].map((i) => ({ x: hx + 40 + i * 70, y: 26, r: 62, c: "warm" as const, a: 0.6 })) : [{ x: hx + 212, y: h.light ? 34 : 40, r: 82, c: "warm" as const, a: 0.9, flicker: h.light ? 0.6 : 0 }]),
      ];
      if (room.id === "gallery") {
        const mePos = { x: this.me.x, y: this.me.y, visible: true };
        const matePos = this.partner?.sprite.visible ? { x: this.partner.x, y: this.partner.y, visible: true } : { x: 0, y: 0, visible: false };
        const players = b.me.role === "host" ? { host: mePos, guest: matePos } : { host: matePos, guest: mePos };
        extra = this.shopStage.update(time, delta, b.bookshop.view, b.now(), players);
      }
      this.lightmap.draw(view, l.ambient, 1, [...l.lights, ...extra, ...avatars], time);
    }

    if (room?.id === "vista") return this.nightSky(time, delta, bothSitting, star);
    if (room) return;

    const quality = graphics(), calm = getPrefs().calm;
    const stride = calm || quality === "Low" ? 3 : quality === "Balanced" ? 2 : 1;
    for (const h of this.halos) h.setAlpha(night * 0.55);
    this.marquee.forEach((s, i) => s.setVisible(!!b.cinema.view?.show && (Math.floor(time / 240) + (i >> 1)) % 2 === 0).setTint(i % 4 < 2 ? 0xfff6cf : 0xffb84f));
    for (let i = 0; i < this.fireflies.length; i++) {
      const f = this.fireflies[i];
      const visible = night > 0 && i % stride === 0 && f.ox > view.left - 16 && f.ox < view.right + 16 && f.oy > view.top - 10 && f.oy < view.bottom + 10;
      f.s.setVisible(visible);
      if (!visible) continue;
      f.p += dt;
      f.s.setPosition(Math.round(f.ox + Math.sin(f.p * 0.7) * 13), Math.round(f.oy + Math.cos(f.p * 0.9) * 8)).setAlpha(night * Math.max(0, Math.sin(f.p * 1.5)) * 0.95);
    }
    // Reflections share a rippling waterline, broken into short pixel bands.
    for (const q of this.glints) {
      const visible = night > 0 && q.ox >= view.left - 8 && q.ox <= view.right + 8 && q.oy >= view.top - 4 && q.oy <= view.bottom + 4;
      q.s.setVisible(visible);
      if (!visible) continue;
      const ripple = calm ? 0 : Math.sin(time / 690 + q.oy * 0.16 + q.p);
      q.s.setAlpha(night * (0.46 + ripple * 0.21)).setScale(ripple > 0.55 ? 2 : 1, 1)
        .setPosition(Math.round(q.ox + ripple * 2), Math.round(q.oy));
    }
    for (const f of this.fairy) if (f.visible) f.setAlpha(0.55 + 0.45 * Math.sin(time / 420 + f.x));
    if (this.boat) this.boat.setY(38 * TILE + 6 + Math.round(Math.sin(time / 900)));
    for (const m of this.butterflies) {
      m.p += dt;
      const day = night < 0.35;
      m.s.setVisible(day && !calm);
      if (day && !calm) m.s.setPosition(m.ox + Math.sin(m.p * 0.6) * 34 + Math.sin(m.p * 1.7) * 9, m.oy + Math.cos(m.p * 0.5) * 20 + Math.sin(m.p * 3.1) * 4).setTexture(`butterfly-${Math.floor(m.p * 7) % 2}`);
    }
    for (let i = 0; i < this.petals.length; i++) {
      const pt = this.petals[i], active = !calm && i % stride === 0;
      pt.s.setVisible(active);
      if (!active) continue;
      pt.ph += dt;
      pt.s.y += pt.vy * dt;
      pt.s.x += Math.sin(pt.ph * 1.3) * 10 * dt + 6 * dt;
      pt.s.rotation = Math.round(pt.ph * 1.2) * (Math.PI / 2);
      if (pt.s.y > view.bottom + 4 || pt.s.x > view.right + 8 || pt.s.y < view.top - 40 || pt.s.x < view.left - 40) pt.s.setPosition(view.left + Math.random() * view.width, view.top - 4 - Math.random() * 20);
    }

    // after midnight, small paper lanterns drift up over the hill
    this.idleTimer += delta;
    if (!calm && b.midnight.celebration && b.local.zone === "hill" && this.idleTimer > 620) {
      this.idleTimer = 0;
      const x = view.left + Math.random() * view.width, s = this.add.image(x, view.bottom + 8, "skylantern").setDepth(9100).setAlpha(0.95);
      this.tweens.add({ targets: s, y: view.top - 20, x: x + (Math.random() - 0.5) * 60, duration: 9000 + Math.random() * 5000, ease: "Sine.easeIn", onComplete: () => s.destroy() });
    }
  }

  private nightSky(time: number, delta: number, bothSitting: boolean, star: ReturnType<typeof shootingStar> | null) {
    this.stars.forEach((s, i) => s.setAlpha(0.35 + 0.65 * Math.abs(Math.sin(time / (900 + (i % 7) * 260) + i))));
    // Sitting side by side slowly draws a constellation. It is never announced as a goal.
    this.bothSince = bothSitting ? Math.min(60_000, this.bothSince + delta) : Math.max(0, this.bothSince - delta * 3);
    const g = this.sky.clear(), vx = ROOMS.vista.x, prog = Math.max(0, (this.bothSince - 2500) / 2100);
    for (let i = 0; i < HEART.length - 1; i++) {
      const [x0, y0] = HEART[i], [x1, y1] = HEART[i + 1], k = Math.max(0, Math.min(1, prog - i));
      if (prog > 0) { const a = Math.min(1, 0.25 + Math.max(0, prog - i + 1) * 0.4) * (0.75 + 0.25 * Math.sin(time / 500 + i)); g.fillStyle(0xfff3d0, a).fillRect(vx + x0 - 1, y0 - 1, 3, 3).fillStyle(0xffffff, a).fillRect(vx + x0 - 2, y0, 5, 1).fillRect(vx + x0, y0 - 2, 1, 5); }
      const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 3);
      for (let j = 1; j < n * k; j++) g.fillStyle(0xffc4da, 0.75).fillRect(vx + Math.round(x0 + ((x1 - x0) * j) / n), Math.round(y0 + ((y1 - y0) * j) / n), 1, 1);
    }
    if (star && star.k >= 0) {
      if (this.lastStar !== star.id) { this.lastStar = star.id; audio.play("star"); }
      const x = vx + 120 + hash2(star.id % 9973, 1, 84) * 260 - star.k * 110, y = 206 + hash2(star.id % 9973, 2, 84) * 46 + star.k * 46;
      for (let i = 0; i < 16; i++) g.fillStyle(i < 3 ? 0xffffff : 0xcfdcff, (1 - i / 16) * Math.sin(star.k * Math.PI)).fillRect(Math.round(x + i * 2.4), Math.round(y - i), i < 3 ? 2 : 1, i < 2 ? 2 : 1);
    }
  }
  private lastStar = 0;
}

function createGameBeforeM010(parent: HTMLElement, bridge: GameBridge): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#14122a",
    pixelArt: true,
    roundPixels: true,
    // One texture per batch: measured ~50% faster fragments than the 16-way shader on software and weak GPUs.
    render: { maxTextures: 1 },
    scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
    scene: [WorldScene],
    disableContextMenu: true,
    input: { keyboard: true, touch: true },
    audio: { noAudio: true },
    callbacks: { preBoot: (g) => g.registry.set("bridge", bridge) },
  });
}

/** M010: the game as it was, then the bedroom door and island atmosphere. */
export function createGame(...args: Parameters<typeof createGameBeforeM010>): ReturnType<typeof createGameBeforeM010> {
  const game = createGameBeforeM010(...args);
  attachM010(game);
  attachM018(game);
  return game;
}
