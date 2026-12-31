/** How a bedroom screen talks to the world: the real server, or a synthetic one for previews. */
import type { Appearance } from "@/db/schema";
import { apply, emptyBedroom, KINDS, tick, type ActKind, type BedroomState, type Command, type Refusal, type Role } from "./state";

export type Look = { name: string; appearance: Appearance };
export type Reply = { role: Role; state: Omit<BedroomState, "ops">; now: number; error?: Refusal; people?: Record<Role, Look> };
export type Snapshot = Reply & { people: Record<Role, Look>; offline: boolean };
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type Press = DistributiveOmit<Command, "op">;

export interface BedroomLink {
  /** Called with every fresh state. Joins the room. Returns how to leave again. */
  open(listener: (s: Snapshot) => void): () => void;
  send(press: Press): Promise<Refusal | undefined>;
  /** One light read, without joining and without writing anything. */
  peek(): Promise<Snapshot | null>;
  /** Server clock minus this device's clock. */
  offset(): number;
}

const opId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).slice(0, 36);

export class ServerLink implements BedroomLink {
  private listener: ((s: Snapshot) => void) | null = null;
  private people: Record<Role, Look> | null = null;
  private last: Snapshot | null = null;
  private skew = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private seq = 0;
  private applied = 0;

  /** `active`: false while the game itself has gone quiet (idle, hidden, offline), so the bedroom does too. */
  constructor(private request: (path: string, init?: RequestInit) => Promise<Response> = (p, i) => fetch(p, i), private active: () => boolean = () => true) {}

  offset() { return this.skew; }

  async peek(): Promise<Snapshot | null> {
    const t0 = Date.now();
    try {
      const res = await this.request("/api/m010/bedroom", { cache: "no-store" });
      if (!res.ok) return null;
      const reply = (await res.json()) as Reply;
      this.skew = reply.now - (t0 + Date.now()) / 2;
      if (reply.people) this.people = reply.people;
      return this.people ? { ...reply, people: this.people, offline: false } : null;
    } catch {
      return null;
    }
  }

  private async post(press: Press, keepalive = false): Promise<Refusal | undefined> {
    const seq = ++this.seq, t0 = Date.now();
    const body = JSON.stringify({ ...press, op: opId() });
    const call = () => this.request("/api/m010/bedroom", { method: "POST", headers: { "content-type": "application/json" }, body, cache: "no-store", keepalive });
    let res: Response;
    try {
      // The same command id on the retry: the server applies it once.
      res = await call().catch(() => new Promise((r) => setTimeout(r, 700)).then(call));
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      if (this.last) this.listener?.({ ...this.last, offline: true });
      return undefined;
    }
    const reply = (await res.json()) as Reply;
    // An older answer arriving late never overwrites a newer one.
    if (seq < this.applied) return reply.error;
    this.applied = seq;
    this.skew = reply.now - (t0 + Date.now()) / 2;
    if (reply.people) this.people = reply.people;
    if (this.people) {
      this.last = { ...reply, people: this.people, offline: false };
      this.listener?.(this.last);
    }
    return reply.error;
  }

  private loop = () => {
    clearTimeout(this.timer);
    if (!this.listener) return;
    const s = this.last?.state;
    const other: Role = this.last?.role === "host" ? "guest" : "host";
    // Quick while something can happen between them; slow when alone or when both are asleep.
    const lively = !!s && (!!s.ask || !!s.act || (s.p[other].place !== "out" && !(s.p.host.asleep && s.p.guest.asleep)));
    this.timer = setTimeout(async () => {
      if (document.visibilityState === "visible" && this.active()) {
        const err = await this.post({ type: "ping" });
        // (not after Leave: a late ping must never walk somebody back in)
        if (err === "not-here" && this.listener) await this.post({ type: "join" });
      }
      this.loop();
    }, lively ? 1300 : 3500);
  };

  open(listener: (s: Snapshot) => void) {
    this.listener = listener;
    const back = () => { if (document.visibilityState === "visible") void this.post({ type: "join" }).then(this.loop); };
    document.addEventListener("visibilitychange", back);
    // Nothing is sent when the page unloads: a refresh comes straight back to the same moment,
    // and a tab that really closed is released by the server after a few silent seconds.
    void this.post({ type: "join" }).then(this.loop);
    return () => {
      document.removeEventListener("visibilitychange", back);
      this.listener = null;
      clearTimeout(this.timer);
      void this.post({ type: "leave" }, true);
    };
  }

