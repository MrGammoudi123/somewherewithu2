/** Calendar dates, not 30-day approximations or device-local time. */
const DAY = 86_400_000;
const tunis = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit",
});
export function validRelationshipDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value && Number(value.slice(0, 4)) >= 1900 ? value : null;
}
export function tunisDate(epoch: number): string {
  const parts = tunis.formatToParts(epoch);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return [part("year"), part("month"), part("day")].join("-");
}
const midnight = (date: string) => Date.parse(date + "T00:00:00Z");
export type RelationshipDuration = { years: number; months: number; days: number; totalDays: number };

export function relationshipDuration(start: string, now: number): RelationshipDuration | null {
  if (!validRelationshipDate(start) || !Number.isFinite(now)) return null;
  const today = tunisDate(now);
  if (today < start) return null;
  const [y, m, d] = start.split("-").map(Number);
  const [ty, tm] = today.split("-").map(Number);
  // A month's anniversary of the 29th–31st is its last day when needed.
  const anniversary = (months: number) => {
    const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
    return Date.UTC(y, m - 1 + months, Math.min(d, last));
  };
  let months = (ty - y) * 12 + tm - m;
  if (anniversary(months) > midnight(today)) months--;
  return {
    years: Math.floor(months / 12), months: months % 12,
    days: (midnight(today) - anniversary(months)) / DAY,
    totalDays: (midnight(today) - midnight(start)) / DAY,
  };
}
