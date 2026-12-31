/** Shared between the React cinema controls, the network client and the Phaser scene. */
import type { CinemaView } from "@/lib/cinema";
import { ClockEstimator } from "@/lib/cinema-sync";

export type ScreenRect = { x: number; y: number; w: number; h: number };

export class CinemaLink {
  view: CinemaView | null = null;
  readonly clock = new ClockEstimator();
  /** Host, guest — for the title card. */
  names: [string, string] = ["", ""];
  /** The in-world screen in CSS pixels; null outside the cinema. */
  rect: ScreenRect | null = null;
  inside = false;
  seated = false;
  mateInside = false;
  mateSeated = false;
  /** The local player reached the end of the film. */
  ended = false;
  /** Seat to sit back down in after a refresh. */
  resume: string | null = null;
  onFrame: () => void = () => {};
  onReaction: (mine: boolean, emote: string) => void = () => {};
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getView = () => this.view;

  /** Keeps the newest state, whatever order replies arrive in. */
  apply(next: CinemaView): boolean {
    const cur = this.view;
    if (cur && (cur.id === next.id ? next.rev <= cur.rev : !next.id)) return false;
    this.view = next;
    for (const fn of [...this.listeners]) fn();
    return true;
  }

  /** Best estimate of the server's clock. */
  now(fallback: () => number) {
    return this.clock.now(performance.now()) ?? fallback();
  }
}
