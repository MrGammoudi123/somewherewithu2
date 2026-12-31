/**
 * The living bedroom: turns the shared state and the server clock into one picture.
 * Both screens use the same clock and the same action start time, so they see the same moment.
 */
import type { Appearance } from "@/db/schema";
import { FRAME_H, FRAME_W, paintBackHair, paintHead, paintLegs, paintTorso, tones, type Eyes, type Mouth, type Pen, type View } from "@/game/character";
import { hash2 } from "@/game/map";
import { canvas, outline, R, rgb, shade, type Ctx } from "@/game/pixels";
import { BED, CAT, H, lightPool, paintCat, paintCurtains, paintLamps, paintRoom, paintSky, PILLOW, skyKind, W, WINDOW } from "./room-art";
import { BREW_MS, isHere, type BedroomState, type Role } from "./state";

export { CAT, H, W };

export type Look = { name: string; appearance: Appearance };
export type Frame = {
  state: BedroomState;
  people: Record<Role, Look>;
  /** Server time in ms. */
  now: number;
  /** Local hour of the day, decides what the window shows. */
  hour: number;
  lite: boolean;
};

const INK = rgb("#2a1f3d");
const ROLES: Role[] = ["host", "guest"];
const FLOOR: Record<Role, { x: number; y: number }> = { host: { x: 30, y: 122 }, guest: { x: 141, y: 112 } };
const BEDSIDE: Record<Role, number> = { host: 58, guest: 126 };
const STOVE = { x: 166, y: 102 };
const LYING = 50;
const SITTING = 38;
const MOVE_MS = 900;

/** One person's pose this frame. `x` is the middle of the body, `top` the top of the 28 px cell. */
type Pose = {
  kind: "bed" | "stand";
  x: number;
  top: number;
  view: View;
  flip: boolean;
  eyes: Eyes;
  mouth: Mouth;
  blush: number;
  /** Rows of the head lean sideways by this many pixels at the crown. */
  tilt: number;
  step: number;
  /** Hand positions in room pixels; `null` hides that arm. [left of screen, right of screen] */
  hands: [Point | null, Point | null];
};
type Point = [number, number];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

const sprites = new Map<string, HTMLCanvasElement>();
/** Head and body without arms, painted once per expression with the game's own brushes. */
function sprite(a: Appearance, p: Pose): HTMLCanvasElement {
  const legs = p.kind === "stand";
  const key = [a.skin, a.hair, a.hairStyle, a.outfit, a.accessory, legs, p.step, p.view, p.flip, p.eyes, p.mouth, p.blush].join("|");
  let cv = sprites.get(key);
  if (cv) return cv;
  const [made, c] = canvas(FRAME_W + 4, FRAME_H + 2);
  const P: Pen = (col, x, y, w, h) => R(c, col, 2 + (p.flip ? FRAME_W - x - w : x), 1 + y, w, h);
  const t = tones(a);
  if (legs) paintLegs(P, t, p.view, p.step, false);
  paintBackHair(P, a, t, p.view);
  paintTorso(P, t, p.view);
  paintHead(P, a, t, p.view, { eyes: p.eyes, mouth: p.mouth, blush: p.blush });
  outline(c, 0, FRAME_W + 4, FRAME_H + 2, INK, 230);
  cv = made;
  // Looks change rarely and expressions are few; the cap only guards against surprises.
  if (sprites.size > 160) sprites.clear();
  sprites.set(key, cv);
  return cv;
}

function arm(c: Ctx, from: Point, to: Point, cloth: string, skin: string, bend = 0) {
  const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + bend];
  const pts: Point[] = [];
  for (const [a, b] of [[from, mid], [mid, to]] as const) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let i = 0; i <= n; i++) pts.push([Math.round(lerp(a[0], b[0], i / n) - 1.5), Math.round(lerp(a[1], b[1], i / n) - 1.5)]);
  }
  for (const [x, y] of pts) R(c, "#2a1f3d", x - 1, y, 5, 3), R(c, "#2a1f3d", x, y - 1, 3, 5);
  for (const [x, y] of pts) R(c, cloth, x, y, 3, 3);
  for (const [x, y] of pts) R(c, shade(cloth, 0.22), x, y, 2, 1);
  R(c, "#2a1f3d", to[0] - 3, to[1] - 2, 6, 4);
  R(c, skin, to[0] - 2, to[1] - 1, 4, 3);
}

