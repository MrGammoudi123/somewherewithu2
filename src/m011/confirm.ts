// M011: one urgent midnight confirmation at a time. Pure timers, no React, so it can be tested.
import type { MidnightState } from "@/lib/midnight";

export const CONFIRM_TIMEOUT_MS = 8_000;
/** A request this old when the network or the screen comes back is assumed dead. */
export const STALE_MS = 2_500;
export const SLOW_AFTER_MS = 4_000;

/** Pause after a finished attempt: quick around zero, calm if the server stays away. */
export function confirmDelay(urgentForMs: number, fails: number): number {
  const base = urgentForMs < 15_000 ? 500 : urgentForMs < 60_000 ? 2_000 : urgentForMs < 300_000 ? 5_000 : 15_000;
  return fails ? Math.max(base, Math.min(8_000, 500 * 2 ** (fails - 1))) : base;
}

export type ConfirmDeps = {
  request(signal: AbortSignal): Promise<{ status: number; state?: MidnightState }>;
  accept(state: MidnightState): void;
  now(): number;
  hidden(): boolean;
};

export class Confirmer {
  private inflight: AbortController | null = null;
  private startedAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private urgentSince: number | null = null;
  private fails = 0;
  private dead = false;
  private signedOut = false;

  constructor(private deps: ConfirmDeps) {}

  /** Ask once now. A second call while one is pending does nothing. */
  check = async (): Promise<void> => {
    if (this.dead || this.signedOut || this.inflight) return;
    clearTimeout(this.timer);
    const abort = new AbortController();
    const limit = setTimeout(() => abort.abort(), CONFIRM_TIMEOUT_MS);
    this.inflight = abort;
    this.startedAt = this.deps.now();
    try {
      const r = await this.deps.request(abort.signal);
      // An abandoned answer is ignored, even if it turns up later.
      if (this.inflight !== abort || this.dead) return;
      if (r.status === 401) this.signedOut = true; // the sync loop signs the player out
      if (r.state) { this.fails = 0; this.deps.accept(r.state); } else this.fails++;
    } catch {
      if (this.inflight === abort) this.fails++;
    } finally {
      clearTimeout(limit);
      if (this.inflight === abort) { this.inflight = null; this.schedule(); }
    }
  };

  /** Turn the urgent loop on around zero; off as soon as the server has confirmed. */
  urge(on: boolean) {
    if (!on) { this.urgentSince = null; clearTimeout(this.timer); return; }
    if (this.urgentSince !== null) return;
    this.urgentSince = this.deps.now();
    void this.check();
  }

  /** The network or the screen came back, or the player pressed retry. */
  reconcile = (force = false) => {
    if (this.dead || this.deps.hidden()) return;
    if (this.inflight && (force || this.deps.now() - this.startedAt > STALE_MS)) {
      this.inflight.abort();
      this.inflight = null;
    }
    this.fails = 0;
    void this.check();
  };

  revive() { this.dead = false; }

  dispose() {
    this.dead = true;
    this.urgentSince = null;
    clearTimeout(this.timer);
    this.inflight?.abort();
    this.inflight = null;
  }

  private schedule() {
    clearTimeout(this.timer);
    // Hidden screens stop asking; coming back reconciles at once.
    if (this.dead || this.signedOut || this.urgentSince === null || this.deps.hidden()) return;
    this.timer = setTimeout(() => void this.check(), confirmDelay(this.deps.now() - this.urgentSince, this.fails));
  }
}
