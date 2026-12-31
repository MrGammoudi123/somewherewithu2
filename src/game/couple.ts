/** Pure helpers shared by both clients: walking hand in hand, and the shooting stars. */
import type { Dir } from "./bridge";
import { blocked, type Point } from "./rooms";

export const LINK_GAP = 11;
/** One behind the other: a little more air, so the follower never walks into the leader's hair. */
const TRAIL_GAP = 13;

/**
 * Where the follower walks relative to the leader: beside when going up/down, trailing when going
 * sideways. `side` keeps them on the side where they already are, so a turn does not make them cross.
 */
export function linkTarget(leader: Point, dir: Dir, side: 1 | -1 = 1): Point {
  const back = dir === "right" ? -1 : dir === "left" ? 1 : 0;
  const options: Point[] = back
    ? [{ x: back * TRAIL_GAP, y: 0 }, { x: back * LINK_GAP, y: 0 }, { x: 0, y: 7 }, { x: 0, y: -7 }, { x: -back * LINK_GAP, y: 0 }]
    : [{ x: side * LINK_GAP, y: 0 }, { x: -side * LINK_GAP, y: 0 }, { x: 0, y: 7 }, { x: 0, y: -7 }];
  return options.find((o) => !blocked({ x: leader.x + o.x, y: leader.y + o.y })) ?? { x: 0, y: 0 };
}

/** Shooting stars come from the server clock: both players look up at the same one. */
export const STAR_EVERY = 13_000, STAR_MS = 1100;
export function shootingStar(now: number) {
  const id = Math.floor(now / STAR_EVERY), t = now - id * STAR_EVERY;
  return { id, k: t < STAR_MS ? t / STAR_MS : -1, recent: t < 5000 };
}
