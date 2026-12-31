/**
 * One player's side of the bed: walking there with the ordinary movement, asking the server, and
 * deciding how far into bed each of them currently is. No engine and no DOM, so two of these can be
 * tested against the real rules.
 *
 * The server (M010 bedroom reducer) stays the only authority on who is in bed and what they share.
 * While somebody is in bed their synced position stays on the free floor beside it.
 */
import type { Point } from "@/game/rooms";
import type { BedroomLink, Press, Snapshot } from "../bedroom/link";
import { isHere, otherRole, type ActKind, type Item, type Place, type Role } from "../bedroom/state";
import { REFUSED } from "../bedroom/words";
import { atBedside, dist, findPath, nearBed, STAND, TABLE_STAND } from "./geometry";

export type Wish =
  | { t: "lie" | "sit" | "up" | "sleep" | "wakeUp" | "lights" | "curtains" | "rain" | "stop" }
  | { t: "ask"; kind: ActKind }
  | { t: "accept" | "decline" | "cancel"; id: string }
  | { t: "brew"; item: Item };

export type Input = {
  /** Local monotonic ms. */
  now: number;
  me: Point;
  inHome: boolean;
  /** The partner as the game itself sees them; null when offline or not in Darna. */
  partner: Point | null;
  /** Something with priority: a shared reaction, the midnight event, sitting elsewhere. */
  interrupted: boolean;
  /** This player is pushing the stick or a movement key. */
  manual: boolean;
  /** A panel is open: the walk waits. */
  paused: boolean;
};
export type Output = { drive: { x: number; y: number } | null; pin: Point | null; working: boolean };

export const IN_MS = 1500;
export const OUT_MS = 750;
const PEEK_MS = 3000;
/** The scene's walking speed in native px per second, and how close counts as there. */
const SPEED = 62, ARRIVE = 2.6;
/** Who sits up for which shared action (the asker and the one answering). */
const SITS: Record<"ask" | "accept", ReadonlySet<ActKind>> = {
  ask: new Set(["hug", "pillowfight", "breakfast", "hair", "forehead", "wake"]),
  accept: new Set(["hug", "pillowfight", "breakfast"]),
};

export const onBed = (place: Place | undefined) => place === "bed" || place === "sit";

type Walk = { pts: Point[]; goal: Point; best: number; since: number; arrive: () => void };

export class Director {
  snap: Snapshot | null = null;
  /** How far into bed each one is, 0 = on their feet, 1 = tucked in. */
  p: Record<Role, number> = { host: 0, guest: 0 };
  walk: Walk | null = null;
  /** Carrying the tray from the table to the bed. */
  carrying = false;
  toast = { text: "", n: 0 };
  version = 0;
  /** True while connected to the bedroom (joined, sending heartbeats). */
  get engaged() { return !!this.link; }

  private link: BedroomLink | null = null;
  private close: (() => void) | null = null;
  private first: ((s: Snapshot | null) => void)[] = [];
  private listeners = new Set<() => void>();
  private skew = 0;
  private last = 0;
  private dt = 16;
  private peekedAt = -1e9;
  private peeking = false;
  private wasHome = false;
  private leaving = false;
  private busy = false;
  private me: Point = { x: 0, y: 0 };
  private waited: Record<Role, number> = { host: 0, guest: 0 };
  private seenUp: Record<Role, boolean> = { host: false, guest: false };
  private dead = false;
  private looked = false;

  constructor(readonly role: Role, private makeLink: () => BedroomLink) {}

  subscribe = (f: () => void) => { this.listeners.add(f); return () => void this.listeners.delete(f); };
  private changed() { this.version++; this.listeners.forEach((f) => f()); }
  serverNow() { return Date.now() + this.skew; }
  get state() { return this.snap?.state ?? null; }
  get myPlace(): Place { return this.state?.p[this.role].place ?? "out"; }
  /** In bed on the server and not on the way out. */
  get inBed() { return onBed(this.myPlace) && !this.leaving; }
  get partnerReady() { return !!this.state && isHere(this.state as never, otherRole(this.role), this.serverNow()); }

  private say(text: string) { this.toast = { text, n: this.toast.n + 1 }; this.changed(); }

  private receive = (s: Snapshot) => {
    const before = this.snap;
    this.snap = s;
    if (this.link) this.skew = this.link.offset();
    if (!onBed(s.state.p[this.role].place)) this.leaving = false;
    for (const f of this.first.splice(0)) f(s);
    if (!before || before.state.rev !== s.state.rev || before.offline !== s.offline) this.changed();
  };

