/** Everything that moves in the cinema: house lights, curtains, the title card, seats and projector. */
import Phaser from "phaser";
import { T } from "@/i18n/tn";
import { INTRO_MS, type CinemaView } from "@/lib/cinema";
import { phaseAt, type Phase } from "@/lib/cinema-sync";
import { audio } from "./audio";
import { FONT } from "./avatar";
import type { Light } from "./interiors";
import { hash2 } from "./map";
import { CINEMA_ROWS, CINEMA_SCREEN, ROOMS } from "./rooms";

type RGB = [number, number, number];
const HOUSE: RGB = [190, 156, 178], DARK: RGB = [66, 52, 106];
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => t * t * (3 - 2 * t);
type Wearer = () => { x: number; y: number; depth: number; visible: boolean };

export class CinemaStage {
  private readonly at = ROOMS["cinema-in"];
  private readonly curtains: [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  private readonly edges: [number, number];
  private readonly lines: Phaser.GameObjects.Text[];
  private readonly beam: Phaser.GameObjects.Graphics;
  private readonly motes: Phaser.GameObjects.Image[];
  private buckets: { s: Phaser.GameObjects.Image; who: Wearer; key: string; until: number }[] = [];
  private dim = 0;
  private open = 0;
  private card = "";
  private chimed = -1;

  constructor(private scene: Phaser.Scene) {
    const { x, y } = this.at, s = CINEMA_SCREEN, cx = x + s.x + s.w / 2;
    this.edges = [x + s.x - 3, x + s.x + s.w + 3];
    this.curtains = [
      scene.add.image(this.edges[0], y + s.y - 2, "cine-curtain").setOrigin(0, 0).setDepth(-6),
      scene.add.image(this.edges[1], y + s.y - 2, "cine-curtain").setOrigin(1, 0).setFlipX(true).setDepth(-6),
    ];
    scene.add.image(cx, y + s.y - 8, "cine-valance").setOrigin(0.5, 0).setDepth(-5);
    // The title card is projected light, so it sits above the darkness.
    this.lines = ([[30, 9, "#ffd9e6"], [55, 16, "#ffe9a8"], [88, 9, "#cfc6e6"]] as const).map(([dy, size, color]) => {
      const t = scene.add.text(cx, y + s.y + dy, "", { fontFamily: FONT, fontSize: `${size}px`, color, align: "center", wordWrap: { width: s.w - 20, useAdvancedWrap: true } }).setOrigin(0.5).setDepth(9001).setResolution(5);
      t.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
      return t;
    });
    // Seat backs sit just in front of whoever is in the seat.
    for (const seat of this.at.seats) if (!seat.id.startsWith("m-love")) scene.add.image(seat.x, seat.y - 8, "cine-seat").setOrigin(0.5, 0).setDepth(seat.y + 3);
    scene.add.image(x + 160, y + CINEMA_ROWS.front - 8, "cine-love").setOrigin(0.5, 0).setDepth(y + CINEMA_ROWS.front + 3);
    this.beam = scene.add.graphics().setDepth(9004).setBlendMode(Phaser.BlendModes.ADD);
    this.motes = Array.from({ length: 18 }, () => scene.add.image(0, 0, "dot").setDepth(9005).setBlendMode(Phaser.BlendModes.ADD).setTint(0xdce6ff).setScale(0.5).setAlpha(0));
  }

  /** Moves the curtains and cards, and says how the room should be lit. */
  update(time: number, delta: number, view: CinemaView | null, now: number, names: [string, string], ended: boolean): { ambient: RGB; lights: Light[] } {
    const phase = phaseAt(view, now), dt = Math.min(delta, 100) / 1000;
    const elapsed = view?.show ? now - view.startedAt : 0;
    const dimTo = phase === "lobby" ? 0 : phase === "intro" ? clamp(elapsed / 2400) : ended ? 0.35 : phase === "playing" ? 1 : 0.6;
    const openTo = phase === "lobby" ? 0 : phase === "intro" ? clamp((elapsed - 1500) / 2000) : 1;
    this.dim += (dimTo - this.dim) * Math.min(1, dt * 4);
    this.open += (openTo - this.open) * Math.min(1, dt * 5);
    const k = ease(clamp(this.open));
    this.curtains.forEach((c, i) => c.setScale(1 - 0.9 * k, 1).setX(this.edges[i] + (i ? 6 : -6) * k));
    this.title(view, phase, elapsed, names, ended);
    this.projector(time, phase === "playing" && !ended);
    this.wear(time);
    return this.lighting(time, phase);
  }

  private title(view: CinemaView | null, phase: Phase, elapsed: number, names: [string, string], ended: boolean) {
    let card: [string, string, string] = ["", "", ""], alpha = 1;
    if (phase === "lobby") card = view?.film ? [T.cinema.screenTonight, view.film.title, ""] : ["", T.cinema.screenPick, ""];
    else if (phase === "intro") {
      if (elapsed >= 2800) {
        card = [T.cinema.nowShowing, `${names[0]} & ${names[1]}`, T.cinema.quiet];
        alpha = clamp((elapsed - 2800) / 450) * clamp((INTRO_MS - elapsed) / 300);
        if (view && this.chimed !== view.showNo) { this.chimed = view.showNo; audio.play("bell"); }
      }
    } else if (ended) card = ["", T.cinema.theEnd, ""];
    const key = card.join("|");
    if (key !== this.card) { this.card = key; card.forEach((t, i) => this.lines[i].setText(t)); }
    for (const line of this.lines) line.setAlpha(alpha);
  }

  private projector(time: number, on: boolean) {
    const { x, y } = this.at, s = CINEMA_SCREEN, power = on ? this.dim : 0;
    this.beam.clear();
    if (power > 0.05) {
      const flicker = 0.85 + 0.15 * Math.sin(time / 97) * Math.sin(time / 53);
      this.beam.fillStyle(0xbfd4ff, 0.04 * power * flicker).fillPoints([
        new Phaser.Math.Vector2(x + 154, y + 250), new Phaser.Math.Vector2(x + 166, y + 250),
        new Phaser.Math.Vector2(x + s.x + s.w, y + s.y + s.h), new Phaser.Math.Vector2(x + s.x, y + s.y + s.h),
      ], true);
    }
    this.motes.forEach((m, i) => {
      const t = (time / (9000 + (i % 5) * 1100) + hash2(i, 1, 510)) % 1; // 0 at the screen, 1 behind the seats
      const half = 92 - 86 * t;
      m.setPosition(x + 160 + (hash2(i, 2, 510) - 0.5) * 1.7 * half + Math.sin(time / 900 + i) * 2, y + s.y + s.h + t * 118).setAlpha(power * 0.4 * Math.max(0, Math.sin(time / 500 + i * 1.7)));
    });
  }

  /** A popcorn bucket on someone's lap for a minute. */
  popcorn(key: string, who: Wearer) {
    this.buckets = this.buckets.filter((b) => { if (b.key !== key) return true; b.s.destroy(); return false; });
    this.buckets.push({ s: this.scene.add.image(0, 0, "cine-bucket"), who, key, until: this.scene.time.now + 60_000 });
  }
  private wear(time: number) {
    this.buckets = this.buckets.filter((b) => { if (time < b.until) return true; b.s.destroy(); return false; });
    for (const b of this.buckets) { const p = b.who(); b.s.setVisible(p.visible).setPosition(p.x + 7, p.y - 7).setDepth(p.depth + 4); }
  }

  private lighting(time: number, phase: Phase): { ambient: RGB; lights: Light[] } {
    const { x, y } = this.at, d = clamp(this.dim);
    const ambient = HOUSE.map((v, i) => v + (DARK[i] - v) * d) as RGB;
    const L = (lx: number, ly: number, r: number, a: number, c: Light["c"] = "warm", flicker = 0): Light => ({ x: x + lx, y: y + ly, r, c, a, flicker });
    const lights: Light[] = [
      ...[64, 96, 128, 160, 192, 224, 256].map((lx) => L(lx, 140, 15, 0.85)), // footlights
      ...[153, 172, 191, 210].flatMap((ly) => [L(143, ly, 11, 0.9), L(177, ly, 11, 0.9)]), // aisle
      L(22, 204, 46, 0.85 - 0.15 * d, "warm", 0.3), L(298, 204, 46, 0.85 - 0.15 * d, "warm", 0.3),
      L(54, 52, 30, 0.85 * (1 - 0.7 * d)), L(266, 52, 30, 0.85 * (1 - 0.7 * d)),
      L(286, 160, 36, 0.75), // popcorn glass
      L(30, 166, 30, 0.45 * (1 - 0.5 * d)),
      L(160, 196, 130, 0.5 * (1 - d)), // house lights
    ];
    if (phase !== "lobby") {
      // the screen lights the room, and the two on the love sofa most of all
      const glow = phase === "playing" ? 0.46 + 0.08 * Math.sin(time / 211) * Math.sin(time / 83) : 0.34;
      lights.push(L(160, 132, 120, glow * d, "cool"), L(160, 164, 38, (glow + 0.4) * d, "cool"), L(160, 174, 46, 0.35 * d));
    }
    return { ambient, lights };
  }
}
