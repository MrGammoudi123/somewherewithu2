/** Local graphics preference. No transport or simulation settings are changed. */
export const LITE_KEY = "m010:lite";
export type Quality = "Low" | "Balanced" | "High";
export function qualityFor(value: string | null, constrained: boolean): Quality {
  if (constrained || value === "1") return "Low";
  return value === "High" ? "High" : "Balanced";
}
let chosen: string | null | undefined;
let reduced: MediaQueryList | undefined;
let saving = false;
export function graphics(): Quality {
  if (typeof window === "undefined") return "Balanced";
  if (chosen === undefined) {
    try { chosen = localStorage.getItem(LITE_KEY); } catch { chosen = null; }
    reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const nav = navigator as Navigator & { connection?: { saveData?: boolean }; getBattery?: () => Promise<EventTarget & { charging: boolean; level: number }> };
    nav.getBattery?.().then(battery => {
      const check = () => { saving = !battery.charging && battery.level <= 0.2; };
      check();
      battery.addEventListener("levelchange", check);
      battery.addEventListener("chargingchange", check);
    }).catch(() => {});
  }
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return qualityFor(chosen, !!reduced?.matches || saving || !!connection?.saveData);
}
export function selectQuality(q: Quality) {
  graphics();
  chosen = q === "Low" ? "1" : q;
  try { localStorage.setItem(LITE_KEY, chosen); } catch { /* session only */ }
  return graphics();
}
export const readLite = () => graphics() === "Low";