  /** Join, and wait for the first answer, so that no command ever overtakes the join. */
  private engage(): Promise<Snapshot | null> {
    if (this.dead) return Promise.resolve(null);
    if (this.link) return this.first.length || !this.snap ? new Promise((r) => this.first.push(r)) : Promise.resolve(this.snap);
    this.link = this.makeLink();
    return new Promise((resolve) => {
      this.first.push(resolve);
      this.close = this.link!.open(this.receive);
    });
  }
  private disengage() {
    if (!this.link) return;
    this.close?.();
    this.link = null;
    this.close = null;
    for (const f of this.first.splice(0)) f(null);
    // Keep what the room looks like (lights, curtains); forget that we are in it.
    if (this.snap) {
      const p = { ...this.snap.state.p, [this.role]: { ...this.snap.state.p[this.role], place: "out" as const, asleep: false } };
      this.snap = { ...this.snap, state: { ...this.snap.state, p, ask: null, act: null } };
    }
    this.leaving = false;
    this.changed();
  }
  dispose() { this.disengage(); this.walk = null; this.dead = true; this.listeners.clear(); }

  private async send(press: Press) {
    if (!(await this.engage()) || !this.link) return "gone" as const;
    const err = await this.link.send(press);
    if (err) this.say(REFUSED[err]);
    return err;
  }

  private walkTo(goal: Point, arrive: () => void) {
    if (dist(this.me, goal) <= 3) return arrive();
    const pts = findPath(this.me, goal);
    if (!pts) return this.say("Can't get there from here.");
    this.walk = { pts, goal, best: Infinity, since: this.last, arrive };
    this.changed();
  }
  /** Stop walking there; nothing has been sent yet. */
  cancelWalk() {
    if (!this.walk) return;
    this.walk = null;
    this.carrying = false;
    this.changed();
  }

  /** Get into bed (walking there first), then carry on with `then`. */
  private goBed(how: "lie" | "sit", then?: () => unknown) {
    const settle = async () => {
      this.carrying = false;
      this.leaving = false;
      if (!(await this.send({ type: how })) && then) await then();
    };
    this.walkTo(STAND[this.role], () => void settle());
  }

  private getUp() {
    if (!onBed(this.myPlace) || this.leaving) return;
    this.leaving = true;
    this.changed();
    // A lost request is repeated by the next frame.
    void this.send({ type: "getUp" }).then(() => { if (onBed(this.myPlace)) this.leaving = false; });
  }

  async press(w: Wish) {
    // One intention at a time: a double tap never sends or walks twice.
    if (this.busy) return;
    this.busy = true;
    setTimeout(() => (this.busy = false), 250);
    this.cancelWalk();
    switch (w.t) {
      case "lie": case "sit":
        if (this.inBed) { if (this.myPlace !== (w.t === "lie" ? "bed" : "sit")) await this.send({ type: w.t }); }
        else this.goBed(w.t);
        return;
      case "up": this.getUp(); return;
      case "sleep":
        if (this.inBed) await this.send({ type: "sleep" });
        else this.goBed("lie", () => this.send({ type: "sleep" }));
        return;
      case "ask": {
        const ask = async () => {
          // The other one joins a few seconds after somebody gets onto the bed: give them that.
          for (let i = 0; i < 24 && !this.partnerReady && this.link && this.inBed; i++) await new Promise((r) => setTimeout(r, 250));
          if (this.link) await this.send({ type: "ask", kind: w.kind });
        };
        if (this.inBed) { await ask(); return; }
        const go = () => this.goBed(SITS.ask.has(w.kind) ? "sit" : "lie", ask);
        const tray = this.state?.tray;
        if (w.kind === "breakfast" && tray?.by === this.role) this.walkTo(TABLE_STAND, () => { this.carrying = true; go(); });
        else go();
        return;
      }
      case "accept": {
        const ask = this.state?.ask;
        if (!ask || ask.id !== w.id) { this.say(REFUSED.gone); return; }
        const yes = () => this.send({ type: "accept", id: w.id });
        // The yes is only sent once both bodies are there, so the shared moment starts complete.
        if (this.inBed) await yes();
        else this.goBed(SITS.accept.has(ask.kind) ? "sit" : "lie", yes);
        return;
      }
      case "decline": case "cancel": await this.send({ type: w.t, id: w.id }); return;
      case "brew": {
        const brew = () => this.walkTo(TABLE_STAND, () => void this.send({ type: "brew", item: w.item }));
        if (this.inBed) { this.getUp(); this.walkTo(TABLE_STAND, () => void this.send({ type: "brew", item: w.item })); }
        else brew();
        return;
      }
      default: await this.send({ type: w.t });
    }
  }

