import type { Appearance } from "@/db/schema";
import { emptyWorld, viewFor, type Role, type WorldView } from "@/lib/activities";
import type { MidnightState } from "@/lib/midnight";
import type { Kind } from "./choreography";
import { BookshopLink } from "./bookshop-link";
import { CinemaLink } from "./cinema-link";
import { ReactionLink } from "./reaction-link";
import type { Action, RoomId } from "./rooms";

export type Dir = "up" | "down" | "left" | "right";

export const EMOJI: Record<string, string> = { wave: "👋", heart: "❤️", laugh: "😂", flower: "🌸", sparkle: "✨", sleepy: "💤", popcorn: "🍿", shy: "☺️", sad: "🥺" };

export type LocalState = {
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  pose: string;
  zone: string;
};

export type PartnerState = {
  name: string;
  appearance: Appearance;
  online: boolean;
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  pose: string;
  zone: string;
  emote: string | null;
  emoteAt: number;
};

/** What the HUD needs to know about the scene; recomputed by the game loop, read a few times per second. */
export type HudState = {
  action: Action | null;
  near: boolean;
  sitting: boolean;
  bothSitting: boolean;
  linked: boolean; // hand in hand
  /** A shared reaction is being played. */
  playing: Kind | null;
  canSit: boolean; // an empty seat is within reach
  star: number; // id of the shooting star currently (or just) visible, 0 if none
};

/**
 * Shared mutable state between React (HUD / networking) and the Phaser scene.
 * Keeping it a plain object means the game loop never waits for React renders.
 */
export class GameBridge {
  local: LocalState;
  partner: PartnerState | null = null;
  joystick = { x: 0, y: 0 };
  hourOverride: number | null = null;
  manualEventAt: number | null = null;
  midnight: { lit: { host: boolean; guest: boolean }; celebration: boolean; nightfall: boolean } = {
    lit: { host: false, guest: false }, celebration: false, nightfall: false,
  };
  galleryUnlocked = false;
  /** An open card, panel or finale: movement and shortcuts pause. */
  uiOpen = false;
  finaleOpen = false;
  /** Height in CSS pixels of a sheet that covers the lower part of a phone; the camera makes room for it. */
  sheet = 0;
  hud: HudState = { action: null, near: false, sitting: false, bothSitting: false, linked: false, playing: null, canSit: false, star: 0 };

  /** Maram's Bookshop & Stationery Store: shared live shop state. */
  readonly bookshop = new BookshopLink();
  /** Midnight Cinema: the shared screen, and what the scene knows about it. */
  readonly cinema = new CinemaLink();
  /** Shared reactions: the invitation, the running performance, and who leads. */
  readonly reaction = new ReactionLink();
  /** For automated tests only (`?probe`): what this screen is showing at this instant. */
  probe: { at: number; id: number; kind: Kind | null; phase: string; t: number; me: number[]; mate: number[] | null } | null = null;

  world: WorldView;
  worldRev = 0;
  /** Server clock estimate, for effects both players must see at the same moment. */
  private clock = { server: Date.now(), mono: typeof performance === "undefined" ? 0 : performance.now() };

  /** Registered by the scene */
  scene: {
    showBubble(mine: boolean, text: string): void;
    toggleSit(): "sat" | "stood" | "busy";
    working(on: boolean): void;
    localEmote(emote: string): void;
    burst(kind: "heart" | "sparkle" | "drop", n: number, at?: { x: number; y: number }): void;
    teleport(x: number, y: number, dir: Dir): void;
    enterRoom(id: RoomId): void;
    leaveRoom(id: RoomId): void;
  } | null = null;

  /** Registered by React */
  onZone: (zoneId: string) => void = () => {};
  onWorld: (w: WorldView) => void = () => {};
  onMidnight: (m: MidnightState) => void = () => {};
  onEmote: (mine: boolean, emote: string) => void = () => {};
  /** When the server last answered (monotonic ms): without news, nobody can be held by the hand. */
  syncedAt = typeof performance === "undefined" ? 0 : performance.now();
  /** Registered by the network client: send now instead of waiting for the next idle tick. */
  wake: () => void = () => {};

  constructor(
    public me: { id: number; role: Role; name: string; appearance: Appearance },
    start: { x: number; y: number; dir: Dir },
    zone: string,
  ) {
    this.local = { ...start, moving: false, pose: "none", zone };
    this.world = viewFor(emptyWorld(), me.role);
  }

  setWorld(w: WorldView, rev?: number) {
    this.world = w;
    if (rev !== undefined) this.worldRev = rev;
    this.onWorld(w);
  }
  syncClock(server: number, rtt: number) {
    const next = { server: server + rtt / 2, mono: performance.now() };
    // Ignore jitter; adopt real corrections.
    if (Math.abs(next.server - this.serverNow()) > 60) this.clock = next;
  }
  /** The best estimate available: what two people do together depends on it. */
  now() {
    return this.cinema.now(() => this.serverNow());
  }
  serverNow() {
    return this.clock.server + (performance.now() - this.clock.mono);
  }
}
