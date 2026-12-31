import { walkPath } from "@/game/reaction-plan";
import { blocked, nearestFree, type Point } from "@/game/rooms";

// Only plan on goal changes. Bound the search and check every segment against
// the same collision map used by walking players.
export function clearStep(a: Point, b: Point) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
  for (let i = 1; i <= n; i++) if (blocked({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false;
  return true;
}
export function route(from: Point, to: Point) {
  const end = nearestFree(to);
  if (clearStep(from, end)) return [end];
  return walkPath(from, end)?.slice(1) ?? [];
}
