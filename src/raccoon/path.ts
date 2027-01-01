import { LAYOUT } from '../config';

interface Spot { x: number; z: number }

/** Where the fabric stops a critter on the ground (see the keep-out in ai.ts). */
export const TENT_KEEP_OUT = LAYOUT.tentHalf + 0.18;
const WALL = TENT_KEEP_OUT - 0.02;
const C = TENT_KEEP_OUT + 0.35;
const CORNERS: Spot[] = [{ x: C, z: C }, { x: C, z: -C }, { x: -C, z: -C }, { x: -C, z: C }];

const inTent = (p: Spot) => Math.abs(p.x) < WALL && Math.abs(p.z) < WALL;
const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** Does the straight line a→b run through the tent? */
function crossesTent(a: Spot, b: Spot): boolean {
  let t0 = 0, t1 = 1;
  for (const k of ['x', 'z'] as const) {
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-9) { if (Math.abs(a[k]) >= WALL) return false; continue; }
    const u = (-WALL - a[k]) / d, v = (WALL - a[k]) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}

/** The next place to walk to on the way to dest: dest itself, or the tent corner to round first. */
export function aroundTent(from: Spot, dest: Spot): Spot {
  if (inTent(from) || inTent(dest) || !crossesTent(from, dest)) return dest;
  const onward = (c: Spot) => (crossesTent(c, dest)
    ? Math.min(...CORNERS.filter((n) => n !== c && !crossesTent(c, n)).map((n) => dist(c, n) + dist(n, dest)))
    : dist(c, dest));
  let best = dest, bestCost = Infinity;
  for (const c of CORNERS) {
    const leg = dist(from, c);
    if (leg < 0.3 || crossesTent(from, c)) continue;
    const cost = leg + onward(c);
    if (cost < bestCost) { bestCost = cost; best = c; }
  }
  return best;
}