function drawBody(c: Ctx, look: Look, p: Pose) {
  const s = sprite(look.appearance, p);
  const x = Math.round(p.x - FRAME_W / 2 - 2), y = Math.round(p.top - 1);
  if (!p.tilt) return void c.drawImage(s, x, y);
  // A lean made of whole pixel rows stays crisp; a rotation would not.
  const neck = 15;
  for (let row = 0; row < s.height; row++) {
    const dx = row < neck ? Math.round(((neck - row) / neck) * p.tilt) : 0;
    c.drawImage(s, 0, row, s.width, 1, x + dx, y + row, s.width, 1);
  }
}

function drawArms(c: Ctx, look: Look, p: Pose) {
  const t = tones(look.appearance);
  const shoulder = p.top + 16;
  p.hands.forEach((to, i) => {
    if (!to) return;
    const side = i ? 1 : -1;
    arm(c, [p.x + side * 5, shoulder], [Math.round(to[0]), Math.round(to[1])], side > 0 ? t.clothD : t.cloth, look.appearance.skin);
  });
}

const resting = (p: Pose): [Point, Point] => (p.kind === "stand" ? [[p.x - 6, p.top + 20], [p.x + 6, p.top + 20]] : [[p.x - 8, p.top + 27], [p.x + 8, p.top + 27]]);

type Particle = { x: number; y: number; vx: number; vy: number; g: number; born: number; life: number; kind: "heart" | "feather" | "spark" };

export class BedroomScene {
  private room = paintRoom();
  private lightCv = canvas(W, H);
  private particles: Particle[] = [];
  private moved: Record<Role, { place: string; at: number; from: { x: number; y: number } }> = {
    host: { place: "", at: -1e9, from: FLOOR.host },
    guest: { place: "", at: -1e9, from: FLOOR.guest },
  };
  private purredAt = -1e9;
  private beat = "";
  private dim = -1;
  /** Where each head ended up, for the speech bubbles. */
  heads: Partial<Record<Role, Point>> = {};

  purr(t: number) {
    this.purredAt = t;
    this.spawn("heart", CAT.x + 5, CAT.y - 2, 3, t);
  }

  private spawn(kind: Particle["kind"], x: number, y: number, n: number, t: number) {
    for (let i = 0; i < n && this.particles.length < 70; i++) {
      const r = hash2(Math.floor(t), i, 77), q = hash2(i, Math.floor(t), 78);
      this.particles.push(
        kind === "feather"
          ? { x, y, vx: (r - 0.5) * 46, vy: -18 - q * 26, g: 34, born: t, life: 2200 + q * 900, kind }
          : { x: x + (r - 0.5) * 10, y: y - q * 4, vx: (r - 0.5) * 6, vy: -9 - q * 6, g: 0, born: t + i * 180, life: 1600, kind },
      );
    }
  }

  private emit(key: string, f: () => void) {
    if (this.beat === key) return;
    this.beat = key;
    f();
  }

