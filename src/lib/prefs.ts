"use client";
import { useSyncExternalStore } from "react";

/** Comfort choices, kept on this device only. */
export type Prefs = { largeText: boolean; calm: boolean; leftHanded: boolean };
const KEY = "swy_prefs";
const DEFAULTS: Prefs = { largeText: false, calm: false, leftHanded: false };
let current: Prefs | null = null;
const listeners = new Set<() => void>();

export function parsePrefs(raw: string | null, reducedMotion = false): Prefs {
  const base = { ...DEFAULTS, calm: reducedMotion };
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Prefs> | null;
    if (!v || typeof v !== "object") return base;
    return { largeText: !!v.largeText, calm: typeof v.calm === "boolean" ? v.calm : base.calm, leftHanded: !!v.leftHanded };
  } catch { return base; }
}
function apply(p: Prefs) {
  const c = document.documentElement.classList;
  c.toggle("text-large", p.largeText);
  c.toggle("calm", p.calm);
  c.toggle("left-handed", p.leftHanded);
}
export function getPrefs(): Prefs {
  if (typeof window === "undefined") return DEFAULTS;
  if (!current) {
    let raw: string | null = null;
    try { raw = localStorage.getItem(KEY); } catch { /* private mode */ }
    current = parsePrefs(raw, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    apply(current);
  }
  return current;
}
export function setPrefs(patch: Partial<Prefs>) {
  current = { ...getPrefs(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
  apply(current);
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const usePrefs = () => useSyncExternalStore(subscribe, getPrefs, () => DEFAULTS);