  /** Advance one frame. */
  frame(i: Input): Output {
    const elapsed = Math.max(0, i.now - (this.last || i.now)), dt = Math.min(100, elapsed);
    // The scene moves up to a quarter second's worth in one frame: steer for that real step.
    this.dt = Math.min(250, elapsed) || 16;
    this.last = i.now;
    this.me = i.me;
    const none: Output = { drive: null, pin: null, working: false };
    if (!i.inHome) {
      if (this.wasHome || this.link) { this.cancelWalk(); this.disengage(); this.p = { host: 0, guest: 0 }; this.seenUp = { host: false, guest: false }; }
      this.wasHome = false;
      return none;
    }
    this.watch(i);
    this.wasHome = true;

    const role = this.role, them = otherRole(role), s = this.state;
    if (i.interrupted) {
      this.cancelWalk();
      this.getUp();
      this.p[role] = 0;
    } else if (i.manual) {
      this.cancelWalk();
      if (this.p[role] > 0 || onBed(this.myPlace)) this.getUp();
    }

    // In bed according to the server but nowhere near it (an old place after a refresh elsewhere).
    if (this.link && this.inBed && this.p[role] === 0 && !this.walk && !atBedside(i.me, role)) this.getUp();

    for (const r of [role, them]) {
      const place = s?.p[r].place;
      let want = onBed(place);
      if (want && r === role) want = !this.leaving && !i.interrupted && (this.p[r] > 0 || atBedside(i.me, r));
      if (want && r === them) {
        this.waited[r] += dt;
        // Let their walk arrive on this screen before they climb in.
        want = !!i.partner && (this.p[r] > 0 || dist(i.partner, STAND[r]) < 14 || this.waited[r] > 2500);
      } else if (r === them) this.waited[r] = 0;
      if (s && !onBed(place)) this.seenUp[r] = true;
      // Already there when this screen arrived: no climbing in a second time.
      const already = want && !this.seenUp[r] && this.p[r] === 0 && this.serverNow() - s!.p[r].since > 3000 && (r === role || !!i.partner);
      this.p[r] = already ? 1 : want ? Math.min(1, this.p[r] + dt / IN_MS) : Math.max(0, this.p[r] - dt / OUT_MS);
      if (r === them && !i.partner) this.p[r] = 0;
    }

    const pin = this.p[role] > 0 ? STAND[role] : null;
    const tray = s?.tray;
    const working = !!tray && tray.by === role && this.serverNow() - tray.at < 4000 && dist(i.me, TABLE_STAND) <= 4;
    return { drive: pin ? null : this.steer(i), pin, working };
  }

  private steer(i: Input): Output["drive"] {
    const w = this.walk;
    if (!w) return null;
    while (w.pts.length > 1 && dist(i.me, w.pts[0]) < ARRIVE) { w.pts.shift(); w.best = Infinity; }
    const d = dist(i.me, w.pts[0]);
    if (w.pts.length === 1 && d < ARRIVE) {
      this.walk = null;
      this.changed();
      w.arrive();
      return null;
    }
    if (i.paused || d < w.best - 0.3) { w.best = Math.min(w.best, d); w.since = i.now; }
    else if (i.now - w.since > 1500) { this.cancelWalk(); this.say("Something is in the way."); return null; }
    // Never further than the waypoint in one step, or a slow phone would bounce around it for ever.
    // (0.16 is just above what the scene counts as a push.)
    const mag = Math.max(0.16, Math.min(1, d / ((SPEED * this.dt) / 1000)));
    return { x: ((w.pts[0].x - i.me.x) / d) * mag, y: ((w.pts[0].y - i.me.y) / d) * mag };
  }

  /**
   * Network manners: nothing outside Darna; one read on the way in; after that a read every few seconds
   * only while the partner is in Darna too. Joining (and its heartbeat) happens only around the bed.
   */
  private watch(i: Input) {
    if (!this.link) {
      const due = !this.wasHome || (!!i.partner && i.now - this.peekedAt > PEEK_MS);
      if (!due || this.peeking) return;
      this.peeking = true;
      this.peekedAt = i.now;
      const look = this.makeLink();
      void look.peek().then((s) => {
        this.peeking = false;
        if (!s || this.link || this.dead || !this.wasHome) return;
        this.skew = look.offset();
        this.receive(s);
        // A refresh while in bed: the server still has us there, so go straight back under the blanket.
        if (!this.looked && onBed(s.state.p[this.role].place)) this.p[this.role] = 1;
        this.looked = true;
        const them = otherRole(this.role), st = s.state;
        if (onBed(st.p[them].place) || st.ask?.by === them || onBed(st.p[this.role].place)) void this.engage();
      }).catch(() => { this.peeking = false; });
      return;
    }
    const s = this.state;
    if (!s || this.walk || this.busy || this.first.length) return;
    const them = otherRole(this.role);
    const idle = !onBed(this.myPlace) && !(this.partnerReady && onBed(s.p[them].place)) && !s.ask && !s.act && !(s.tray && this.serverNow() - s.tray.at < 4000);
    if (idle && !nearBed(i.me) && this.p.host === 0 && this.p.guest === 0) this.disengage();
  }
}
