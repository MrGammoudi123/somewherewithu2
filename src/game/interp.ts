/**
 * Draws the other player a short moment in the past, moving evenly between the positions that
 * actually arrived. It never predicts, so it cannot walk anyone into a wall.
 */
export type Sample = { t: number; x: number; y: number };

export class Trail {
  private s: Sample[] = [];
  private gaps = 250;

  clear() { this.s = []; }

  push(x: number, y: number, t: number) {
    const last = this.s[this.s.length - 1];
    if (last) {
      const gap = t - last.t;
      // Standing still between far-apart updates: the walk began recently, not a whole idle gap ago.
      if (gap > 700 && (last.x !== x || last.y !== y)) this.s.push({ t: t - this.delay, x: last.x, y: last.y });
      else if (gap < 700) this.gaps += (gap - this.gaps) * 0.2;
    }
    this.s.push({ t, x, y });
    if (this.s.length > 8) this.s.splice(0, this.s.length - 8);
  }

  /** A little more than one update interval, so there is normally a next point to walk towards. */
  get delay() { return Math.min(450, Math.max(120, this.gaps * 1.15)); }

  at(now: number): { x: number; y: number; moving: boolean } | null {
    const s = this.s;
    if (!s.length) return null;
    const t = now - this.delay;
    if (t <= s[0].t) return { x: s[0].x, y: s[0].y, moving: false };
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i];
      if (t > b.t) continue;
      const k = (t - a.t) / Math.max(1, b.t - a.t);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, moving: a.x !== b.x || a.y !== b.y };
    }
    const end = s[s.length - 1];
    return { x: end.x, y: end.y, moving: false };
  }
}