  /** `t` is the animation clock in ms (local); `f.now` is the server clock for shared timing. */
  draw(c: Ctx, f: Frame, t: number) {
    const { state: s, people, now } = f;
    const here = { host: isHere(s, "host", now), guest: isHere(s, "guest", now) };
    const act = s.act && now >= s.act.at && now < s.act.until ? s.act : null;
    const at = act ? now - act.at : 0;
    const poses: Partial<Record<Role, Pose>> = {};
    const breath = (r: Role) => (Math.sin(t / (s.p[r].asleep ? 1150 : 760) + (r === "host" ? 0 : 2.1)) > 0.35 ? 1 : 0);

    for (const r of ROLES) {
      if (!here[r]) { this.moved[r].place = ""; continue; }
      const person = s.p[r], side = r === "host" ? -1 : 1;
      const brewing = !!s.tray && s.tray.by === r && now - s.tray.at < BREW_MS;
      const place = brewing ? "stove" : person.place;
      const m = this.moved[r];
      const spot = place === "stove" ? STOVE : place === "floor" ? FLOOR[r] : { x: PILLOW[r === "host" ? "left" : "right"], y: place === "sit" ? SITTING : LYING };
      if (m.place !== place) {
        const prev = m.place;
        m.from = !prev ? FLOOR[r] : prev === "stove" ? STOVE : prev === "floor" ? FLOOR[r] : { x: PILLOW[r === "host" ? "left" : "right"], y: prev === "sit" ? SITTING : LYING };
        // Somebody already there when the screen opens does not walk in again.
        m.at = !prev && now - person.since > 3000 ? -1e9 : t;
        m.place = place;
      }
      const k = Math.min(1, (t - m.at) / MOVE_MS);
      const inBed = person.place !== "floor" && !brewing;
      const sitting = person.place === "sit";
      const blink = (t + (r === "host" ? 0 : 1700)) % 3900 < 130;
      const p: Pose = {
        kind: inBed ? "bed" : "stand", x: spot.x, top: inBed ? spot.y + (breath(r) && !sitting ? 1 : 0) : spot.y - FRAME_H + (breath(r) ? 1 : 0),
        view: "down", flip: false, eyes: person.asleep ? "blink" : blink ? "blink" : "open", mouth: "rest", blush: 0, tilt: 0, step: -1, hands: [null, null],
      };
      p.hands = resting(p);
      if (k < 1) {
        const climbing = inBed && (m.from.y > 60 || m.from === FLOOR[r]);
        if (climbing && k < 0.55) {
          const q = ease(k / 0.55);
          Object.assign(p, { kind: "stand", x: lerp(FLOOR[r].x, BEDSIDE[r], q), top: lerp(FLOOR[r].y, 104, q) - FRAME_H, step: Math.floor(t / 110) % 4, view: "side", flip: side < 0 });
          p.hands = resting(p);
        } else if (climbing) {
          const q = ease((k - 0.55) / 0.45);
          p.x = lerp(BEDSIDE[r], spot.x, q);
          p.top = lerp(spot.y + 16, spot.y, q);
          p.hands = resting(p);
        } else if (inBed) {
          p.top = lerp(m.from.y, spot.y, ease(k));
          p.hands = resting(p);
        } else {
          const from = m.from.y < 60 ? { x: BEDSIDE[r], y: 104 } : m.from;
          const q = ease(k);
          Object.assign(p, { x: lerp(from.x, spot.x, q), top: lerp(from.y, spot.y, q) - FRAME_H, step: Math.floor(t / 110) % 4, view: "side", flip: spot.x > from.x });
          p.hands = resting(p);
        }
      } else if (brewing) {
        Object.assign(p, { view: "up" });
        p.hands = [[p.x - 5, p.top + 13 + (Math.floor(t / 180) % 2)], [p.x + 5, p.top + 14 - (Math.floor(t / 180) % 2)]];
      }
      poses[r] = p;
    }

    // --- what they are doing together
    let fade = 0, tray: Point | null = null, pillows = false, lights: 0 | 1 | 2 = s.lights, dawn = false;
    const L = poses.host, G = poses.guest;
    if (act && L && G) {
      const by = poses[act.by]!, them = poses[act.by === "host" ? "guest" : "host"]!;
      const k = ease(at / 1200);
      /** Turn towards each other on the pillow, `gap` apart between the middles. */
      const face = (gap: number) => {
        L.x = lerp(L.x, 92 - gap / 2, k); G.x = lerp(G.x, 92 + gap / 2, k);
        Object.assign(L, { view: "side", flip: true });
        Object.assign(G, { view: "side", flip: false });
        L.hands = [null, [L.x + 7, L.top + 25]];
        G.hands = [[G.x - 7, G.top + 25], null];
      };
      const sway = Math.round(Math.sin(at / 620));
      switch (act.kind) {
        case "cuddle": {
          L.x = lerp(L.x, 85, k); G.x = lerp(G.x, 99, k);
          G.top += Math.round(3 * k); G.tilt = -Math.round(3 * k); L.tilt = Math.round(k);
          L.eyes = at % 7000 > 4600 ? "blink" : "happy"; G.eyes = "happy";
          L.mouth = G.mouth = "smile"; L.blush = G.blush = 1;
          L.hands = [[L.x - 8, L.top + 27], [G.x + 3 + sway, G.top + 24]];
          G.hands = [[L.x + 2, L.top + 28], [G.x + 8, G.top + 27]];
          this.emit(`c${Math.floor(at / 2600)}`, () => this.spawn("heart", 92, 52, 1, t));
          break;
        }
        case "hands": {
          L.x = lerp(L.x, 80, k); G.x = lerp(G.x, 104, k);
          L.tilt = Math.round(k); G.tilt = -Math.round(k);
          L.mouth = G.mouth = "smile"; L.eyes = G.eyes = at % 5000 > 3800 ? "happy" : "open"; L.blush = G.blush = 1;
          L.hands = [[L.x - 8, L.top + 27], [91, 82 + sway]];
          G.hands = [[93, 82 + sway], [G.x + 8, G.top + 27]];
          break;
        }
        case "kiss": {
          face(lerp(20, 10, ease((at - 900) / 800)));
          const close = at > 1700 && at < 3900;
          L.mouth = G.mouth = at > 1100 && at < 3900 ? "kiss" : "smile";
          L.eyes = G.eyes = close ? "happy" : "soft"; L.blush = G.blush = close ? 2 : 1;
          if (close) this.emit(`k${Math.floor(at / 700)}`, () => this.spawn("heart", 92, L.top + 2, 2, t));
          break;
        }
        case "forehead": {
          const dir = act.by === "host" ? -1 : 1;
          by.x = lerp(by.x, them.x + dir * 8, k);
          by.top = lerp(by.top, them.top - 7, ease((at - 700) / 800)) + (at > 3800 ? ease((at - 3800) / 900) * -3 : 0);
          Object.assign(by, { view: "side", flip: dir < 0, mouth: at > 1400 && at < 3800 ? "kiss" : "smile", eyes: "soft" });
          by.tilt = -dir * Math.round(3 * ease((at - 900) / 700));
          by.hands = [dir > 0 ? [them.x + 3, them.top + 24] : [by.x - 8, by.top + 27], dir < 0 ? [them.x - 3, them.top + 24] : [by.x + 8, by.top + 27]];
          Object.assign(them, { eyes: at > 1300 ? "happy" : "open", mouth: "smile", blush: 2 });
          if (at > 1700 && at < 3800) this.emit(`f${Math.floor(at / 800)}`, () => this.spawn("heart", them.x, them.top, 1, t));
          break;
        }
        case "hug": {
          face(lerp(26, 9, ease(at / 1600)));
          const squeeze = at % 2400 < 500 && at > 1600 ? 1 : 0;
          L.x += sway + squeeze; G.x += sway - squeeze;
          L.tilt = 2; G.tilt = -2; L.eyes = G.eyes = "happy"; L.mouth = G.mouth = "smile"; L.blush = G.blush = 1;
          const w = ease((at - 700) / 900);
          L.hands = [null, [lerp(L.x + 7, G.x + 5, w), lerp(L.top + 25, G.top + 19, w)]];
          G.hands = [[lerp(G.x - 7, L.x - 5, w), lerp(G.top + 25, L.top + 22, w)], null];
          if (at > 1700) this.emit(`h${Math.floor(at / 1800)}`, () => this.spawn("heart", 92, 36, 2, t));
          break;
        }
        case "pillowfight": {
          pillows = true;
          const turn = Math.floor(at / 850), p = (at % 850) / 850, attacker = turn % 2 ? G : L, target = turn % 2 ? L : G;
          const dir = attacker === L ? 1 : -1;
          const swing = p < 0.45 ? -ease(p / 0.45) : p < 0.65 ? -1 + ease((p - 0.45) / 0.2) * 2 : 1 - ease((p - 0.65) / 0.35);
          const up = Math.abs(Math.min(0, swing)), out = Math.max(0, swing);
          for (const q of [L, G]) { const d = q === L ? 1 : -1; Object.assign(q, { view: "side", flip: q === L, mouth: "grin", eyes: "open" }); q.hands = [[q.x + d * 6, q.top + 25], [q.x + d * 11, q.top + 26]]; }
          attacker.hands = [[attacker.x + dir * (5 + out * 18 - up * 6), attacker.top + 24 - up * 19 - out * 10], [attacker.x + dir * (10 + out * 18 - up * 6), attacker.top + 25 - up * 19 - out * 10]];
          if (p > 0.6) { target.x -= dir * 2; target.tilt = -dir * 2; Object.assign(target, { eyes: "laugh", mouth: "open", blush: 1 }); }
          if (p > 0.62) this.emit(`p${turn}`, () => this.spawn("feather", target.x - dir * 2, target.top + 8, f.lite ? 5 : 11, t));
          break;
        }
        case "pillowtalk": {
          face(17);
          const speaker = Math.floor(at / 4500) % 2 === 0 ? by : them, listener = speaker === by ? them : by;
          speaker.mouth = at % 4500 < 2600 && Math.floor(at / 170) % 2 ? "open" : "smile";
          listener.mouth = "smile"; listener.eyes = at % 4500 > 2600 ? "happy" : listener.eyes; speaker.blush = 1;
          break;
        }
        case "hair": {
          const dir = act.by === "host" ? -1 : 1;
          by.x = lerp(by.x, them.x + dir * 16, k);
          Object.assign(by, { view: "side", flip: dir < 0, mouth: "smile", eyes: "soft" });
          const stroke = Math.sin(at / 520);
          const hand: Point = [them.x + stroke * 5 + dir * 2, them.top + 5 + Math.abs(stroke)];
          by.hands = dir > 0 ? [hand, [by.x + 7, by.top + 26]] : [[by.x - 7, by.top + 26], hand];
          Object.assign(them, { eyes: at > 2500 ? "blink" : "happy", mouth: "smile", blush: 1 });
          if (stroke > 0.98) this.emit(`r${Math.floor(at / 3200)}`, () => this.spawn("spark", them.x, them.top + 1, 2, t));
          break;
        }
        case "goodnight": {
          if (at < 3000) { face(16); L.mouth = G.mouth = "smile"; L.eyes = G.eyes = "soft"; }
          else if (at < 5600) { face(10); L.mouth = G.mouth = "kiss"; L.eyes = G.eyes = "happy"; L.blush = G.blush = 1; if (at > 3600) this.emit("g1", () => this.spawn("heart", 92, 50, 3, t)); }
          else { L.x = 82; G.x = 102; L.eyes = G.eyes = "blink"; L.mouth = G.mouth = "smile"; L.tilt = 1; G.tilt = -1; }
          if (at > 4500 && lights === 0) lights = 1;
          if (at > 6500) lights = 2;
          break;
        }
        case "morning": {
          dawn = true; lights = 0;
          if (at < 2200) {
            L.eyes = at > 900 ? "soft" : "blink"; G.eyes = at > 1400 ? "soft" : "blink";
            const up = Math.sin(ease((at - 900) / 1300) * Math.PI);
            L.hands = [[L.x - 9 - up * 4, L.top + 27 - up * 24], [L.x + 9 + up * 4, L.top + 27 - up * 24]];
            if (at > 1000) L.mouth = "oh";
          } else {
            face(lerp(20, 10, ease((at - 2600) / 800)));
            L.mouth = G.mouth = at < 6000 && at > 3000 ? "kiss" : "smile"; L.eyes = G.eyes = "happy"; L.blush = G.blush = 1;
            if (at > 3400 && at < 6000) this.emit(`m${Math.floor(at / 900)}`, () => this.spawn("heart", 92, 50, 2, t));
          }
          break;
        }
        case "wake": {
          const dir = act.by === "host" ? -1 : 1;
          by.x = lerp(by.x, them.x + dir * 17, k);
          Object.assign(by, { view: "side", flip: dir < 0, mouth: at < 3200 ? "open" : "grin" });
          const shake = at < 2800 && Math.floor(at / 140) % 2 ? 1 : 0;
          them.x += shake;
          by.hands = dir > 0 ? [[them.x + 4, them.top + 19], [by.x + 7, by.top + 26]] : [[by.x - 7, by.top + 26], [them.x - 4, them.top + 19]];
          Object.assign(them, { eyes: at < 2000 ? "blink" : at < 3300 ? "soft" : "open", mouth: at < 2000 ? "rest" : at < 3600 ? "oh" : "smile" });
          break;
        }
        case "private": {
          face(10);
          L.eyes = G.eyes = "happy"; L.mouth = G.mouth = "smile"; L.blush = G.blush = 2;
          fade = Math.min(ease((at - 500) / 1600), ease((act.until - now) / 1600));
          break;
        }
        case "breakfast": {
          const carry = ease(at / 2400);
          if (at < 2400) {
            Object.assign(by, { kind: "stand", view: "side", flip: false, x: lerp(STOVE.x, BEDSIDE[act.by], carry), top: lerp(STOVE.y, 104, carry) - FRAME_H, step: Math.floor(t / 110) % 4, mouth: "smile" });
            tray = [by.x + (act.by === "host" ? 3 : -3), by.top + 17];
            by.hands = [[tray[0] - 8, tray[1] + 2], [tray[0] + 8, tray[1] + 2]];
            them.mouth = "oh"; them.eyes = "wide";
          } else {
            tray = [92, 85];
            const sip = Math.floor((at - 2400) / 2200) % 2 ? G : L, p = ((at - 2400) % 2200) / 2200;
            for (const q of [L, G]) { Object.assign(q, { mouth: "smile", eyes: "happy", blush: 1 }); q.hands = resting(q); }
            const d = sip === L ? 1 : -1, lift = Math.sin(ease(p) * Math.PI);
            const mug: Point = [lerp(tray[0] - d * 9, sip.x + d * 2, lift), lerp(tray[1] - 1, sip.top + 14, lift)];
            sip.hands = d > 0 ? [sip.hands[0], mug] : [mug, sip.hands[1]];
            if (at < 4200) this.emit("b1", () => this.spawn("heart", them.x, them.top, 3, t));
          }
          break;
        }
      }
    }

    // --- paint, back to front
    const sky = dawn ? "dawn" : skyKind(f.hour);
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    c.drawImage(this.room, 0, 0);
    paintSky(c, t, sky, s.rain, f.lite);
    paintCurtains(c, t, s.curtains);
    paintLamps(c, t, lights, !!s.tray && now - s.tray.at < BREW_MS);
    if (s.tray && !tray && now - s.tray.at >= BREW_MS && act?.kind !== "breakfast") this.tray(c, [166, 47], s.tray.item, t);

    const list = ROLES.flatMap((r) => (poses[r] ? [{ r, p: poses[r]! }] : []));
    const inBed = list.filter((e) => e.p.kind === "bed");
    // Whoever leans in is drawn over the other one.
    if (act) inBed.sort((a) => (a.r === act.by ? 1 : -1));
    for (const { r, p } of inBed) {
      // Sitting up shows the rest of the pyjama top, down to the blanket over their lap.
      if (p.top < LYING - 3) {
        const t = tones(people[r].appearance), x = Math.round(p.x), y = Math.round(p.top) + 21;
        R(c, "#2a1f3d", x - 5, y, 10, 11);
        R(c, t.cloth, x - 4, y, 8, 11);
        R(c, t.clothD, x + 2, y, 2, 11);
        R(c, t.clothL, x - 1, y + 3, 1, 1);
      }
      drawBody(c, people[r], p);
    }
    this.blanket(c, t, poses, s);
    for (const { r, p } of inBed) drawArms(c, people[r], p);
    if (pillows) for (const { p } of inBed) { const hx = (p.hands[0]![0] + p.hands[1]![0]) / 2, hy = (p.hands[0]![1] + p.hands[1]![1]) / 2; R(c, "#3b2a4a", hx - 8, hy - 6, 16, 11); R(c, "#ffffff", hx - 7, hy - 5, 14, 9); R(c, "#e3d9ee", hx - 7, hy + 2, 14, 2); R(c, "#f2a0bd", hx - 5, hy - 4, 1, 7); }
    for (const { r, p } of list.filter((e) => e.p.kind === "stand").sort((a, b) => a.p.top - b.p.top)) {
      R(c, "rgba(30,14,44,.34)", p.x - 6, p.top + 26, 12, 3);
      drawBody(c, people[r], p);
      drawArms(c, people[r], p);
    }
    if (tray) this.tray(c, tray, s.tray?.item ?? "coffee", t);
    paintCat(c, t, t - this.purredAt);

    this.light(c, t, lights, sky, s, f.lite);

    // --- what glows or floats is painted after the dark
    this.heads = {};
    for (const { r, p } of list) {
      this.heads[r] = [p.x, p.top];
      if (s.p[r].asleep && !act) for (let i = 0; i < 3; i++) { const q = (t / 2400 + i / 3 + (r === "host" ? 0 : 0.17)) % 1, zx = p.x + 5 + q * 9, zy = p.top + 2 - q * 17, n = q > 0.5 ? 4 : 3; c.globalAlpha = Math.sin(q * Math.PI); R(c, "#e6ecff", zx, zy, n, 1); for (let j = 1; j < n - 1; j++) R(c, "#e6ecff", zx + n - 1 - j, zy + j, 1, 1); R(c, "#e6ecff", zx, zy + n - 1, n, 1); c.globalAlpha = 1; }
    }
    this.particles = this.particles.filter((p) => t - p.born < p.life);
    for (const p of this.particles) {
      const age = (t - p.born) / 1000;
      if (age < 0) continue;
      const left = 1 - (t - p.born) / p.life;
      const x = p.x + p.vx * age * (p.kind === "feather" ? 1 / (1 + age) : 1) + (p.kind === "feather" ? Math.sin(age * 6 + p.x) * 3 : 0);
      const y = p.y + p.vy * age * (p.kind === "feather" ? 1 / (1 + age * 0.8) : 1) + p.g * age * age * 0.5;
      c.globalAlpha = Math.min(1, left * 2.2);
      if (p.kind === "heart") { R(c, "#ff6f95", x - 2, y, 2, 2); R(c, "#ff6f95", x + 1, y, 2, 2); R(c, "#ff6f95", x - 2, y + 1, 5, 2); R(c, "#ff6f95", x - 1, y + 3, 3, 1); R(c, "#ff6f95", x, y + 4, 1, 1); R(c, "#ffd2df", x - 1, y, 1, 1); }
      else if (p.kind === "feather") { const flat = Math.sin(age * 8 + p.born + p.y) > 0; R(c, "#ffffff", x, y, flat ? 4 : 2, flat ? 1 : 2); R(c, "#d9cfe8", x + (flat ? 1 : 0), y + (flat ? 1 : 2), 1, 1); }
      else R(c, "#ffe9a8", x, y, 1, 1);
      c.globalAlpha = 1;
    }
    if (fade > 0) this.curtainFall(c, t, fade);
  }

