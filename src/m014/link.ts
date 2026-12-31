"use client";
/** The browser's copy of the M014 view. Read on demand (entering, acting, returning); no steady polling. */
import { gameRequest } from "@/lib/game-request";
import type { Cmd, Words } from "./state";
import type { View } from "./view";

type Store = { view: View | null; listeners: Set<() => void> };
const stores = new WeakMap<object, Store>();
const store = (owner: object) => {
  let s = stores.get(owner);
  if (!s) stores.set(owner, (s = { view: null, listeners: new Set() }));
  return s;
};
function accept(owner: object, next: View | null) {
  const s = store(owner);
  // A slow, older answer never rewinds what is already on screen.
  if (!next || typeof next.serverNow !== "number" || (s.view && next.serverNow < s.view.serverNow && next.eventAt === s.view.eventAt)) return;
  s.view = next;
  for (const l of s.listeners) l();
}

export const m014 = {
  get: (owner: object) => store(owner).view,
  subscribe: (owner: object) => (l: () => void) => { const s = store(owner); s.listeners.add(l); return () => { s.listeners.delete(l); }; },
  async load(owner: object) {
    try {
      const r = await gameRequest("/api/world/m014", { cache: "no-store" });
      if (r.ok) accept(owner, (await r.json()) as View);
      return r.ok;
    } catch { return false; }
  },
  /** Commands are idempotent on the server, so one retry after a lost reply is safe. */
  async send(owner: object, cmd: Cmd | { type: "words"; words: Words }): Promise<{ ok: boolean; code?: string }> {
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await gameRequest("/api/world/m014", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cmd) });
        if (r.status >= 500 && attempt === 0) continue;
        const d = await r.json().catch(() => ({}));
        if (r.ok) accept(owner, d as View);
        return { ok: r.ok, code: (d as { code?: string }).code };
      } catch {
        if (attempt === 0) { await new Promise((done) => setTimeout(done, 700)); continue; }
        return { ok: false, code: "offline" };
      }
    }
  },
};

/** What is near the player right now, and requests from the scene to the interface. */
export type Near = { kind: "flower" | "gift" | "summit" | "boat" | "teddy"; id: string } | null;
export const scene014: { near: WeakMap<object, Near>; opened: WeakMap<object, { id: string; at: number }> } = { near: new WeakMap(), opened: new WeakMap() };
/** While a sheet is open the avatar stands still. */
export const hold = (bridge: { uiOpen: boolean }, on: boolean) => { bridge.uiOpen = on; };
/** The camera frame gift (read by the photo composer). */
export const frame014 = { on: false };
