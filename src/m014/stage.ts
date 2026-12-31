/**
 * M014 in the running world, added from outside like M012: pooled images updated after the scene's
 * own update. If anything here throws, only this layer switches off; the game carries on.
 */
import type Phaser from "phaser";
import type { Avatar } from "@/game/avatar";
import type { GameBridge } from "@/game/bridge";
import { FRAME_H } from "@/game/character";
import { buildMap, TILE } from "@/game/map";
import { ROOMS, roomAt } from "@/game/rooms";
import { audio } from "@/game/audio";
import { graphics } from "@/m010/island/lite";
import { getPrefs } from "@/lib/prefs";
import { drawBoat, drawBouquet, drawCrown, drawFlower, drawGift, drawTeddy, FLOWER_H, FLOWER_W } from "./art";
import { m014, scene014, type Near } from "./link";
import { ahead, findPath, type P } from "./path";
import { chime } from "./sound";
import { BOAT, FLOWER_AT, FLOWER_IDS, GIFT_AT, GIFT_IDS, islandOpen, revealed, roseReady, SUMMIT, type FlowerId, type GiftId, type Progress } from "./state";
import { drawButterfly } from "@/m012/art";

type World = Phaser.Scene & { me: Avatar; partner?: Avatar };
type Img = Phaser.GameObjects.Image;
export const SKY_MS = 10 * 60_000;
const ADD = 1;
const TEDDY = { x: ROOMS["home-in"].x + 50, y: 134 };
const VASE = { x: ROOMS["home-in"].x + 222, y: 146 };
/** Lantern posts up the avenue, lit one by one from the bridge to the summit. */
const WAY: P[] = [41, 38, 34, 31, 27, 22, 19, 16, 13, 10, 7, 4].flatMap((ty, i) => [{ x: (i % 2 ? 27.6 : 32.4) * TILE, y: ty * TILE }]);

/** Where the butterfly leads next, from what is still undiscovered. */
export function nextGoal(me: Progress, mate: Progress, role: "host" | "guest"): { p: P; label: string } | null {
  const flower = FLOWER_IDS.find((f) => !me.flowers[f] && (f !== "rose" || roseReady(me)));
  if (flower) return { p: FLOWER_AT[flower], label: "garden" };
  if (Object.keys(me.stars).length < 7) return { p: SUMMIT, label: "summit" };
  const gift = role === "guest" ? GIFT_IDS.find((g) => !me.gifts[g]) : undefined;
  if (gift) return { p: GIFT_AT[gift], label: "gift" };
  return islandOpen(me, mate) ? { p: BOAT, label: "boat" } : null;
}

class Stage {
  private dead = false;
  private solid = buildMap().solid;
  private flowers = {} as Record<FlowerId, { img: Img; shine: Img; glow: Img; open: number; drawn: number }>;
  private gifts = {} as Record<GiftId, { img: Img; shine: Img; glow: Img }>;
  private motes: Img[] = []; private lanterns: Img[] = []; private stars: Img[] = []; private trail: { s: Img; life: number }[] = []; private steps: { s: Img; at: number }[] = [];
  private guide: Img; private guideGlow: Img; private friend: Img; private crowns: Img[] = [];
  private teddy: Img; private vase: Img; private boat: Img; private boatGlow: Img;
  private at: P | null = null; private path: P[] = []; private pathKey = ""; private pathAge = 0;
  private lit = -1; private nextTrail = 0; private lastStep: P = { x: 0, y: 0 }; private eventAt: number | null = null; private wasFinale = false;

