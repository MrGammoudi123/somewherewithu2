/** Shared between the React controls, the network client and the Phaser scene. */
import type { Role } from "@/lib/activities";
import type { Duet, ReactionCommand, ReactionView } from "@/lib/reactions";

export type Sent = { ok: boolean; error?: string; code?: string };

export class ReactionLink {
  view: ReactionView | null = null;
  /** A reaction this player has walked out of: it ends here at once, before the server confirms. */
  private left = 0;
  /** Hand in hand, this player has just started to lead; the server is about to confirm. */
  private claimed: { id: number; rev: number } | null = null;
  private listeners = new Set<() => void>();
  /** Registered by the network client. */
  send: (cmd: ReactionCommand) => Promise<Sent> = async () => ({ ok: false });

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getView = () => this.view;
  private tell() { for (const fn of [...this.listeners]) fn(); }

  /** Keeps the newest state, whatever order replies arrive in. */
  apply(next: ReactionView): boolean {
    const cur = this.view;
    if (cur && (cur.id === next.id ? next.rev <= cur.rev : !next.id)) return false;
    this.view = next;
    if (this.claimed && next.rev > this.claimed.rev) this.claimed = null;
    this.tell();
    return true;
  }

  /** The running reaction, unless this player already left it. */
  get duet(): Duet | null {
    const d = this.view?.duet ?? null;
    return d && d.id !== this.left ? d : null;
  }
  leads(d: Duet, me: Role) {
    return this.claimed?.id === d.id || d.lead === me;
  }

  /** Lets go right now. The partner is released as soon as the server hears about it. */
  leave() {
    const d = this.duet;
    if (!d) return;
    this.left = d.id;
    this.view = { ...this.view! }; // a new object, so React notices
    this.tell();
    void this.send({ type: "stop", id: d.id });
  }
  takeLead() {
    const d = this.duet;
    if (!d || this.claimed?.id === d.id) return;
    this.claimed = { id: d.id, rev: this.view!.rev };
    void this.send({ type: "lead", id: d.id }).then((r) => { if (!r.ok) this.claimed = null; });
  }
}