  private tray(c: Ctx, [x, y]: Point, item: "coffee" | "breakfast", t: number) {
    R(c, "#3b2530", x - 11, y, 22, 6);
    R(c, "#c99561", x - 10, y, 20, 4);
    R(c, "#e3b27c", x - 10, y, 20, 1);
    for (const mx of item === "coffee" ? [x - 7, x + 2] : [x - 9]) {
      R(c, "#3b2530", mx - 1, y - 5, 7, 6);
      R(c, "#fff8ee", mx, y - 4, 5, 5);
      R(c, "#5f3626", mx + 1, y - 4, 3, 1);
      R(c, "#e8697e", mx, y - 2, 5, 1);
      for (let i = 0; i < 2; i++) { const p = (t / 1300 + i / 2 + mx) % 1; R(c, `rgba(255,250,240,${(1 - p) * 0.75})`, mx + 2 + Math.sin(p * 8 + i) * 1.5, y - 6 - p * 8, 1, 2); }
    }
    if (item === "breakfast") {
      R(c, "#dfe8f2", x - 2, y - 1, 12, 3);
      R(c, "#e9a24c", x - 1, y - 4, 8, 4); R(c, "#ffd27a", x, y - 4, 5, 1); R(c, "#e9a24c", x - 1, y - 5, 2, 2); R(c, "#e9a24c", x + 6, y - 5, 2, 2);
      R(c, "#d23d63", x + 7, y - 2, 3, 3);
    }
  }

