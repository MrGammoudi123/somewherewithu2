/** Lets React reach the scene layer without importing Phaser on the server. */
import type { GameBridge } from "@/game/bridge";
import type { M012Stage } from "./stage";

export const stages = new WeakMap<GameBridge, M012Stage>();
export const stageFor = (b: GameBridge) => stages.get(b) ?? null;
