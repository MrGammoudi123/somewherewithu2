/** Shared mutable bridge between React bookshop controls, NetClient, and Phaser WorldScene. */
import type { BookshopView } from "@/lib/bookshop";

export class BookshopLink {
  view: BookshopView | null = null;
  lastEventSeq = 0;
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getView = () => this.view;

  apply(next: BookshopView): boolean {
    const cur = this.view;
    if (cur && next.rev < cur.rev) return false;
    if (cur && next.rev === cur.rev && next.eventSeq <= cur.eventSeq) return false;
    this.view = next;
    for (const fn of [...this.listeners]) fn();
    return true;
  }
}