  constructor(private scene: World, private b: GameBridge) {
    const tex = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
      if (scene.textures.exists(key)) return;
      const t = scene.textures.createCanvas(key, w, h)!;
      draw(t.context); t.refresh(); t.setFilter(1 /* NEAREST */);
    };
    for (const id of FLOWER_IDS) for (let i = 0; i < 4; i++) tex(`m14-${id}-${i}`, FLOWER_W, FLOWER_H, (c) => drawFlower(c, id, i));
    for (const id of GIFT_IDS) tex(`m14-gift-${id}`, 16, 16, (c) => drawGift(c, id));
    for (let i = 0; i < 4; i++) tex(`m12-fly-${i}`, 13, 11, (c) => drawButterfly(c, i));
    tex("m14-teddy", 16, 20, drawTeddy); tex("m14-bouquet", 16, 18, drawBouquet); tex("m14-crown", 14, 5, drawCrown); tex("m14-boat", 34, 21, drawBoat);
    const img = (x: number, y: number, key: string, depth: number) => scene.add.image(x, y, key).setDepth(depth).setVisible(false);
    const glow = (x: number, y: number, tint: number, scale = 1) => img(x, y, "halo", 9001).setBlendMode(ADD).setTint(tint).setScale(scale);
    for (const id of FLOWER_IDS) { const p = FLOWER_AT[id]; // `shine` adds the sprite's own colour back above the night, so a discovery reads in the dark.
      this.flowers[id] = { img: img(p.x, p.y, `m14-${id}-0`, p.y).setOrigin(0.5, 1).setScale(1.3), shine: img(p.x, p.y, `m14-${id}-0`, 9003).setOrigin(0.5, 1).setScale(1.3).setBlendMode(ADD), glow: glow(p.x, p.y - 14, 0xffd9a0, 1.1), open: 0, drawn: 0 }; }
    for (const id of GIFT_IDS) { const p = GIFT_AT[id]; this.gifts[id] = { img: img(p.x, p.y, `m14-gift-${id}`, p.y).setOrigin(0.5, 1), shine: img(p.x, p.y, `m14-gift-${id}`, 9003).setOrigin(0.5, 1).setBlendMode(ADD).setAlpha(0.45), glow: glow(p.x, p.y - 7, 0xffe0a0, 0.9) }; }
    for (let i = 0; i < 26; i++) this.motes.push(img(0, 0, "dot", 9250).setBlendMode(ADD));
    for (const p of WAY) this.lanterns.push(glow(p.x, p.y, 0xffb45e, 0.9));
    for (let i = 0; i < 36; i++) this.stars.push(img(((i * 137) % 100) / 100, ((i * 61) % 100) / 100, "glint", 9004).setBlendMode(ADD).setTint(i % 5 ? 0xdfe8ff : 0xffe0a0));
    for (let i = 0; i < 18; i++) this.trail.push({ s: img(0, 0, "dot", 9290).setBlendMode(ADD).setTint(0xffe9a8), life: 0 });
    for (let i = 0; i < 24; i++) this.steps.push({ s: img(0, 0, "petal", -4).setTint([0xff9ac0, 0xffffff, 0xffd27a][i % 3]), at: 0 });
    this.guide = img(0, 0, "m12-fly-0", 9300).setScale(1.35);
    this.guideGlow = glow(0, 0, 0xffe27a, 0.8);
    this.friend = img(0, 0, "m12-fly-0", 9298).setTint(0xffb4d0);
    this.crowns = [0, 1].map(() => img(0, 0, "m14-crown", 9400));
    this.teddy = img(TEDDY.x, TEDDY.y, "m14-teddy", TEDDY.y + 4).setOrigin(0.5, 1);
    this.vase = img(VASE.x, VASE.y, "m14-bouquet", VASE.y + 14).setOrigin(0.5, 1);
    this.boat = img(BOAT.x + 20, BOAT.y + 14, "m14-boat", BOAT.y).setOrigin(0.5, 1);
    this.boatGlow = glow(BOAT.x + 30, BOAT.y, 0xffc879, 1.1);

