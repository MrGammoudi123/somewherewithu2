"use client";
/** The client's copy of the small M012 document, fed by the ordinary sync. No polling of its own. */
import { gameRequest } from "@/lib/game-request";
import type { Cmd, ErrorCode, Live } from "./state";

type Store = { state: Live | null; listeners: Set<() => void> };
const stores = new WeakMap<object, Store>();
const store = (owner: object) => {
  let s = stores.get(owner);
  if (!s) stores.set(owner, (s = { state: null, listeners: new Set() }));
  return s;
};

export const m012 = {
  get: (owner: object) => store(owner).state,
  rev: (owner: object) => store(owner).state?.rev ?? -1,
  /** An older answer that arrives late is ignored. */
  apply(owner: object, next: Live | undefined) {
    const s = store(owner);
    if (!next || (s.state && next.rev <= s.state.rev)) return;
    s.state = next;
    for (const l of s.listeners) l();
  },
  subscribe(owner: object) {
    return (l: () => void) => { const s = store(owner); s.listeners.add(l); return () => { s.listeners.delete(l); }; };
  },
};

export type Reply = { ok: boolean; event?: string; code?: ErrorCode | "offline"; awayMs?: number | null };

/** A dropped reply is retried once with the same body; the server applies each id once. */
export async function send(owner: object, cmd: Cmd & { note?: string }): Promise<Reply> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await gameRequest("/api/world/m012", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cmd) });
      if (r.status >= 500 && attempt === 0) continue;
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; event?: string; code?: ErrorCode; state?: Live; awayMs?: number | null };
      m012.apply(owner, d.state);
      return { ok: r.ok, event: d.event, code: d.code, awayMs: d.awayMs };
    } catch {
      if (attempt === 0) { await new Promise((r) => setTimeout(r, 700)); continue; }
      return { ok: false, code: "offline" };
    }
  }
}

export async function getJson<T>(path: string): Promise<T | null> {
  try {
    const r = await gameRequest(path, { cache: "no-store" });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
