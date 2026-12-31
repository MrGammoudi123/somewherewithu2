/**
 * Living in-world Phaser stage for Maram's Bookshop & Stationery Store.
 * Renders animated NPC customers, floating pixel order bubbles, carried items, wrapped parcels on
 * the marble counter, brass cash register state, shop cat Biscuit, dust motes, door bell, and all
 * 6 unlockable visual upgrades. Zero React re-renders inside the loop.
 */
import Phaser from "phaser";
import type { Role } from "@/lib/activities";
import {
  CUSTOMER_BY_ID,
  npcVisual,
  type BookshopView,
  type CarriedBundle,
  type CustomerState,
  type UpgradeId,
} from "@/lib/bookshop";
import { audio } from "./audio";
import { Avatar } from "./avatar";
import { FRAME_H, makeCharacterSheet } from "./character";
import { COUNTER_ANCHORS, GALLERY } from "./gallery";
import type { Light } from "./interiors";
import { hash2 } from "./map";

type NpcActor = {
  defId: string;
  av: Avatar;
  bubble: Phaser.GameObjects.Container;
  bubbleKey: string;
  parcel: Phaser.GameObjects.Image;
  lastLineAt: number;
  lastPhase: string;
};

type DustMote = { s: Phaser.GameObjects.Image; ox: number; oy: number; p: number };

const itemTexture = (bundle: { items: string[]; wrapped: boolean; bow: string }): string =>
  bundle.wrapped ? `item-parcel-${bundle.bow || "rose"}` : `item-${bundle.items[0] ?? "novel"}`;

export class BookshopStage {
  private layer: Phaser.GameObjects.Image[] = [];
  private reg!: Phaser.GameObjects.Image;
  private bell!: Phaser.GameObjects.Image;
  private bellSwing = 0;
  private cat!: Phaser.GameObjects.Image;
  private note!: Phaser.GameObjects.Image;
  private bill!: Phaser.GameObjects.Image;
  private counterParcels: Phaser.GameObjects.Image[] = [];
  private handIcons: Record<Role, Phaser.GameObjects.Image>;
  private upgrades: Record<UpgradeId, Phaser.GameObjects.Image>;
  private npcs = new Map<string, NpcActor>();
  private dust: DustMote[] = [];
  private seenSeq = 0;
  private seenUpgrades = new Set<UpgradeId>();
  private steamTimer = 0;
  private frameTick = 0;

  constructor(private scene: Phaser.Scene) {
    const add = <T extends Phaser.GameObjects.Image>(o: T): T => {
      this.layer.push(o);
      return o;
    };

    // --- Animated furniture & props inside the bookshop
    this.reg = add(scene.add.image(COUNTER_ANCHORS.register.x, COUNTER_ANCHORS.register.y, "reg-closed").setOrigin(0.5, 1).setDepth(108));
    this.bell = add(scene.add.image(COUNTER_ANCHORS.bell.x, COUNTER_ANCHORS.bell.y - 2, "door-bell").setOrigin(0.5, 0).setDepth(240));
    this.cat = add(scene.add.image(COUNTER_ANCHORS.cat.x, COUNTER_ANCHORS.cat.y + 4, "shop-cat-0").setOrigin(0.5, 1).setDepth(152));
    this.note = add(scene.add.image(COUNTER_ANCHORS.note.x, COUNTER_ANCHORS.note.y, "item-note").setOrigin(0.5, 1).setDepth(118));
    this.bill = add(scene.add.image(COUNTER_ANCHORS.bill.x, COUNTER_ANCHORS.bill.y, "item-bill").setOrigin(0.5, 1).setDepth(112).setVisible(false));

    // --- Unlockable upgrade sprites
    this.upgrades = {
      lights: add(scene.add.image(GALLERY.x, 4, "up-lights").setOrigin(0).setDepth(8900).setVisible(false)),
      flowers: add(scene.add.image(GALLERY.x + 332, 134, "up-flowers").setOrigin(0.5, 1).setDepth(128).setVisible(false)),
      catbed: add(scene.add.image(COUNTER_ANCHORS.cat.x, COUNTER_ANCHORS.cat.y + 8, "up-catbed").setOrigin(0.5, 1).setDepth(148).setVisible(false)),
      chandelier: add(scene.add.image(GALLERY.x + 190, 2, "up-chandelier").setOrigin(0.5, 0).setDepth(8950).setVisible(false)),
      tea: add(scene.add.image(GALLERY.x + 328, 178, "up-tea").setOrigin(0.5, 1).setDepth(190).setVisible(false)),
      bunting: add(scene.add.image(GALLERY.x, 2, "up-bunting").setOrigin(0).setDepth(8920).setVisible(false)),
    };

    // --- Carried item sprites floating above Maram & Iheb's hands
    this.handIcons = {
      host: add(scene.add.image(0, 0, "item-novel").setOrigin(0.5, 1).setDepth(9600).setVisible(false)),
      guest: add(scene.add.image(0, 0, "item-novel").setOrigin(0.5, 1).setDepth(9600).setVisible(false)),
    };

    // --- Floating counter parcels pool
    for (let i = 0; i < 4; i++) {
      this.counterParcels.push(
        add(scene.add.image(COUNTER_ANCHORS.parcel.x - 4 + i * 5, COUNTER_ANCHORS.parcel.y, "item-parcel-rose").setOrigin(0.5, 1).setDepth(112 + i).setVisible(false)),
      );
    }

    // --- Cozy golden floating dust motes in the warm shop air
    for (let i = 0; i < 20; i++) {
      const s = add(scene.add.image(0, 0, "dot").setBlendMode(Phaser.BlendModes.ADD).setDepth(9002).setTint(i % 3 ? 0xffe8a8 : 0xffc6da).setAlpha(0.25));
      this.dust.push({
        s,
        ox: GALLERY.x + 26 + hash2(i, 1, 777) * (GALLERY.w - 52),
        oy: 30 + hash2(i, 2, 777) * (GALLERY.h - 60),
        p: hash2(i, 3, 777) * 10,
      });
    }

    this.setVisible(false);
  }

