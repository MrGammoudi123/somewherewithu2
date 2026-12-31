import { gameRequest } from "@/lib/game-request";
import { T } from "@/i18n/tn";
import type { Act, WorldView } from "@/lib/activities";
import type { BookshopCmd, BookshopView } from "@/lib/bookshop";
import { WATCH_SYNC_MS, type CinemaCommand, type CinemaView } from "@/lib/cinema";
import type { MidnightState } from "@/lib/midnight";
import type { ReactionCommand, ReactionView } from "@/lib/reactions";
import type { Dir, GameBridge, PartnerState } from "./bridge";
import { inGallery } from "./gallery";
import type { Sent } from "./reaction-link";
import { ageEventIn, eventAlarm } from "@/m011/event";
import { m012 } from "@/m012/link";
import type { Live } from "@/m012/state";
import { m018 } from "@/m018/link";
import type { State as M018State } from "@/m018/state";

export type ChatMsg = { id: number; mine: boolean; text: string; at: number };

type SyncReply = {
  t: number; partner: PartnerState | null; messages: ChatMsg[];
  correction?: { x: number; y: number; dir: Dir } | null; midnight: MidnightState; rev: number; world?: WorldView;
  t1?: number; t2?: number; cinema?: CinemaView; reaction?: ReactionView; bookshop?: BookshopView;
};
type ReactReply = { ok?: boolean; error?: string; code?: string; reaction?: ReactionView; t1?: number; t2?: number };
type CinemaReply = { ok?: boolean; error?: string; code?: string; cinema?: CinemaView; t1?: number; t2?: number };
const INPUT = ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"] as const;
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Unique per press; a retry reuses it, so the server never does the same thing twice. */
const commandId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** "paused": nobody has touched this screen for a long while. "elsewhere": another tab took over. */
export type NetStatus = "online" | "reconnecting" | "paused" | "elsewhere";
/** A hidden tab says goodbye gently for this long, then stops asking altogether. */
export const HIDDEN_GRACE_MS = 20_000;
/** A visible screen nobody touches stops too, so a forgotten tab cannot keep the database awake. */
export const IDLE_SUSPEND_MS = 10 * 60_000;
/** During a film nobody touches anything, so it is given much longer. */
export const WATCH_SUSPEND_MS = 3 * 60 * 60_000;

export function suspendReason(s: { hiddenMs: number; untouchedMs: number; watching: boolean; msToMidnight: number | null }): "hidden" | "idle" | null {
  if (s.hiddenMs >= HIDDEN_GRACE_MS) return "hidden";
  // Never around midnight: somebody waiting quietly on the hill must not be put to sleep.
  if (s.msToMidnight !== null && s.msToMidnight < 30 * 60_000 && s.msToMidnight > -10 * 60_000) return null;
  return s.untouchedMs >= (s.watching ? WATCH_SUSPEND_MS : IDLE_SUSPEND_MS) ? "idle" : null;
}
export const retryDelay = (fails: number, nearMidnight: boolean, jitter = Math.random()) =>
  Math.round(Math.min(nearMidnight ? 2000 : 30_000, 600 * 2 ** Math.max(0, fails - 1)) * (0.8 + jitter * 0.2));

export type NetHandlers = {
  onStatus(s: NetStatus): void;
  onMessages(m: ChatMsg[]): void;
  onUnauthorized(): void;
};

/** While somebody waits for an answer, or both are in the middle of something: "stop" must not take long to arrive. */
export const REACT_SYNC_MS = 350;
/**
 * Delay until the next sync, in ms. Movement is sent about five times a second (the other screen
 * interpolates), and two people standing still settle to one request every three seconds each.
 */
export function syncDelay(s: { moving: boolean; partnerOnline: boolean; hidden: boolean; quietMs: number; watching?: boolean; reacting?: boolean; shopping?: boolean }): number {
  if (s.hidden) return 3000;
  // Walking alone: nobody is watching, so the position only needs keeping.
  if (s.moving) return s.partnerOnline ? 200 : 1000;
  const calm = !s.partnerOnline ? (s.quietMs < 5000 ? 1500 : 3000) : s.quietMs < 3000 ? 350 : s.quietMs < 8000 ? 700 : s.quietMs < 30_000 ? 1500 : 3000;
  // In front of the screen, the partner's pause or seek should not take long to arrive.
  return Math.min(calm, s.watching ? WATCH_SYNC_MS : Infinity, s.reacting ? REACT_SYNC_MS : Infinity, s.shopping ? 800 : Infinity);
}

