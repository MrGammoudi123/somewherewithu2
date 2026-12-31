/**
 * Cosmetic weather, derived only from the server clock: both screens agree without a single write,
 * and nothing here can touch unlock times. Clear skies are forced around the New Year finale.
 */
import { hash2 } from "@/game/map";
import { MIDNIGHT_AT } from "@/lib/midnight";

export type Weather = "clear" | "breeze" | "drizzle" | "rain" | "clouds" | "mist";
export const WEATHER_NAMES: Record<Weather, string> = {
  clouds: "Partly cloudy",
  clear: "Clear sky",
  breeze: "Gentle breeze",
  drizzle: "Drizzle",
  rain: "Soft rain",
  mist: "Morning mist",
};
export const SLOT_MS = 60_000;
export const FADE_MS = 45_000;
/** 1 January 2027, 00:00 Africa/Tunis. Used only to keep the finale's sky clear. */
export const FINALE_AT = MIDNIGHT_AT;
/** Do not overlay the existing celebration or its protected chapter. */
export const quietWindow = (now: number, at: number | null = FINALE_AT) => {
  if (at === null) return false;
  const t = now - at;
  // Short transition windows only. Actual active cinematics are independently
  // observed by the client, so ordinary activities remain available tonight.
  return t >= -15_000 && t < 90_000;
};

export const isWet = (k: Weather) => k === "rain" || k === "drizzle";
// One shower per 100 min. A 16 min buffer on each end guarantees 32 dry
// minutes even across the latest possible finish and earliest next start.
export const climate = { stormChance: 0.5, breeze: 0.22, mist: 0.04, clouds: 0.1 };
export function weatherOf(slot: number, at: number | null = FINALE_AT): Weather {
  const start = slot * SLOT_MS;
  if (at !== null && start < at + 7200000 && start + SLOT_MS > at - 7200000) return "clear";
  const cycle = Math.floor(slot / 100);
  const t = slot - cycle * 100 - 16 - Math.floor(hash2(cycle, 11, 1811) * 61);
  const storm = hash2(cycle, 13, 1812) < climate.stormChance;
  const length = storm ? 8 : 3 + Math.floor(hash2(cycle, 17, 1813) * 3);
  if (t >= 0 && t < length) return storm && t >= 2 && t < 6 ? "rain" : "drizzle";
  if (t >= -4 && t < length + 3) return "clouds";
  const morning = (((slot + 60) % 1440) + 1440) % 1440;
  const h = hash2(Math.floor(slot / 15), 7, 1814);
  if (morning >= 330 && morning < 540 && h < climate.mist / ((0.87 * 210) / 1440)) return "mist";
  const dry = hash2(Math.floor(slot / 15), 19, 1815);
  return dry < climate.breeze / 0.83 ? "breeze" : dry < (climate.breeze + climate.clouds - 0.07) / 0.83 ? "clouds" : "clear";
}

export function weatherAt(ms: number, at: number | null = FINALE_AT) {
  const slot = Math.floor(ms / SLOT_MS),
    t = ms - slot * SLOT_MS,
    kind = weatherOf(slot, at);
  const prev = weatherOf(slot - 1, at),
    next = weatherOf(slot + 1, at);
  // Crossfade precipitation without briefly closing umbrellas mid-shower.
  let strength = 1;
  if (prev !== kind && !(isWet(prev) && isWet(kind))) strength = Math.min(strength, t / FADE_MS);
  if (next !== kind && !(isWet(next) && isWet(kind))) strength = Math.min(strength, (SLOT_MS - t) / FADE_MS);
  let drying = 0;
  if (!isWet(kind))
    for (let age = 1; age <= 6; age++) {
      if (isWet(weatherOf(slot - age, at))) {
        drying = 1 - (age - 1 + t / SLOT_MS) / 6;
        break;
      }
    }
  const heavy =
    kind === "rain" ? Math.min(1, prev === "rain" ? 1 : t / FADE_MS, next === "rain" ? 1 : (SLOT_MS - t) / FADE_MS) : 0;
  return { kind, strength, drying, heavy };
}