    const before = b.onMidnight;
    b.onMidnight = (m) => { before(m); this.eventAt = m.eventAt; };
    void m014.load(b).then(() => { this.eventAt ??= m014.get(b)?.eventAt ?? null; });
  }

  update(time: number, delta: number) {
    if (this.dead) return;
    try { this.draw(time, Math.min(delta, 50) / 1000); } catch (e) { this.dead = true; console.warn("[m014] layer switched off", e); }
  }

  private draw(time: number, dt: number) {
    const b = this.b, v = m014.get(b), now = b.serverNow(), calm = getPrefs().calm, me = this.scene.me;
    const room = roomAt(me)?.id ?? null, open = this.eventAt !== null && now >= this.eventAt, left = this.eventAt === null ? Infinity : this.eventAt - now;
    // During the show the sky belongs to the fireworks: nothing extra is drawn underneath them.
    this.sky(time, left, open, room ?? (b.finaleOpen ? "finale" : null), calm);
    const mine = open && revealed(v, now) ? v!.me : null, theirs = v?.mate ?? null;
    let near: Near = null;
    // Only what the camera can see is drawn; phones on the Low tier skip the extra light.
    const view = this.scene.cameras.main.worldView, low = graphics() === "Low";
    const seen = (p: P) => p.x > view.x - 40 && p.x < view.right + 40 && p.y > view.y - 40 && p.y < view.bottom + 40;
    const close = (p: P, r: number) => !room && Math.hypot(me.x - p.x, me.y - p.y) < r;

    for (const id of FLOWER_IDS) {
      const f = this.flowers[id], p = FLOWER_AT[id];
      // Together in the garden, one person's flower is open for both to see.
      const bloomed = !!mine?.flowers[id] || (!!theirs?.flowers[id] && !!b.partner?.online && Math.hypot(b.partner.x - p.x, b.partner.y - p.y) < 150);
      f.open += ((bloomed ? 3 : 0) - f.open) * Math.min(1, dt * (calm ? 8 : 1.8));
      const frame = Math.round(f.open);
      if (frame !== f.drawn) { f.drawn = frame; f.img.setTexture(`m14-${id}-${frame}`); f.shine.setTexture(`m14-${id}-${frame}`); }
      const visible = !!mine && seen(p);
      f.img.setVisible(visible);
      f.img.x = p.x + (calm ? 0 : Math.round(Math.sin(time / 800 + p.x) * 0.7));
      f.shine.setVisible(visible).setPosition(f.img.x, p.y).setAlpha(bloomed ? 0.65 : 0.3);
      // Closed buds breathe faintly so they can be found; open ones keep their own light.
      f.glow.setVisible(visible && !low).setAlpha((bloomed ? 0.55 : 0.25) + (calm ? 0 : Math.sin(time / 700 + p.y) * 0.1));
      if (mine && close(p, 20)) near = { kind: "flower", id };
    }
    for (const id of GIFT_IDS) {
      const g = this.gifts[id], p = GIFT_AT[id];
      // The key only appears once the other six have been found.
      const show = !!mine && !(b.me.role === "guest" ? mine : theirs!).gifts[id] && (id !== "key" || GIFT_IDS.every((x) => x === "key" || (b.me.role === "guest" ? mine : theirs!).gifts[x]));
      const visible = show && seen(p);
      g.img.setVisible(visible);
      g.img.y = p.y - (calm ? 0 : Math.round(Math.abs(Math.sin(time / 600 + p.x)) * 2));
      g.shine.setVisible(visible).setPosition(p.x, g.img.y);
      g.glow.setVisible(visible && !low).setAlpha(0.5 + (calm ? 0 : Math.sin(time / 500 + p.x) * 0.15));
      if (show && close(p, 24)) near = { kind: "gift", id };
    }
    const owner = b.me.role === "guest" ? mine : theirs;
    this.teddy.setVisible(!!open && !!owner?.gifts.teddy);
    this.vase.setVisible(!!open && !!owner?.gifts.bouquet);
    if (room === "home-in" && owner?.gifts.teddy && Math.hypot(me.x - TEDDY.x, me.y - TEDDY.y) < 34) near = { kind: "teddy", id: "teddy" };
    const sail = !!mine && !!theirs && islandOpen(mine, theirs);
    this.boat.setVisible(sail); this.boatGlow.setVisible(sail).setAlpha(0.4 + (calm ? 0 : Math.sin(time / 650) * 0.1));
    if (sail && close(BOAT, 40)) near = { kind: "boat", id: "boat" };
    if (mine && close(SUMMIT, 34)) near = { kind: "summit", id: "summit" };
    scene014.near.set(b, near);

    this.garden(time, mine, room, calm);
    this.companions(time, dt, mine, theirs, calm);
    this.follow(time, dt, mine, theirs, room, calm);
    // Closing the midnight letter is what lets the butterfly appear.
    if (this.wasFinale && !b.finaleOpen && open && v?.me && !v.me.letterAt) void m014.send(b, { type: "letter-seen" });
    this.wasFinale = b.finaleOpen;
  }

  /** The last ten minutes: stars, lanterns up the avenue, fireflies gathering on the hill. */
  private sky(time: number, left: number, open: boolean, room: string | null, calm: boolean) {
    const k = open ? 1 : left < SKY_MS ? 1 - left / SKY_MS : 0;
    const view = this.scene.cameras.main.worldView, low = graphics() === "Low", shown = Math.floor(k * this.stars.length * (low ? 0.35 : open ? 0.4 : 1));
    this.stars.forEach((s, i) => {
      const on = !room && k > 0 && i < shown;
      s.setVisible(on);
      if (on) s.setPosition(view.x + (((i * 137) % 100) / 100) * view.width, view.y + (((i * 61) % 100) / 100) * view.height * 0.55)
        .setAlpha(calm ? 0.45 : 0.3 + Math.sin(time / 600 + i * 2) * 0.2).setScale(i % 7 ? 0.5 : 0.8);
    });
    const lit = open ? WAY.length : k > 0 ? Math.min(WAY.length, Math.floor(k * (WAY.length + 1))) : 0;
    if (!open && this.lit >= 0 && lit > this.lit) { chime(lit); audio.play("tap"); }
    this.lit = lit;
    this.lanterns.forEach((l, i) => l.setVisible(!room && i < lit && l.y > view.y - 30 && l.y < view.bottom + 30 && l.x > view.x - 30 && l.x < view.right + 30).setScale(open ? 0.55 : 0.9).setAlpha((open ? 0.3 : 0.55) + (calm ? 0 : Math.sin(time / 130 + i * 1.7) * 0.04 + Math.sin(time / 900 + i) * 0.05)));
    // Fireflies spiral in toward the summit as midnight nears; afterwards a few keep watch.
    const n = k > 0 ? (open ? (low ? 0 : 6) : Math.ceil(k * this.motes.length * (low ? 0.5 : 1))) : 0;
    this.motes.forEach((m, i) => {
      const on = !room && i < n;
      m.setVisible(on);
      if (!on) return;
      const radius = 30 + (1 - k) * 260 + (i % 5) * 12, a = i * 2.4 + (calm ? 0 : time / (2600 + i * 90));
      m.setPosition(SUMMIT.x + Math.cos(a) * radius, SUMMIT.y + 40 + Math.sin(a * 1.3) * radius * 0.4).setTint(i % 3 ? 0xe6ff8f : 0xffe08a)
        .setAlpha(calm ? 0.6 : 0.4 + Math.sin(time / 300 + i) * 0.35);
    });
  }

  /** Once the whole garden is open it stays alive: blooms spring up where she walks. */
  private garden(time: number, mine: Progress | null, room: string | null, calm: boolean) {
    const me = this.scene.me, alive = !!mine?.flowers.rose && !room && !calm && me.x > 40 && me.x < 320 && me.y > 40 && me.y < 228;
    if (alive && Math.hypot(me.x - this.lastStep.x, me.y - this.lastStep.y) > 11) {
      this.lastStep = { x: me.x, y: me.y };
      const slot = this.steps.reduce((a, b) => (a.at < b.at ? a : b));
      slot.at = time; slot.s.setPosition(me.x + (time % 9) - 4, me.y + 1).setVisible(true);
    }
    for (const f of this.steps) if (f.s.visible) { const age = time - f.at; f.s.setAlpha(1 - age / 9000).setScale(Math.min(1.2, age / 300)); if (age > 9000) f.s.setVisible(false); }
  }

  private companions(time: number, dt: number, mine: Progress | null, theirs: Progress | null, calm: boolean) {
    const role = this.b.me.role, her = role === "guest" ? this.scene.me : this.scene.partner, hers = role === "guest" ? mine : theirs;
    const here = !!hers && !!her && (role === "guest" || !!this.b.partner?.online);
    this.friend.setVisible(here && hers!.companion && hers!.gifts.butterfly !== undefined);
    if (this.friend.visible) {
      const goal = { x: her!.x + Math.cos(time / 1300) * 15, y: her!.y - 28 + Math.sin(time / 700) * (calm ? 1 : 6) };
      const gap = Math.hypot(goal.x - this.friend.x, goal.y - this.friend.y);
      if (gap > 200) this.friend.setPosition(goal.x, goal.y);
      else this.friend.setPosition(this.friend.x + (goal.x - this.friend.x) * Math.min(1, dt * 3), this.friend.y + (goal.y - this.friend.y) * Math.min(1, dt * 3));
      this.friend.setTexture(`m12-fly-${Math.floor(time / (calm ? 320 : 110)) % 4}`);
    }
    [this.scene.me, this.scene.partner].forEach((a, i) => {
      const p = i === 0 ? mine : theirs, show = !!a && !!p?.crown && !!p.gifts.crown && a.sprite.visible;
      this.crowns[i].setVisible(show);
      if (show) this.crowns[i].setPosition(Math.round(a!.sprite.x), Math.round(a!.sprite.y - FRAME_H + 5)).setDepth(a!.sprite.depth + 0.1);
    });
  }

  /** The guide: flies a curve toward the next discovery, waits, and comes back for a straggler. */
  private follow(time: number, dt: number, mine: Progress | null, theirs: Progress | null, room: string | null, calm: boolean) {
    const me = this.scene.me;
    const goal = mine && theirs && mine.guide && mine.letterAt && !room && !this.b.finaleOpen ? nextGoal(mine, theirs, this.b.me.role) : null;
    if (!goal) { this.guide.setVisible(false); this.guideGlow.setVisible(false); this.at = null; }
    else {
      this.at ??= { x: me.x - 30, y: me.y - 70 };
      this.pathAge += dt;
      const key = `${goal.p.x},${goal.p.y}`;
      if (key !== this.pathKey || this.pathAge > 2) { this.pathKey = key; this.pathAge = 0; this.path = findPath(this.solid, TILE, me, goal.p); }
      const gap = Math.hypot(this.at.x - me.x, this.at.y - me.y), there = Math.hypot(me.x - goal.p.x, me.y - goal.p.y) < 46;
      // Near the goal it circles it. Too far ahead, it returns. Otherwise it stays a few steps in front.
      const aim = there ? { x: goal.p.x + Math.cos(time / 800) * 14, y: goal.p.y - 20 + Math.sin(time / 500) * 6 }
        : gap > 110 ? { x: me.x, y: me.y - 30 } : (() => { const q = ahead(this.path, me, 52); return { x: q.x, y: q.y - 22 }; })();
      const dx = aim.x - this.at.x, dy = aim.y - this.at.y, d = Math.hypot(dx, dy), step = Math.min(d, (d > 60 ? 120 : 75) * dt);
      const sway = calm ? 0 : Math.sin(time / 210) * 16 * dt;
      if (d > 0.5) { this.at.x += (dx / d) * step - (dy / d) * sway; this.at.y += (dy / d) * step + (dx / d) * sway; }
      const y = this.at.y + (calm ? 0 : Math.sin(time / 260) * 2.5);
      this.guide.setVisible(true).setPosition(this.at.x, y).setTexture(`m12-fly-${Math.floor(time / (calm ? 300 : d > 3 ? 80 : 190)) % 4}`).setFlipX(dx < 0);
      this.guideGlow.setVisible(true).setPosition(this.at.x, y).setAlpha(0.55);
      if (!calm && time > this.nextTrail) {
        this.nextTrail = time + 90;
        const t = this.trail.find((x) => x.life <= 0);
        if (t) { t.life = 1; t.s.setPosition(this.at.x, y + 3).setVisible(true); }
      }
    }
    for (const t of this.trail) if (t.life > 0) { t.life -= dt * 0.8; t.s.y += dt * 6; t.s.setAlpha(Math.max(0, t.life) * 0.7).setScale(0.6 * t.life + 0.2); if (t.life <= 0) t.s.setVisible(false); }
  }
}

export function attachM014(scene: Phaser.Scene, b: GameBridge) {
  try {
    const stage = new Stage(scene as World, b);
    const after = (time: number, delta: number) => stage.update(time, delta);
    scene.events.on("postupdate", after);
    scene.events.once("shutdown", () => scene.events.off("postupdate", after));
  } catch (e) { console.warn("[m014] not attached", e); }
}