/**
 * Realtime transport: one adaptive HTTPS sync against Next.js + PostgreSQL carries presence, chat,
 * consent requests, shared activities and the midnight clock. Local actions wake it immediately,
 * so slowing down while idle never delays what this player does.
 */
export class NetClient {
  private running = false;
  private sinceMsg = 0;
  private firstSync = true;
  private pendingEmote: string | null = null;
  private fails = 0;
  private lastActivity = 0;
  private wakeUp: (() => void) | null = null;
  private resume: (() => void) | null = null;
  private readonly tab = `${commandId()}-tab`;
  private claim = true;
  private overtaken = false;
  private touched = 0;
  private hiddenAt: number | null = null;
  private inflight: AbortController | null = null;
  private sentAt = 0;
  private eventIn: number | null = null;
  private eventSeenAt = 0;
  /** The clock that draws shared things, for screens that must agree with it. */
  serverNow = () => this.bridge.now();

  constructor(private bridge: GameBridge, private h: NetHandlers) {}

  sendEmote(e: string) {
    this.pendingEmote = e;
    this.wake();
  }
  /** Something just happened here: publish now and stay responsive for a while. */
  wake = () => {
    this.lastActivity = performance.now();
    if (!this.fails) this.wakeUp?.();
  };

  start() {
    this.running = true;
    this.lastActivity = this.touched = performance.now();
    this.hiddenAt = document.hidden ? performance.now() : null;
    this.bridge.wake = this.wake;
    this.bridge.reaction.send = (cmd) => this.react(cmd);
    document.addEventListener("visibilitychange", this.onVisible);
    window.addEventListener("online", this.onOnline);
    for (const e of INPUT) window.addEventListener(e, this.onInput, { capture: true, passive: true });
    void this.loop();
  }
  stop() {
    this.running = false;
    document.removeEventListener("visibilitychange", this.onVisible);
    window.removeEventListener("online", this.onOnline);
    for (const e of INPUT) window.removeEventListener(e, this.onInput, { capture: true });
    this.inflight?.abort();
    this.resume?.();
    this.wakeUp?.();
  }
  /** "Use this screen": take the avatar back from another tab. */
  takeOver() {
    this.claim = true;
    this.overtaken = false;
    this.touched = performance.now();
    this.resume?.();
  }
  private onInput = (e?: Event) => {
    this.touched = performance.now();
    // A moving mouse is not "I am back", and only the button takes a player from another screen.
    if (e?.type !== "pointermove" && !this.overtaken) this.resume?.();
  };
  private onVisible = () => {
    if (document.hidden) { this.hiddenAt = performance.now(); return; }
    this.hiddenAt = null;
    this.abandonStale();
    this.onInput();
    this.wake();
  };
  /** The connection is back: do not sit out the pause between two attempts. */
  private onOnline = () => { this.lastActivity = performance.now(); this.abandonStale(); this.wakeUp?.(); };
  /** A request left hanging by a sleeping phone or a changed network is not worth waiting for. */
  private abandonStale() { if (this.inflight && performance.now() - this.sentAt > 2500) this.inflight.abort(); }

