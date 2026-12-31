/**
 * The single hook into the existing game: give M010 the running Phaser game. It waits for the world
 * scene, adds the island atmosphere and the bed in Darna, and removes itself when the game is
 * destroyed. If anything here fails, the island carries on unchanged.
 */
import type Phaser from "phaser";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import type { GameBridge } from "@/game/bridge";
import { DemoBedroom, ServerLink, type BedroomLink } from "./bedroom/link";
import type { Role } from "./bedroom/state";
import { Director } from "./darna/director";
import Menu from "./darna/Menu";
import { BedStage } from "./darna/stage";
import { IslandPolish } from "./island/polish";

/** Review builds: side by side, both screens share the bedroom held by the page around them. */
type DemoWindow = Window & { __swyBedroom?: DemoBedroom };

export function attachM010(game: Phaser.Game) {
  if (typeof window === "undefined") return;
  const review = process.env.SWY_REVIEW_BUILD === "true";
  const query = new URLSearchParams(window.location.search);
  // Review builds only: the untouched island, for before/after comparison.
  if (review && query.get("m010") === "off") return;
  const demo = review && window.location.pathname.startsWith("/rehearsal-preview");

  let polish: IslandPolish | null = null;
  let stage: BedStage | null = null;
  let scene: Phaser.Scene | null = null;
  let host: HTMLDivElement | null = null;
  let root: ReturnType<typeof createRoot> | null = null;
  let failed = false;

  const link = (role: Role, bridge: GameBridge): (() => BedroomLink) => {
    if (demo) {
      let around = window as DemoWindow;
      try { if ((window.parent as DemoWindow).__swyBedroom || query.has("frame")) around = window.parent as DemoWindow; } catch { /* another origin: stay local */ }
      const world = (around.__swyBedroom ??= new DemoBedroom());
      return () => world.link(role, false);
    }
    // Quiet whenever the game's own sync is quiet (idle, hidden, offline): no extra database wake-ups.
    return () => new ServerLink(undefined, () => performance.now() - bridge.syncedAt < 30_000);
  };

  const before = () => { try { stage?.before(); } catch (e) { stop(e); } };
  const after = (time: number, delta: number) => {
    try { polish?.update(delta); stage?.after(time, delta); } catch (e) { stop(e); }
  };
  const unhook = () => { scene?.events.off("preupdate", before); scene?.events.off("postupdate", after); };
  function stop(e: unknown) {
    console.warn("[m010] switched off", e);
    unhook();
    teardown();
  }
  function teardown() {
    stage?.destroy();
    stage = null;
    polish = null;
    const r = root, h = host;
    root = null;
    host = null;
    // React must not unmount a root while another one is rendering.
    setTimeout(() => { r?.unmount(); h?.remove(); }, 0);
  }

  const start = () => {
    if (scene || failed) return;
    const world = game.scene.getScene("world");
    const bridge = game.registry.get("bridge") as GameBridge | undefined;
    if (!world || !bridge || !world.sys.isActive()) return;
    game.events.off("step", start);
    scene = world;
    try {
      polish = new IslandPolish(world, bridge);
    } catch (e) {
      console.warn("[m010] atmosphere not added", e);
    }
    try {
      const director = new Director(bridge.me.role, link(bridge.me.role, bridge));
      stage = new BedStage(world as ConstructorParameters<typeof BedStage>[0], bridge, director);
      host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      root.render(createElement(Menu, { stage, director, bridge }));
      // For automated tests of review builds only.
      if (demo && query.has("probe")) (window as Window & { __swyBed?: unknown }).__swyBed = { director, stage, bridge };
    } catch (e) {
      failed = true;
      console.warn("[m010] bed not attached", e);
    }
    world.events.on("preupdate", before);
    world.events.on("postupdate", after);
  };

  game.events.on("step", start);
  game.events.once("destroy", () => {
    game.events.off("step", start);
    unhook();
    teardown();
  });
}
