import { it, expect } from "vitest";
import { weatherAt, isWet, FINALE_AT } from "@/m018/weather";

it("reconstructs a month from the same server time after reconnect", () => {
  const counts: Record<string, number> = {},
    periods: number[] = [],
    gaps: number[] = [],
    rain: number[] = [];
  let wet = 0,
    dry = 0,
    heavy = 0,
    disagreements = 0;
  const minutes = 30 * 1440,
    start = Date.UTC(2027, 0, 4);
  const client = Array.from({ length: minutes }, (_, i) => weatherAt(start + i * 60000).kind);
  for (let i = 0; i < minutes; i++) {
    const k = client[i];
    if (weatherAt(start + (minutes - 1 - i) * 60000 + 59999).kind !== client[minutes - 1 - i]) disagreements++;
    counts[k] = (counts[k] ?? 0) + 1;
    if (isWet(k)) {
      if (dry && periods.length) gaps.push(dry);
      dry = 0;
      wet++;
    } else {
      if (wet) periods.push(wet);
      wet = 0;
      dry++;
    }
    if (k === "rain") heavy++;
    else if (heavy) {
      rain.push(heavy);
      heavy = 0;
    }
  }
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(
    JSON.stringify({
      counts,
      wetPercent: (100 * (counts.rain + counts.drizzle)) / minutes,
      longest: Math.max(...periods),
      minGap: Math.min(...gaps),
      meanWet: mean(periods),
      meanRain: mean(rain),
      disagreements,
    }),
  );
  expect(disagreements).toBe(0);
  expect(Math.max(...periods)).toBeLessThanOrEqual(8);
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(30);
  expect(mean(rain)).toBeGreaterThanOrEqual(3);
  expect((counts.rain + counts.drizzle) / minutes).toBeCloseTo(0.06, 2);
  for (let i = -120; i < 120; i++) expect(weatherAt(FINALE_AT + i * 60000).kind).toBe("clear");
});
