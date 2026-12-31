"use client";
/** The client's copy of the M018 document, fed by the ordinary sync. No polling of its own. */
import { gameRequest } from "@/lib/game-request";
import type { Cmd, ErrorCode, State } from "./state";

type Store = { state: State | null; listeners: Set<() => void> };
const stores = new WeakMap<object, Store>();
const store = (owner: object) => {
  let s = stores.get(owner);
  if (!s) stores.set(owner, (s = { state: null, listeners: new Set() }));
  return s;
};

export const m018 = {
  get: (owner: object) => store(owner).state,
  rev: (owner: object) => store(owner).state?.rev ?? -1,
  /** An older answer that arrives late is ignored. */
  apply(owner: object, next: State | undefined) {
    const s = store(owner);
    if (!next || (s.state && next.rev <= s.state.rev)) return;
    s.state = next;
    for (const l of s.listeners) l();
  },
  subscribe(owner: object, l: () => void) {
    const s = store(owner);
    s.listeners.add(l);
    return () => { s.listeners.delete(l); };
  },
};

type Command = Cmd extends infer C ? (C extends Cmd ? Omit<C, "id"> : never) : never;
export type Reply = { ok: boolean; event?: string; code?: ErrorCode | "offline" };

/** A dropped reply is retried once with the same id; the server applies each id once. */
export async function send(owner: object, cmd: Command): Promise<Reply> {
  const body = JSON.stringify({ ...cmd, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}` });
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await gameRequest("/api/world/m018", { method: "POST", headers: { "content-type": "application/json" }, body });
      const d = (await r.json()) as { ok?: boolean; event?: string; code?: ErrorCode; state?: State };
      m018.apply(owner, d.state);
      return { ok: r.ok && !!d.ok, event: d.event, code: d.code };
    } catch {
      if (attempt >= 1) return { ok: false, code: "offline" };
      await new Promise((done) => setTimeout(done, 700));
    }
  }
}