  setVisible(on: boolean) {
    for (const o of this.layer) o.setVisible(on && (o === this.reg || o === this.bell || o === this.cat || o === this.note || this.dust.some((d) => d.s === o)));
    if (!on) {
      for (const actor of this.npcs.values()) {
        actor.av.setShown(false);
        actor.bubble.setVisible(false);
        actor.parcel.setVisible(false);
      }
      this.handIcons.host.setVisible(false);
      this.handIcons.guest.setVisible(false);
      this.bill.setVisible(false);
      for (const p of this.counterParcels) p.setVisible(false);
    }
  }

  private burst(x: number, y: number, tint: number, n: number, speed = 28) {
    for (let i = 0; i < n; i++) {
      const s = this.scene.add.image(x, y, i % 2 ? "dot" : "sparkle").setDepth(9800).setTint(tint).setScale(i % 2 ? 1.2 : 0.8);
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const d = speed * (0.55 + Math.random() * 0.7);
      this.scene.tweens.add({
        targets: s,
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d - 12,
        alpha: 0,
        duration: 650 + Math.random() * 350,
        ease: "Sine.easeOut",
        onComplete: () => s.destroy(),
      });
    }
  }

  private buildBubble(c: CustomerState): { box: Phaser.GameObjects.Container; key: string } {
    const key = `${c.phase}:${c.items.join(",")}:${c.wantWrap ? 1 : 0}:${c.welcomed ? 1 : 0}`;
    const box = this.scene.add.container(0, 0).setDepth(9680);

    if (c.phase === "at_register") {
      // Crisp coin/bill bubble: ready to pay Iheb!
      const bg = this.scene.add.graphics();
      bg.fillStyle(0x2c1e38, 0.92).fillRect(-10, -14, 20, 14);
      bg.fillStyle(0xffefc2, 1).fillRect(-9, -13, 18, 12);
      bg.fillStyle(0xd9a24c, 1).fillRect(-9, -13, 18, 1);
      box.add(bg);
      box.add(this.scene.add.image(0, -7, "item-bill").setScale(1));
      return { box, key };
    }

    if (c.phase === "happy_leaving") {
      box.add(this.scene.add.image(0, -8, "heart-mini"));
      return { box, key };
    }

    // Waiting or browsing: show requested pixel item icons + tiny bow indicator!
    const w = c.items.length * 14 + (c.wantWrap ? 8 : 0) + 6;
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x2c1e38, 0.92).fillRect(-w / 2 - 1, -17, w + 2, 17);
    bg.fillStyle(c.welcomed ? 0xfff8ea : 0xf4e8da, 1).fillRect(-w / 2, -16, w, 15);
    bg.fillStyle(c.welcomed ? 0xe0668f : 0x9f8eb0, 1).fillRect(-w / 2, -16, w, 1);
    box.add(bg);
    const startX = -((c.items.length - 1) * 14) / 2 - (c.wantWrap ? 4 : 0);
    c.items.forEach((id, idx) => {
      box.add(this.scene.add.image(startX + idx * 14, -8, `item-${id}`));
    });
    if (c.wantWrap) {
      box.add(this.scene.add.image(w / 2 - 6, -8, "item-parcel-rose").setScale(0.65));
    }
    return { box, key };
  }

  private handleEvents(view: BookshopView) {
    if (this.seenSeq === 0) {
      this.seenSeq = view.eventSeq;
      for (const id of view.upgrades) this.seenUpgrades.add(id);
      return;
    }
    const ev = view.lastEvent;
    if (ev && ev.seq > this.seenSeq) {
      this.seenSeq = ev.seq;
      switch (ev.kind) {
        case "pick": audio.play("pickup"); break;
        case "wrap":
          audio.play("wrap");
          this.burst(GALLERY.x + 162, 118, 0xff9ec0, 10, 22);
          break;
        case "drop":
          audio.play("pop");
          this.burst(COUNTER_ANCHORS.parcel.x, COUNTER_ANCHORS.parcel.y - 6, 0xffe49e, 10, 20);
          break;
        case "cash":
          audio.play("cash");
          this.burst(COUNTER_ANCHORS.register.x, COUNTER_ANCHORS.register.y - 12, 0xffd27a, 14, 32);
          this.burst(COUNTER_ANCHORS.register.x, COUNTER_ANCHORS.register.y - 10, 0xfff8ea, 6, 20);
          break;
        case "level":
          audio.play("bell");
          audio.play("cash");
          this.burst(GALLERY.x + 184, 110, 0xffd27a, 18, 46);
          this.burst(GALLERY.x + 184, 110, 0xff8fb4, 14, 42);
          break;
        case "upgrade":
          audio.play("done");
          this.burst(GALLERY.x + 184, 100, 0xffd27a, 18, 44);
          break;
        case "cat":
          audio.play("purr");
          this.burst(COUNTER_ANCHORS.cat.x, COUNTER_ANCHORS.cat.y - 8, 0xff8fb4, 7, 18);
          break;
        case "note":
          audio.play("heart");
          this.burst(COUNTER_ANCHORS.note.x, COUNTER_ANCHORS.note.y - 6, 0xff8fb4, 12, 26);
          break;
        case "welcome":
          audio.play("pop");
          break;
      }
    }
    for (const id of view.upgrades) {
      if (!this.seenUpgrades.has(id)) {
        this.seenUpgrades.add(id);
        const target = this.upgrades[id];
        this.burst(target.x || GALLERY.x + 184, target.y || 80, 0xffe09a, 12, 28);
      }
    }
  }

  /** Called every frame while inside the bookshop. Returns dynamic extra lights for the lightmap. */
  update(
    time: number,
    delta: number,
    view: BookshopView | null,
    now: number,
    players: Record<Role, { x: number; y: number; visible: boolean }>,
  ): Light[] {
    const dt = Math.min(delta, 50) / 1000;
    this.frameTick += delta;

    // Gentle floating golden dust motes
    for (const d of this.dust) {
      d.p += dt;
      d.s.setVisible(true);
      d.s.setPosition(Math.round(d.ox + Math.sin(d.p * 0.5) * 8), Math.round(d.oy + Math.cos(d.p * 0.4) * 5));
      d.s.setAlpha(0.18 + Math.max(0, Math.sin(d.p * 1.1)) * 0.34);
    }

    // Bobbing heart-sealed personal note & purring cat frame
    this.note.setVisible(true).setY(Math.round(COUNTER_ANCHORS.note.y + Math.sin(time / 480) * 1.5));
    this.cat.setVisible(true).setTexture(`shop-cat-${Math.floor(time / 900) % 2}`);

    if (!view) {
      this.reg.setVisible(true);
      this.bell.setVisible(true);
      return [];
    }

    this.handleEvents(view);

    // Upgrades visibility
    const has = (id: UpgradeId) => view.upgrades.includes(id);
    (Object.keys(this.upgrades) as UpgradeId[]).forEach((id) => this.upgrades[id].setVisible(has(id)));
    if (has("tea") && this.frameTick > 900) {
      this.steamTimer += delta;
      if (this.steamTimer > 650) {
        this.steamTimer = 0;
        const p = this.scene.add.image(GALLERY.x + 324, 168, "puff").setDepth(210).setAlpha(0.45).setScale(0.45);
        this.scene.tweens.add({ targets: p, y: 152, x: GALLERY.x + 327, alpha: 0, scale: 0.9, duration: 1500, onComplete: () => p.destroy() });
      }
    }

    // Register open state + bill on counter
    const paying = view.customers.some((c) => c.phase === "at_register");
    this.reg.setVisible(true).setTexture(paying ? "reg-open" : "reg-closed");
    this.bill.setVisible(paying);

    // Parcels sitting physically on the marble drop-off pad
    this.counterParcels.forEach((img, idx) => {
      const p = view.parcels[idx];
      img.setVisible(!!p);
      if (p) img.setTexture(itemTexture(p));
    });

    // Carried item sprites floating above Maram & Iheb!
    (["host", "guest"] as const).forEach((role) => {
      const hand: CarriedBundle | null = view.hands[role];
      const pl = players[role];
      const icon = this.handIcons[role];
      if (hand && hand.items.length && pl.visible) {
        icon.setVisible(true).setTexture(itemTexture(hand));
        icon.setPosition(Math.round(pl.x), Math.round(pl.y - FRAME_H - 12 + Math.sin(time / 240) * 1.5));
      } else {
        icon.setVisible(false);
      }
    });

    // Animated NPC customers
    const activeIds = new Set(view.customers.map((c) => c.id));
    for (const [id, actor] of this.npcs) {
      if (!activeIds.has(id)) {
        actor.av.destroy();
        actor.bubble.destroy();
        actor.parcel.destroy();
        this.npcs.delete(id);
      }
    }

    for (const c of view.customers) {
      const def = CUSTOMER_BY_ID[c.defId];
      if (!def) continue;
      let actor = this.npcs.get(c.id);
      if (!actor) {
        const texKey = `npc-${def.id}`;
        if (!this.scene.textures.exists(texKey)) {
          makeCharacterSheet(this.scene, texKey, def.appearance);
          this.scene.textures.get(texKey).setFilter(Phaser.Textures.FilterMode.NEAREST);
        }
      const av = new Avatar(this.scene, texKey, def.name, GALLERY.x + 184, 226, false, def.appearance);
      av.bubbleLift = 20;
      const { box, key } = this.buildBubble(c);
        const parcel = this.scene.add.image(0, 0, "item-parcel-rose").setOrigin(0.5, 1).setDepth(9600).setVisible(false);
        actor = { defId: def.id, av, bubble: box, bubbleKey: key, parcel, lastLineAt: 0, lastPhase: c.phase };
        this.npcs.set(c.id, actor);
        // Ring the brass door bell when a new customer walks in!
        if (c.phase === "entering") {
          this.bellSwing = 1;
          audio.play("bell");
        }
      }

      const v = npcVisual(c, now);
      actor.av.x = v.x;
      actor.av.y = v.y;
      actor.av.dir = v.dir;
      actor.av.setShown(true);
      const frame = actor.av.frameFor("none", v.dir, v.moving, time);
      actor.av.render(frame, "none", v.dir, time, dt, true, null);

      // Show short Tunisian Arabizi speech bubble when line updates
      if (c.lastLine && c.lastLineAt > actor.lastLineAt && now - c.lastLineAt < 5000) {
        actor.lastLineAt = c.lastLineAt;
        actor.av.say(c.lastLine);
      }

      // Rebuild floating pixel order bubble when state changes
      const wantKey = `${c.phase}:${c.items.join(",")}:${c.wantWrap ? 1 : 0}:${c.welcomed ? 1 : 0}`;
      if (wantKey !== actor.bubbleKey) {
        actor.bubble.destroy();
        const rebuilt = this.buildBubble(c);
        actor.bubble = rebuilt.box;
        actor.bubbleKey = rebuilt.key;
      }
      const showBubble = c.phase === "browsing" || c.phase === "waiting" || c.phase === "at_register" || c.phase === "happy_leaving";
      actor.bubble.setVisible(showBubble);
      actor.bubble.setPosition(Math.round(v.x), Math.round(v.y - FRAME_H - 12 + Math.sin(time / 320 + c.slot) * 1.5));

      // Carry parcel visually while exiting happily!
      if (c.phase === "happy_leaving") {
        actor.parcel
          .setVisible(true)
          .setTexture(c.wrapped ? `item-parcel-${c.bow}` : `item-${c.items[0] ?? "novel"}`)
          .setPosition(Math.round(v.x + (v.dir === "left" ? -7 : 7)), Math.round(v.y - 12))
          .setDepth(v.y + 4);
      } else {
        actor.parcel.setVisible(false);
      }
    }

    // Swinging door bell decay
    this.bell.setVisible(true);
    if (this.bellSwing > 0.01) {
      this.bellSwing *= Math.pow(0.08, dt);
      this.bell.setRotation(Math.sin(time / 65) * 0.45 * this.bellSwing);
    } else {
      this.bell.setRotation(0);
    }

    // Dynamic extra warm lighting for unlocked upgrades!
    const extra: Light[] = [];
    if (has("lights")) {
      extra.push(
        { x: GALLERY.x + 110, y: 26, r: 62, c: "warm", a: 0.65, flicker: 0.25 },
        { x: GALLERY.x + 270, y: 26, r: 62, c: "warm", a: 0.65, flicker: 0.25 },
      );
    }
    if (has("chandelier")) {
      extra.push({ x: GALLERY.x + 190, y: 34, r: 108, c: "warm", a: 0.9, flicker: 0.3 });
    }
    if (has("tea")) {
      extra.push({ x: GALLERY.x + 328, y: 174, r: 44, c: "warm", a: 0.55 });
    }
    return extra;
  }
}
