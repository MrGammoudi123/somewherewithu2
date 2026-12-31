/** A character that is painted live, pose by pose, while somebody hugs, dances or laughs. */
import Phaser from "phaser";
import type { Appearance } from "@/db/schema";
import { canvas, type Ctx } from "./pixels";
import type { Rig } from "./rig";
import { CELL_H, CELL_W, drawRig, FOOT_X, FOOT_Y } from "./rig-art";

/** Depths of the three layers, so two people can be drawn arm in arm. */
export type Layers = { far: number; body: number; near: number };

export class Puppet {
  private ctx: Ctx;
  private tex: Phaser.Textures.CanvasTexture;
  private parts: Phaser.GameObjects.Image[];
  private drawn: Rig | null = null;
  private worn = false;

  constructor(private scene: Phaser.Scene, private key: string, private look: Appearance) {
    const [cv, ctx] = canvas(CELL_W * 3, CELL_H);
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.ctx = ctx;
    this.tex = scene.textures.addCanvas(key, cv)!;
    for (let i = 0; i < 3; i++) this.tex.add(`${i}`, 0, i * CELL_W, 0, CELL_W, CELL_H);
    this.tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.parts = [0, 1, 2].map((i) => scene.add.image(0, 0, key, `${i}`).setDisplayOrigin(FOOT_X, FOOT_Y).setVisible(false));
  }

  /** Repaints only when the pose object changed: at most 20 small uploads per second. */
  show(rig: Rig, wear: boolean, x: number, y: number, at: Layers) {
    if (rig !== this.drawn || wear !== this.worn) { this.drawn = rig; this.worn = wear; drawRig(this.ctx, rig, this.look, wear); this.tex.refresh(); }
    [at.far, at.body, at.near].forEach((d, i) => this.parts[i].setPosition(x, y).setDepth(d).setVisible(true));
  }
  hide() {
    for (const p of this.parts) p.setVisible(false);
  }
  tint(color: number | null) {
    for (const p of this.parts) if (color === null) p.clearTint(); else p.setTint(color);
  }
  destroy() {
    for (const p of this.parts) p.destroy();
    this.scene.textures.remove(this.key);
  }
}
