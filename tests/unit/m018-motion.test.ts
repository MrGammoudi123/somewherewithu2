import { expect, it } from "vitest";
import { gripOffset, share } from "@/m018/shelter";
import { clearStep, route } from "@/m018/trail";
import { nearestFree } from "@/game/rooms";
it("holds a shared canopy across threshold jitter", () => {
  let state = false;
  expect([26, 22, 23, 25, 29, 31, 27, 21].map((d) => (state = share(d, state)))).toEqual([
    false,
    true,
    true,
    true,
    true,
    false,
    false,
    true,
  ]);
});
it("routes the cat around the fountain and to shelter", () => {
  let p = nearestFree({ x: 430, y: 352 });
  for (const [x, y] of [
    [194, 373],
    [386, 460],
    [428, 462],
    [524, 464],
    [534, 354],
    [480, 340],
    [430, 352],
  ]) {
    const goal = nearestFree({ x, y });
    for (const next of route(p, goal)) {
      expect(clearStep(p, next)).toBe(true);
      p = next;
    }
    expect([p.x, p.y]).toEqual([goal.x, goal.y]);
  }
});

it("keeps the shared handle between facing players on either side", () => {
  for (const side of [-1, 1]) {
    const dir = side < 0 ? "left" : "right";
    for (const pose of ["idle0", "idle1", "blink", "walk1", "sit0"]) {
      const frame = dir + "-" + pose;
      for (let gap = 14; gap < 30; gap++) {
        const reach = side * gripOffset(frame, gap * side, true, -side);
        expect(reach).toBeGreaterThanOrEqual(7);
        expect(reach).toBeLessThanOrEqual(Math.min(gap - 7, 10));
      }
      expect(gripOffset(frame, -19 * side, true, -side)).toBe(8 * side);
      expect(gripOffset(frame, 45 * side, false, -side)).toBe(8 * side);
    }
  }
});
