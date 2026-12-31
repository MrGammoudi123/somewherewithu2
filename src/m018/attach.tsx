/**
 * The single client hook for M018: give it the running game. It waits for the world scene, adds the
 * living world and the Together controls, and removes itself with the game. If anything here fails,
 * the island carries on unchanged.
 */
import type Phaser from "phaser";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { GameBridge } from "@/game/bridge";
import { LivingWorld, type World } from "./stage";
import { quietWindow, type Weather } from "./weather";
import Together from "./ui";

export function attachM018(game: Phaser.Game) {
  if (typeof window === "undefined") return;
  let living: LivingWorld | null = null, scene: Phaser.Scene | null = null, root: Root | null = null, host: HTMLDivElement | null = null;
  const quiet = () => { const b = game.registry.get("bridge") as GameBridge | undefined; return !!b && (quietWindow(b.serverNow(), b.manualEventAt) || b.finaleOpen || ("hold" in b && b.hold === true)); };
  const after = (time: number, delta: number) => {
    if (quiet()) { stop(); game.events.on("step", start); return; }
    try { living?.update(time, delta); } catch (e) { console.warn("[m018] switched off", e); stop(); }
  };
  function stop() {
    game.events.off("step", start);
    scene?.events.off("postupdate", after);
    scene?.events.off("shutdown", restart);
    living?.destroy();
    living = null;
    const r = root, h = host;
    root = null; host = null;
    setTimeout(() => { r?.unmount(); h?.remove(); }, 0);
  }
  function restart(){stop();game.events.on("step",start)}
  const start = () => {
    const world = game.scene.getScene("world"), bridge = game.registry.get("bridge") as GameBridge | undefined;
    if (!world || !bridge || !world.sys.isActive() || quiet()) return;
    game.events.off("step", start);
    try {
      scene = world;
      living = new LivingWorld(world as World, bridge);
      // Looking only: ?sky=rain previews a weather. It changes no clock and unlocks nothing.
      const sky = new URLSearchParams(window.location.search).get("sky");
      if (process.env.SWY_REVIEW_BUILD === "true" && sky && ["clear", "breeze", "clouds", "drizzle", "rain", "mist"].includes(sky)) living.forced = sky as Weather;
      world.events.on("postupdate", after);
      world.events.once("shutdown",restart);
      host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      root.render(createElement(Together, { bridge, world: living }));
    } catch (e) {
      console.warn("[m018] not added", e);
      stop();
    }
  };
  game.events.on("step", start);
  game.events.once("destroy", stop);
}