  /** Send an activity intention. The reply already carries the new shared state. */
  async act(a: Act): Promise<{ ok: boolean; event?: string; error?: string }> {
    this.lastActivity = performance.now();
    try {
      const r = await gameRequest("/api/world/act", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) });
      const d = (await r.json()) as { ok?: boolean; event?: string; error?: string; world?: WorldView };
      if (d.world) this.bridge.setWorld(d.world);
      return { ok: r.ok, event: d.event, error: d.error ?? (r.ok ? undefined : T.err.generic) };
    } catch {
      return { ok: false, error: T.err.offline };
    }
  }

  /** Send a bookshop & stationery store action. Reply carries the updated shared state. */
  async bookshop(cmd: BookshopCmd): Promise<{ ok: boolean; event?: string; code?: string; error?: string; amount?: number }> {
    this.lastActivity = performance.now();
    const l = this.bridge.local, body = JSON.stringify({ ...cmd, cmdId: commandId(), x: l.x, y: l.y });
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await gameRequest("/api/world/bookshop", { method: "POST", headers: { "content-type": "application/json" }, body });
        if (r.status >= 500 && attempt === 0) { await pause(600); continue; }
        const d = (await r.json().catch(() => ({}))) as { ok?: boolean; event?: string; code?: string; error?: string; bookshop?: BookshopView };
        if (d.bookshop) this.bridge.bookshop.apply(d.bookshop);
        // Just walked in and the position is not stored yet: publish it and try once more.
        if (d.code === "far" && attempt === 0) { this.wake(); await pause(450); continue; }
        this.wake();
        return { ok: r.ok, code: d.code, event: d.event, amount: d.event === "duplicate" ? undefined : d.bookshop?.lastEvent?.amount, error: r.ok ? undefined : d.error ?? T.err.generic };
      } catch {
        if (attempt === 0) { await pause(600); continue; }
        return { ok: false, error: T.err.offline };
      }
    }
  }

  /**
   * Invite, answer, cancel, stop or lead. Carries where this player stands right now, and retries once
   * with the same id, so a dropped reply never asks twice.
   */
  async react(cmd: ReactionCommand): Promise<Sent> {
    this.lastActivity = performance.now();
    const b = this.bridge, wire = cmd.type === "invite" ? { action: "request", kind: cmd.kind } : cmd.type === "answer" ? { action: "respond", id: cmd.id, accept: cmd.accept } : { action: cmd.type, id: cmd.id };
    const cmdId = commandId();
    for (let attempt = 0; ; attempt++) {
      try {
        const sent = performance.now();
        const r = await gameRequest("/api/world/interact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...wire, cmdId, x: b.local.x, y: b.local.y }) });
        const received = performance.now();
        if (r.status >= 500 && attempt === 0) { await pause(600); continue; }
        const d = (await r.json().catch(() => ({}))) as ReactReply;
        if (d.t1 && d.t2) b.cinema.clock.add(sent, d.t1, d.t2, received);
        if (d.reaction) b.reaction.apply(d.reaction);
        this.wake();
        return { ok: r.ok, code: d.code, error: r.ok ? undefined : d.error ?? T.err.generic };
      } catch {
        if (attempt === 0) { await pause(600); continue; }
        return { ok: false, error: T.err.offline };
      }
    }
  }

  /** A button on the shared screen. Retries once with the same id after a dropped request. */
  async cinema(cmd: CinemaCommand): Promise<{ ok: boolean; error?: string; code?: string }> {
    this.lastActivity = performance.now();
    const link = this.bridge.cinema;
    const body = JSON.stringify({ cmd, cmdId: commandId(), baseRev: link.view?.rev ?? 0 });
    for (let attempt = 0; ; attempt++) {
      try {
        const sent = performance.now();
        const r = await gameRequest("/api/world/cinema", { method: "POST", headers: { "content-type": "application/json" }, body });
        const received = performance.now();
        if (r.status >= 500 && attempt === 0) { await pause(700); continue; }
        const d = (await r.json().catch(() => ({}))) as CinemaReply;
        if (d.t1 && d.t2) link.clock.add(sent, d.t1, d.t2, received);
        if (d.cinema) link.apply(d.cinema);
        // Just walked in and the position is not stored yet: publish it and try once more.
        if (d.code === "far" && attempt === 0) { this.wake(); await pause(450); continue; }
        this.wake();
        return { ok: r.ok, code: d.code, error: r.ok ? undefined : d.error ?? T.err.generic };
      } catch {
        if (attempt === 0) { await pause(700); continue; }
        return { ok: false, error: T.err.cinemaOffline };
      }
    }
  }

  private async sleepUntilWanted(status: NetStatus) {
    this.h.onStatus(status);
    await new Promise<void>((r) => { this.resume = r; });
    this.resume = null;
    if (!this.running) return;
    this.lastActivity = performance.now();
    this.h.onStatus("online");
  }

  private async loop() {
    while (this.running) {
      const now = performance.now();
      const watching = this.bridge.local.zone === "cinema-in" && !!this.bridge.cinema.view?.show;
      const msToMidnight = ageEventIn(this.eventIn, this.eventSeenAt, now);
      const why = suspendReason({ hiddenMs: this.hiddenAt === null ? 0 : now - this.hiddenAt, untouchedMs: now - this.touched, watching, msToMidnight });
      if (why) {
        // An untouched screen still wakes for midnight. Hidden and replaced tabs stay asleep.
        const cancel = why === "idle" ? eventAlarm(msToMidnight, () => this.resume?.()) : undefined;
        await this.sleepUntilWanted(why === "idle" ? "paused" : "online");
        cancel?.();
        continue;
      }
      let delay = 250;
      const began = performance.now();
      try {
        if (await this.tick()) {
          this.overtaken = true;
          await this.sleepUntilWanted("elsewhere");
          continue;
        }
        if (this.fails) this.h.onStatus("online");
        this.fails = 0;
        const p = this.bridge.partner;
        const moving = this.bridge.local.moving || (!!p?.online && p.moving);
        if (moving) this.lastActivity = performance.now();
        if (this.bridge.local.moving) this.touched = performance.now();
        delay = syncDelay({ moving, partnerOnline: !!p?.online, hidden: document.hidden, quietMs: performance.now() - this.lastActivity, watching, reacting: !!this.bridge.reaction.view?.ask || !!this.bridge.reaction.duet?.endAt, shopping: this.bridge.local.zone === "gallery" });
      } catch (e) {
        if (e instanceof Error && e.message === "401") {
          this.h.onUnauthorized();
          return;
        }
        if (++this.fails >= 2) this.h.onStatus("reconnecting");
        delay = retryDelay(this.fails, this.eventIn !== null && Math.abs(this.eventIn) < 120_000);
      }
      await new Promise<void>((r) => {
        const t = setTimeout(r, delay);
        // A wake can shorten the wait but never exceed the moving rate.
        this.wakeUp = () => { clearTimeout(t); setTimeout(r, Math.max(0, 150 - (performance.now() - began))); };
      });
      this.wakeUp = null;
    }
  }

  /** Returns true when another tab owns this player now. */
  private async tick(): Promise<boolean> {
    const l = this.bridge.local, screen = this.bridge.cinema.view, together = this.bridge.reaction.view;
    const emote = this.pendingEmote;
    this.pendingEmote = null;
    const sent = performance.now();
    const abort = new AbortController(), limit = setTimeout(() => abort.abort(), 10_000);
    this.inflight = abort;
    this.sentAt = sent;
    let res: Response;
    let d: SyncReply & { superseded?: boolean };
    try {
      res = await gameRequest("/api/world/sync", {
        method: "POST",
        signal: abort.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ x: Math.round(l.x * 100) / 100, y: Math.round(l.y * 100) / 100, dir: l.dir, moving: l.moving, pose: l.pose, zone: l.zone, emote, sinceMsg: this.sinceMsg, rev: this.bridge.worldRev, crev: screen ? screen.rev : -1, cid: screen?.id, rrev: together ? together.rev : -1, rid: together?.id, brev: this.bridge.bookshop.view ? this.bridge.bookshop.view.rev : -1, tab: this.tab, claim: this.claim, m012: m012.rev(this.bridge), m018: m018.rev(this.bridge) }),
        cache: "no-store",
      });
      if (res.status === 401) throw new Error("401");
      if (!res.ok) throw new Error(String(res.status));
      d = (await res.json()) as SyncReply & { superseded?: boolean };
    } catch (e) {
      this.pendingEmote ??= emote;
      throw e;
    } finally {
      clearTimeout(limit);
      this.inflight = null;
    }
    if (d.superseded) return true;
    this.claim = false;
    m012.apply(this.bridge, (d as { m012?: Live }).m012);
    m018.apply(this.bridge, (d as { m018?: M018State }).m018);
    const received = performance.now();
    const b = this.bridge;
    b.syncedAt = received;
    b.syncClock(d.t, performance.now() - sent);
    if (d.t1 && d.t2) b.cinema.clock.add(sent, d.t1, d.t2, received);
    if (d.cinema && b.cinema.apply(d.cinema)) this.lastActivity = performance.now();
    if (d.bookshop && b.bookshop.apply(d.bookshop)) this.lastActivity = performance.now();
    b.partner = d.partner;
    if (d.reaction && b.reaction.apply(d.reaction)) this.lastActivity = performance.now();
    b.onMidnight(d.midnight);
    this.eventIn = d.midnight.eventAt === null ? null : d.midnight.eventAt - d.midnight.serverNow;
    this.eventSeenAt = received;
    if (d.world) b.setWorld(d.world, d.rev);
    else b.worldRev = d.rev;
    // A stale response from the previous room must not yank a player back after a transition.
    if (d.correction && b.local.zone === l.zone && inGallery(b.local) === inGallery(l)) b.scene?.teleport(d.correction.x, d.correction.y, d.correction.dir);

    if (d.messages.length) {
      this.sinceMsg = d.messages[d.messages.length - 1].id;
      if (!this.firstSync) for (const m of d.messages) if (!m.mine) b.scene?.showBubble(false, m.text);
      this.h.onMessages(d.messages);
      this.lastActivity = performance.now();
    }

    this.firstSync = false;
    return false;
  }
}