  private blanket(c: Ctx, t: number, poses: Partial<Record<Role, Pose>>, s: BedroomState) {
    const { x, w, bottom } = BED;
    const x0 = x - 2, x1 = x + w + 2;
    for (let px = x0; px < x1; px++) {
      // Highest where a shoulder is, dipping between them; it rises and falls with their breathing.
      let top = 74;
      for (const r of ROLES) {
        const p = poses[r];
        if (!p || p.kind !== "bed") continue;
        const d = Math.abs(px - p.x);
        if (d < 14) top = Math.min(top, p.top + (p.top < LYING - 6 ? 29 : 20) + (d > 9 ? Math.round((d - 9) / 2) : 0));
      }
      R(c, "#2a1f3d", px, top - 1, 1, 1);
      R(c, "#ffffff", px, top, 1, 2);
      R(c, "#f6e7ee", px, top + 2, 1, 3);
      R(c, "#c94f7b", px, top + 5, 1, bottom - top - 5);
    }
    // quilted flowers, folds and the lumps of two people underneath
    for (let y = 86; y < bottom - 6; y += 11)
      for (let px = x + 4 + ((y / 11) % 2 ? 6 : 0); px < x + w - 3; px += 13) {
        R(c, "#f4a6c0", px + 1, y, 1, 3);
        R(c, "#f4a6c0", px, y + 1, 3, 1);
        R(c, "#ffe9b0", px + 1, y + 1, 1, 1);
      }
    for (const r of ROLES) {
      const p = poses[r];
      if (!p || p.kind !== "bed") continue;
      const lift = Math.sin(t / (s.p[r].asleep ? 1150 : 760) + (r === "host" ? 0 : 2.1)) > 0.35 ? 1 : 0;
      for (const [dx, from, len] of [[-9, 90, 30], [9, 90, 30]] as const) R(c, "rgba(70,20,70,.22)", p.x + dx, from - lift, 2, len);
      R(c, "rgba(255,190,215,.35)", p.x - 6, 92 - lift, 11, 1 + lift);
      R(c, "rgba(255,190,215,.25)", p.x - 4, 112, 8, 1);
    }
    R(c, "#9c3b62", x0, bottom - 5, x1 - x0, 5);
    R(c, "#2a1f3d", x0, bottom, x1 - x0, 1);
    R(c, "rgba(60,15,60,.28)", x0, 76, 3, bottom - 76);
    R(c, "rgba(60,15,60,.28)", x1 - 3, 76, 3, bottom - 76);
    // footboard
    R(c, "#3b2530", x - 4, bottom, w + 8, 7);
    R(c, "#a9754a", x - 3, bottom + 1, w + 6, 2);
    R(c, "#8d5d3b", x - 3, bottom + 3, w + 6, 3);
  }

