/** A small grid search for the guide butterfly, over the same solid map the players walk on. Pure. */
export type P = { x: number; y: number };

export function findPath(solid: boolean[][], tile: number, from: P, to: P): P[] {
  const h = solid.length, w = solid[0].length;
  const cell = (p: P) => ({ x: Math.max(0, Math.min(w - 1, Math.floor(p.x / tile))), y: Math.max(0, Math.min(h - 1, Math.floor(p.y / tile))) });
  const a = cell(from), b = cell(to), id = (x: number, y: number) => y * w + x;
  const prev = new Int32Array(w * h).fill(-1), queue = [id(a.x, a.y)];
  prev[queue[0]] = queue[0];
  // The goal may sit on something solid (a boat, a bench): the closest reachable cell then wins.
  let best = queue[0], bestD = Infinity;
  for (let head = 0; head < queue.length; head++) {
    const n = queue[head], x = n % w, y = (n / w) | 0, d = Math.hypot(x - b.x, y - b.y);
    if (d < bestD) { bestD = d; best = n; if (d === 0) break; }
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || solid[ny][nx] || prev[id(nx, ny)] >= 0) continue;
      prev[id(nx, ny)] = n; queue.push(id(nx, ny));
    }
  }
  const out: P[] = [];
  for (let n = best; ; n = prev[n]) {
    out.push({ x: (n % w) * tile + tile / 2, y: ((n / w) | 0) * tile + tile / 2 });
    if (n === prev[n]) break;
  }
  return out.reverse();
}

/** The point `ahead` pixels further along the path than the spot closest to `at`. */
export function ahead(path: P[], at: P, dist: number): P {
  if (!path.length) return at;
  let i = 0, best = Infinity;
  path.forEach((p, k) => { const d = Math.hypot(p.x - at.x, p.y - at.y); if (d < best) { best = d; i = k; } });
  let left = dist;
  for (; i < path.length - 1; i++) {
    const seg = Math.hypot(path[i + 1].x - path[i].x, path[i + 1].y - path[i].y);
    if (seg >= left) return { x: path[i].x + ((path[i + 1].x - path[i].x) * left) / seg, y: path[i].y + ((path[i + 1].y - path[i].y) * left) / seg };
    left -= seg;
  }
  return path[path.length - 1];
}