  async send(press: Press) {
    const err = await this.post(press);
    this.loop();
    return err;
  }
}

export const DEMO_PEOPLE: Record<Role, Look> = {
  host: { name: "Iheb", appearance: { skin: "#f0c39a", hair: "#3b2a2a", hairStyle: "short", outfit: "#4f7cd9" } },
  guest: { name: "Maram", appearance: { skin: "#f4cfb0", hair: "#5a2e2e", hairStyle: "long", outfit: "#e0709a" } },
};

/** One in-page world running the very same rules as the server. Nothing leaves the browser. */
export class DemoBedroom {
  state = emptyBedroom();
  people: Record<Role, Look> = DEMO_PEOPLE;
  private listeners = new Map<Role, (s: Snapshot) => void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private bot: Role | null = null;
  private botAt = 0;
  /** Preview only: a role whose connection is cut until this time. */
  private cut: Partial<Record<Role, number>> = {};

  drop(role: Role, ms: number) { this.cut[role] = Date.now() + ms; }
  private isCut(role: Role) { return Date.now() < (this.cut[role] ?? 0); }
  private view(role: Role): Snapshot {
    const { ops: _ops, ...state } = this.state;
    void _ops;
    return { role, state, now: Date.now(), people: this.people, offline: false };
  }

  private emit() {
    for (const [role, l] of this.listeners) if (!this.isCut(role)) l(this.view(role));
  }

  run(role: Role, press: Press): Refusal | undefined {
    if (this.isCut(role)) return undefined;
    const out = apply(this.state, role, { ...press, op: opId() } as Command, Date.now());
    this.state = out.state;
    if (out.changed) this.emit();
    return out.error;
  }

  private beat() {
    const now = Date.now();
    const out = tick(this.state, now);
    this.state = out.state;
    if (out.changed) this.emit();
    for (const [role, l] of this.listeners) {
      if (this.isCut(role)) { l({ ...this.view(role), offline: true }); continue; }
      // Like the real link: after being released, walk back in beside the bed.
      if (this.run(role, { type: "ping" }) === "not-here") this.run(role, { type: "join" });
    }
    const bot = this.bot;
    if (!bot || this.listeners.has(bot)) return;
    if (this.state.p[bot].place === "out") this.run(bot, { type: "join" });
    else this.run(bot, { type: "ping" });
    const me: Role = bot === "host" ? "guest" : "host";
    const ask = this.state.ask;
    if (ask && ask.by === me) {
      if (!this.botAt) this.botAt = now + 1400;
      else if (now >= this.botAt) { this.botAt = 0; this.run(bot, { type: "accept", id: ask.id }); }
    } else this.botAt = 0;
  }

  /** The preview's simulated partner can also be the one who asks. */
  botAsks(kind: ActKind = "cuddle") {
    if (!this.bot || !KINDS.includes(kind)) return;
    if (kind === "breakfast") {
      if (!this.state.tray) this.run(this.bot, { type: "brew", item: "breakfast" });
      setTimeout(() => this.bot && this.run(this.bot, { type: "ask", kind }), 4300);
    } else this.run(this.bot, { type: "ask", kind });
  }

  link(role: Role, withBot: boolean): BedroomLink {
    return {
      offset: () => 0,
      send: async (press) => this.run(role, press),
      peek: async () => {
        if (this.isCut(role)) return null;
        const out = tick(this.state, Date.now());
        this.state = out.state;
        return this.view(role);
      },
      open: (listener) => {
        this.listeners.set(role, listener);
        this.bot = withBot ? (role === "host" ? "guest" : "host") : null;
        this.run(role, { type: "join" });
        if (this.bot) {
          const bot = this.bot;
          this.run(bot, { type: "join" });
          this.run(bot, { type: "lie" });
        }
        this.emit();
        this.timer ??= setInterval(() => this.beat(), 300);
        return () => {
          this.listeners.delete(role);
          this.run(role, { type: "leave" });
          if (!this.listeners.size) { clearInterval(this.timer); this.timer = undefined; }
        };
      },
    };
  }
}
