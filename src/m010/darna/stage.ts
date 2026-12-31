/**
 * The bed inside the running world. Adds a few layers to Darna and, after the world scene has drawn
 * its frame, stands in for whoever is in bed. Nothing in the scene is edited or permanently changed:
 * stop calling this and the island is exactly as before.
 *
 * Relies on these members of the world scene (verify them against the integrated source):
 * `me`, `partner`, `acting`, and the textures "room-home-in". See docs/M010_1.md.
 */
import type Phaser from "phaser";
import { audio } from "@/game/audio";
import type { Avatar } from "@/game/avatar";
import type { GameBridge } from "@/game/bridge";
import { canvas, type Ctx } from "@/game/pixels";
import { roomAt } from "@/game/rooms";
import { wearsBloom } from "@/lib/reactions";
import { DEMO_PEOPLE } from "../bedroom/link";
import { BREW_MS, otherRole, type ActKind, type Role } from "../bedroom/state";
import { line } from "../bedroom/words";
import { body, drawArms, drawBody, drawCover, drawPillow, drawTray, drawWindows, heart, makeCover, zed } from "./art";
import type { Director } from "./director";
import { HOME, nearBed } from "./geometry";
import { LIE_TOP, pose, running, type Pose, type Shared } from "./poses";

type World = Phaser.Scene & { me: Avatar; partner?: Avatar; acting?: unknown };
/** What the menu needs, published only when it changes. */
export type View = { inHome: boolean; near: boolean; room: { l: number; t: number; r: number; b: number } | null };

const KEYS = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"]);
/** The part of the room this layer paints on. */
const AREA = { x: 192, y: 16, w: 96, h: 112 };
const PANES = { x: 184, y: 8, w: 88, h: 34 };
const MULTIPLY = 2;
const ROLES: Role[] = ["host", "guest"];

export class BedStage {
  view: View = { inHome: false, near: false, room: null };
  private onView = new Set<() => void>();
  private bed: Phaser.Textures.CanvasTexture;
  private panes: Phaser.Textures.CanvasTexture;
  private table: Phaser.Textures.CanvasTexture;
  private images: Phaser.GameObjects.Image[];
  private tray: Phaser.GameObjects.Image;
  private shade: Phaser.GameObjects.Rectangle;
  private cover: HTMLCanvasElement;
  private held = new Set<string>();
  private auto = { x: 0, y: 0 };
  private pin: { x: number; y: number } | null = null;
  private dim = 0;
  private shut = 0;
  private spoken = "";
  private sounded = "";
  private painted = { bed: false, panes: false };
  /** Last repaint of the small canvases, and last look at where the canvas sits on the page. */
  private drawn = { bed: -1e9, page: -1e9 };
  private midnight: boolean;
  private off: (() => void)[] = [];

