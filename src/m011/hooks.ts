"use client";
import { useCallback, useEffect, useState } from "react";
import { gameRequest } from "@/lib/game-request";
import type { MidnightState } from "@/lib/midnight";
import type { NetClient } from "@/game/net";
import type { CustomerState } from "@/lib/bookshop";
import { Confirmer, SLOW_AFTER_MS } from "./confirm";
import { atCounter } from "./register";

/** The component's only way to ask /api/world/midnight: single flight, bounded, cancelled on unmount. */
export function useMidnightConfirm(accept: (s: MidnightState) => void, confirmed: () => boolean) {
  const [confirmer] = useState(() => new Confirmer({
    async request(signal) {
      const r = await gameRequest("/api/world/midnight", { cache: "no-store", signal });
      return { status: r.status, state: r.ok ? ((await r.json()) as MidnightState) : undefined };
    },
    accept: (s) => accept(s),
    now: () => performance.now(),
    hidden: () => document.hidden,
  }));
  useEffect(() => {
    confirmer.revive();
    const back = () => { if (!confirmed()) confirmer.reconcile(); };
    window.addEventListener("online", back);
    window.addEventListener("pageshow", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener("online", back);
      window.removeEventListener("pageshow", back);
      document.removeEventListener("visibilitychange", back);
      confirmer.dispose();
    };
  }, [confirmer, confirmed]);
  const urge = useCallback((on: boolean) => confirmer.urge(on), [confirmer]);
  const retry = useCallback(() => confirmer.reconcile(true), [confirmer]);
  return { check: confirmer.check, urge, retry };
}

/** True once zero has been on screen for a few seconds without an answer. */
export function useSlowConfirm(pending: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => { clearTimeout(t); setSlow(false); };
  }, [pending]);
  return pending && slow;
}

const seenKey = (event: string) => "swy:m011:celebration:" + event;
const readSeen = (event: string) => { try { return localStorage.getItem(seenKey(event)) === "1"; } catch { return false; } };

/** Offers the replay once to somebody who was elsewhere. Remembered per screen, never on the server. */
export function useLateInvite(event: string, watching: boolean, eligible: boolean): [boolean, () => void] {
  const [dismissed, setDismissed] = useState("");
  const dismiss = useCallback(() => {
    setDismissed(event);
    try { localStorage.setItem(seenKey(event), "1"); } catch { /* private mode: remembered until reload */ }
  }, [event]);
  useEffect(() => {
    if (watching && event) { try { localStorage.setItem(seenKey(event), "1"); } catch { /* optional */ } }
  }, [watching, event]);
  // `watching` keeps the offer away after this visit's show, even without storage.
  const [watched, setWatched] = useState("");
  if (watching && watched !== event) setWatched(event);
  return [eligible && !watching && watched !== event && dismissed !== event && !readSeen(event), dismiss];
}

/** Coins on the tray belong to one customer. A new customer starts with an empty tray. */
export function useTender(customerId: string | undefined): [number, (next: number | ((v: number) => number)) => void] {
  const id = customerId ?? "";
  const [tender, setTender] = useState({ id, value: 0 });
  if (tender.id !== id) setTender({ id, value: 0 });
  const set = useCallback((next: number | ((v: number) => number)) => {
    setTender((t) => {
      const current = t.id === id ? t.value : 0;
      return { id, value: typeof next === "function" ? next(current) : next };
    });
  }, [id]);
  return [tender.id === id ? tender.value : 0, set];
}

/** Re-renders until the customer has reached the counter, on the same clock that draws them. */
export function useArrived(net: React.RefObject<NetClient | null>, customer: CustomerState | undefined): boolean {
  const [ready, setReady] = useState("");
  const key = customer ? customer.id + ":" + (customer.path[customer.path.length - 1]?.at ?? customer.phaseAt) : "";
  useEffect(() => {
    if (!customer) return;
    const look = () => { if (net.current && atCounter(customer, net.current.serverNow())) { setReady(key); return true; } return false; };
    const t = setInterval(() => { if (look()) clearInterval(t); }, 100);
    return () => clearInterval(t);
  }, [net, customer, key]);
  return !!customer && ready === key;
}

/** A text field that follows the saved value until somebody types in it. */
export function useDraft(saved: string) {
  const [draft, setDraft] = useState({ text: saved, seen: saved, dirty: false });
  if (!draft.dirty && draft.seen !== saved) setDraft({ text: saved, seen: saved, dirty: false });
  const type = useCallback((text: string) => setDraft((d) => ({ ...d, text, dirty: true })), []);
  const sent = useCallback((text: string) => setDraft((d) => ({ ...d, dirty: d.text !== text })), []);
  return { text: draft.text, dirty: draft.dirty, type, sent };
}

/** Loading, loaded or failed. A failed reload keeps what was already on screen. */
export function useLoaded<T>(load: () => Promise<T | null>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(() => {
    setFailed(false);
    return load().then((d) => { if (d) setData(d); else setFailed(true); return d; });
  }, [load]);
  useEffect(() => { void load().then((d) => { if (d) setData(d); else setFailed(true); }); }, [load]);
  return { data, failed, reload };
}