  /** Multiplied ambient colour plus lamp pools and the moon through the window. */
  private light(c: Ctx, t: number, lights: 0 | 1 | 2, sky: string, s: BedroomState, lite: boolean) {
    const day = sky === "day", dusk = sky === "sunset" || sky === "dawn";
    const target = lights === 2 ? 1 : lights === 1 ? 0.55 : 0;
    this.dim = this.dim < 0 ? target : this.dim + (target - this.dim) * 0.06;
    const bright = day ? [255, 250, 244] : dusk ? [236, 200, 186] : [188, 160, 176];
    const dark = day ? [160, 158, 190] : [66, 70, 132];
    const amb = bright.map((v, i) => Math.round(lerp(v, dark[i], this.dim) * (s.rain && day ? 0.9 : 1)));
    const [cv, l] = this.lightCv;
    l.globalCompositeOperation = "source-over";
    l.globalAlpha = 1;
    l.fillStyle = `rgb(${amb[0]},${amb[1]},${amb[2]})`;
    l.fillRect(0, 0, W, H);
    l.globalCompositeOperation = "lighter";
    const lamp = 1 - this.dim;
    if (lamp > 0.02 && !day) {
      l.globalAlpha = Math.min(1, lamp * (dusk ? 0.5 : 0.85));
      const flick = lite ? 0 : Math.round(Math.sin(t / 130) * 0.6);
      for (const x of [43, 140]) l.drawImage(lightPool([255, 178, 104], 46), x - 46 + flick, 50 - 46);
      l.globalAlpha = lamp * 0.35;
      l.drawImage(lightPool([255, 196, 140], 56), 92 - 56, 40 - 56);
    }
    if (s.curtains && !s.rain) {
      // A slanted shaft from the window, with the shadow of the window bars moving as the curtain does.
      const colour = sky === "night" ? "rgb(86,112,190)" : dusk ? "rgb(120,80,50)" : "rgb(60,52,30)";
      l.globalAlpha = sky === "night" ? 0.25 + this.dim * 0.5 : 0.5;
      l.fillStyle = colour;
      const sway = Math.round(Math.sin(t / 1400) * 1.5);
      for (let y = WINDOW.y + WINDOW.h; y < 128; y++) {
        const x = WINDOW.x + (y - WINDOW.y - WINDOW.h) * 0.75 + sway;
        const from = y - (WINDOW.y + WINDOW.h);
        if (from % 34 > 31) continue;
        l.fillRect(Math.round(x), y, 15, 1);
        l.fillRect(Math.round(x + 18), y, 15, 1);
      }
    }
    l.globalAlpha = 1;
    c.globalCompositeOperation = "multiply";
    c.drawImage(cv, 0, 0);
    c.globalCompositeOperation = "lighter";
    if (lamp > 0.05 && !day) {
      c.globalAlpha = lamp * 0.16;
      for (const x of [43, 140]) c.drawImage(lightPool([255, 170, 90], 18), x - 18, 48 - 18);
    }
    // the window is outdoors: the room's darkness does not dim the moon
    c.globalAlpha = this.dim * (sky === "night" ? 0.14 : 0.06);
    c.drawImage(lightPool([150, 180, 255], 28), WINDOW.x + 17 - 28, WINDOW.y + 14 - 28);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }

  /** A private moment stays private: the lights go out on a small starry dark. Nothing else is drawn. */
  private curtainFall(c: Ctx, t: number, k: number) {
    c.globalAlpha = k;
    R(c, "#07061a", 0, 0, W, H);
    for (let i = 0; i < 34; i++) {
      c.globalAlpha = k * Math.max(0, Math.sin(t / 800 + i * 1.7));
      R(c, "#dfe4ff", hash2(i, 1, 903) * W, hash2(i, 2, 903) * H, 1, 1);
    }
    const beat = Math.sin(t / 420) > 0.6 ? 1 : 0;
    c.globalAlpha = k;
    const x = 92, y = 66;
    for (const [dx, dy, w] of [[-5, 0, 4], [1, 0, 4], [-6, 1, 12], [-6, 2, 12], [-5, 3, 10], [-3, 4, 6], [-1, 5, 2]]) R(c, "#e8697e", x + dx - (dx < -3 ? beat : 0), y + dy, w + (dx < -3 && dx + w > 3 ? beat * 2 : 0), 1);
    c.globalAlpha = 1;
  }
}