  constructor(private scene: World, private bridge: GameBridge, readonly director: Director) {
    if (!scene.me?.sprite || !scene.textures.exists("room-home-in")) throw new Error("world scene is not the expected one");
    const room = scene.textures.get("room-home-in").getSourceImage() as HTMLCanvasElement;
    this.cover = makeCover(room);
    const make = (key: string, w: number, h: number) => {
      if (scene.textures.exists(key)) scene.textures.remove(key);
      const t = scene.textures.createCanvas(key, w, h)!;
      t.setFilter(1 /* NEAREST */);
      return t;
    };
    this.bed = make("m010-bed", AREA.w, AREA.h);
    this.panes = make("m010-panes", PANES.w, PANES.h);
    this.table = make("m010-tray", 24, 18);
    this.images = [
      // Above the painted bed, below anybody walking in front of it.
      scene.add.image(HOME.x + AREA.x, AREA.y, "m010-bed").setOrigin(0).setDepth(112),
      scene.add.image(HOME.x + PANES.x, PANES.y, "m010-panes").setOrigin(0).setDepth(-6),
    ];
    this.tray = scene.add.image(0, 0, "m010-tray").setOrigin(0.5, 1).setVisible(false);
    this.shade = scene.add.rectangle(HOME.x + HOME.w / 2, HOME.h / 2, HOME.w, HOME.h, 0xffffff).setDepth(9001).setBlendMode(MULTIPLY).setVisible(false);
    this.midnight = bridge.midnight.celebration || bridge.midnight.nightfall;

    const key = (e: KeyboardEvent) => {
      const k = e.key?.toLowerCase();
      if (!KEYS.has(k)) return;
      const typing = ["INPUT", "TEXTAREA"].includes((document.activeElement?.tagName ?? "").toUpperCase());
      if (e.type === "keydown" && !typing) this.held.add(k); else this.held.delete(k);
    };
    const blur = () => this.held.clear();
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", blur);
    this.off.push(() => { window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); window.removeEventListener("blur", blur); });
  }

  subscribe = (f: () => void) => { this.onView.add(f); return () => void this.onView.delete(f); };

  /** Before the world scene updates: steer the ordinary walk. */
  before() {
    const b = this.bridge, { me, partner } = this.scene;
    const inHome = roomAt(me)?.id === "home-in";
    const stick = b.joystick !== this.auto && Math.abs(b.joystick.x) + Math.abs(b.joystick.y) > 0.15;
    const midnight = b.midnight.celebration || b.midnight.nightfall;
    const p = b.partner;
    const mate = p?.online && roomAt(p)?.id === "home-in" ? (partner?.sprite.visible ? { x: partner.x, y: partner.y } : { x: p.x, y: p.y }) : null;
    const out = this.director.frame({
      now: performance.now(),
      me: { x: me.x, y: me.y },
      inHome,
      partner: mate,
      // Scheduled events and shared reactions always win.
      interrupted: ("hold" in b && b.hold === true) || (midnight && !this.midnight) || !!this.scene.acting || !["none", "work"].includes(b.local.pose),
      manual: stick || this.held.size > 0,
      paused: b.uiOpen,
    });
    this.midnight = midnight;
    this.pin = out.pin;
    if (out.drive && !stick) {
      this.auto.x = out.drive.x;
      this.auto.y = out.drive.y;
      b.joystick = this.auto;
      b.wake();
    } else if (b.joystick === this.auto) b.joystick = { x: 0, y: 0 };
    if (out.working) b.scene?.working(true);
  }

  /** After the world scene has updated, before it is drawn. */
  after(time: number, delta: number) {
    const b = this.bridge, d = this.director, { me, partner } = this.scene;
    if (this.pin) {
      me.x = b.local.x = this.pin.x;
      me.y = b.local.y = this.pin.y;
      me.ox = me.oy = 0;
      b.local.moving = false;
      b.local.dir = "down";
    }
    const inHome = roomAt(b.local)?.id === "home-in";
    this.publish(inHome);
    const state = inHome ? d.state : null;
    this.ambience(state, delta);
    const now = d.serverNow();
    const act = state ? running(state, d.p, now) : null;
    const people = d.snap?.people ?? DEMO_PEOPLE;

    const poses: Pose[] = [];
    if (state) for (const r of ROLES) if (d.p[r] > 0) poses.push(pose(r, state, d.p[r], act, time));

    // --- the bed layer
    const c = this.bed.context;
    const brewed = state?.tray && now - state.tray.at >= BREW_MS ? state.tray : null;
    // Pixel art does not need 60 texture uploads a second.
    if (poses.length && time - this.drawn.bed >= 32) {
      this.drawn.bed = time;
      c.clearRect(0, 0, AREA.w, AREA.h);
      c.save();
      c.translate(-AREA.x, -AREA.y);
      const looks = (q: Pose) => (q.role === d.role ? b.me.appearance : (b.partner?.appearance ?? people[q.role].appearance));
      const figure = (q: Pose) => drawBody(c, body(looks(q), q, wearsBloom(b.reaction.view, q.role, now)), q.x, q.top, q.tilt);
      // Whoever leans in is drawn in front.
      const settled = poses.filter((q) => !q.climbing).sort((a, b) => Number(a.role === act?.by) - Number(b.role === act?.by));
      settled.forEach(figure);
      for (const q of settled) drawCover(c, this.cover, q.role === "host" ? 0 : 1, q.edge, q.x, LIE_TOP);
      settled.forEach((q) => drawArms(c, looks(q), q));
      for (const q of settled) if (q.pillow) drawPillow(c, q.pillow);
      if (act?.kind === "breakfast") drawTray(c, 235, 84, state!.tray?.item ?? "breakfast", time);
      else if (brewed && settled.some((q) => q.role === brewed.by)) drawTray(c, brewed.by === "host" ? 224 : 246, 84, brewed.item, time);
      poses.filter((q) => q.climbing).forEach(figure);
      this.particles(c, poses, act, time);
      c.restore();
      this.bed.refresh();
      this.painted.bed = true;
    } else if (!poses.length && this.painted.bed) {
      c.clearRect(0, 0, AREA.w, AREA.h);
      this.bed.refresh();
      this.painted.bed = false;
    }

    // --- the tray on the table, or in their hands on the way to bed
    const t = state?.tray;
    const served = !!t && act?.kind !== "breakfast" && !poses.some((q) => q.role === t.by && !q.climbing);
    this.tray.setVisible(served);
    if (t && served) {
      const tc = this.table.context;
      tc.clearRect(0, 0, 24, 18);
      drawTray(tc, 0, 4, t.item, time);
      this.table.refresh();
      if (d.carrying && t.by === d.role) this.tray.setPosition(me.x, me.y - 3).setDepth(me.y + 1);
      else this.tray.setPosition(HOME.x + 218, 147).setDepth(160);
    }

    // --- stand in for their avatars
    for (const q of poses) {
      const av = q.role === d.role ? me : partner;
      if (!av) continue;
      av.sprite.setAlpha(0);
      av.shadow.setVisible(false);
      (av as unknown as { puppet?: { hide(): void } }).puppet?.hide();
      const x = HOME.x + q.x, close = poses.length === 2 && Math.abs(poses[0].x - poses[1].x) < 19;
      const top = q.top + 2 - (close && q.role === "host" ? 8 : 0);
      av.label.setPosition(x, top);
      av.bubble?.setPosition(x, top - (close ? 17 : 9));
    }
    this.speak(state, now, me, partner);
    this.sounds(state?.act?.id, act);
  }

  private particles(c: Ctx, poses: Pose[], act: Shared, time: number) {
    for (const q of poses) {
      if (!q.asleep || q.climbing || act) continue;
      for (let i = 0; i < 3; i++) {
        const k = ((time + i * 800 + (q.role === "host" ? 0 : 400)) % 2400) / 2400;
        zed(c, Math.round(q.x + (q.role === "host" ? -9 : 6) + Math.sin(k * 6) * 2), Math.round(q.top - k * 26), Math.sin(k * Math.PI));
      }
    }
    if (!act || poses.length < 2) return;
    const hearts = (from: number, to: number, n: number) => {
      if (act.at < from || act.at > to) return;
      for (let i = 0; i < n; i++) {
        const k = ((act.at - from + i * (1800 / n)) % 1800) / 1800;
        heart(c, Math.round(247 + Math.sin(k * 5 + i * 2) * 8), Math.round(62 - k * 36), Math.sin(k * Math.PI));
      }
    };
    const every: Partial<Record<ActKind, [number, number, number]>> = {
      kiss: [1500, 5000, 4], hug: [1200, 9000, 3], forehead: [1700, 5500, 2], cuddle: [1500, 600_000, 2], hands: [2000, 600_000, 1],
      goodnight: [2200, 6000, 3], morning: [3300, 8000, 4], private: [1200, 13_000, 4], hair: [3000, 30_000, 1],
    };
    const h = every[act.kind];
    if (h) hearts(...h);
    if (act.kind === "pillowfight") {
      for (let i = 0; i < 16; i++) {
        const k = ((act.at + i * 187) % 1500) / 1500;
        c.fillStyle = "#ffffff";
        c.fillRect(Math.round(247 + Math.sin(i * 2.4) * 30 * k + Math.sin(k * 9 + i) * 2), Math.round(62 - Math.sin(k * 2.6) * 24 + k * 12 + (i % 3) * 3), 2, i % 2 ? 1 : 2);
      }
    }
    if (act.kind === "pillowtalk" && act.at > 900) {
      const who = Math.floor(act.at / 4500) % 2 ? otherRole(act.by) : act.by;
      const q = poses.find((x) => x.role === who)!;
      c.fillStyle = "#fff3e0";
      for (let i = 0; i < 3; i++) if (Math.floor(act.at / 300) % 4 > i) c.fillRect(Math.round(q.x - 4 + i * 4), Math.round(q.top - 2), 2, 2);
    }
  }

  /** Lights, curtains and rain for this room. All of it is absent until somebody changes it. */
  private ambience(state: Director["state"], delta: number) {
    const lights = state?.lights ?? 0, step = Math.min(1, delta / 450);
    this.dim += ((lights === 2 ? 1 : lights === 1 ? 0.5 : 0) - this.dim) * step;
    this.shade.setVisible(this.dim > 0.02);
    if (this.dim > 0.02) {
      const mix = (dark: number) => Math.round(255 + (dark - 255) * this.dim);
      this.shade.setFillStyle((mix(92) << 16) | (mix(88) << 8) | mix(150));
    }
    // `curtains` true (the default) is the room as it always was: open.
    this.shut += ((state && !state.curtains ? 1 : 0) - this.shut) * step;
    const shut = this.shut > 0.03 ? this.shut : 0, rain = !!state?.rain;
    if (!shut && !rain && !this.painted.panes) return;
    const c = this.panes.context;
    c.clearRect(0, 0, PANES.w, PANES.h);
    drawWindows(c, PANES.x, PANES.y, shut, rain, performance.now());
    this.panes.refresh();
    this.painted.panes = !!shut || rain;
  }

  private speak(state: Director["state"], now: number, me: Avatar, partner: Avatar | undefined) {
    if (!state) return;
    const said = line(state, now);
    const key = said ? `${said.who}:${said.text}:${state.act?.id ?? state.ask?.id ?? state.note?.at}` : "";
    if (key === this.spoken) return;
    this.spoken = key;
    if (!said) return;
    const mine = said.who === this.director.role;
    // One voice at a time above a small bed: the previous bubble makes way.
    const quiet = mine ? partner : me;
    quiet?.bubble?.destroy();
    if (quiet) quiet.bubble = undefined;
    (mine ? me : partner)?.say(said.text);
  }

  private sounds(id: string | undefined, act: Shared) {
    if (!act || !id) return;
    const cue: Partial<Record<ActKind, readonly [number, Parameters<typeof audio.play>[0]]>> = {
      kiss: [1500, "kiss"], hug: [500, "hug"], forehead: [1500, "kiss"], goodnight: [2200, "kiss"], morning: [3300, "kiss"],
      cuddle: [700, "heart"], hands: [600, "pat"], pillowfight: [200, "whoosh"], breakfast: [300, "pop"], wake: [300, "pat"], private: [1200, "heart"], hair: [700, "calm"],
    };
    const c = cue[act.kind];
    if (!c || act.at < c[0]) return;
    const beat = act.kind === "pillowfight" ? Math.floor(act.at / 650) : 0, key = `${id}:${beat}`;
    if (key === this.sounded) return;
    this.sounded = key;
    audio.play(c[1]);
  }

  private publish(inHome: boolean) {
    const near = inHome && nearBed(this.bridge.local);
    const clock = performance.now();
    if (this.view.inHome === inHome && this.view.near === near && clock - this.drawn.page < 200) return;
    this.drawn.page = clock;
    let room: View["room"] = null;
    if (inHome) {
      const cam = this.scene.cameras.main, v = cam.worldView, box = this.scene.game.canvas.getBoundingClientRect();
      const x = (wx: number) => Math.round(box.left + (wx - v.x) * cam.zoom), y = (wy: number) => Math.round(box.top + (wy - v.y) * cam.zoom);
      room = { l: x(HOME.x), t: y(0), r: x(HOME.x + HOME.w), b: y(HOME.h) };
    }
    const old = this.view;
    const same = old.inHome === inHome && old.near === near && (!room ? !old.room : !!old.room && Math.abs(old.room.r - room.r) < 4 && Math.abs(old.room.t - room.t) < 4);
    if (same) return;
    this.view = { inHome, near, room };
    this.onView.forEach((f) => f());
  }

  destroy() {
    this.off.forEach((f) => f());
    this.director.dispose();
    if (this.bridge.joystick === this.auto) this.bridge.joystick = { x: 0, y: 0 };
    // The scene may already be tearing its own objects down.
    try { [...this.images, this.tray, this.shade].forEach((o) => o.destroy()); } catch { /* gone with the game */ }
  }
}
