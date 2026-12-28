import { distance } from '../geo/sphere.ts';
import type { Place } from '../geo/sphere.ts';
import type { Terrain } from '../geo/terrain.ts';
import { sight, surelyBlocked } from '../physics/sight.ts';
import type { Night } from '../physics/sight.ts';

export interface Peak extends Place {
  readonly height: number;
}

/** Every summit that is the highest ground for `apart` metres around: the places worth building on. */
export function peaks(terrain: Terrain, apart = 6000, least = 200): Peak[] {
  const { west, north, cell, width, height } = terrain.meta;
  const d = terrain.data;
  const perCell = cell * 111_195;
  // The winner of each block is the only cell in it that can be a peak, which spares most of the search.
  const block = Math.max(2, Math.floor(apart / perCell / 2));
  const out: Peak[] = [];
  for (let by = 0; by < height; by += block) {
    for (let bx = 0; bx < width; bx += block) {
      let best = least - 1;
      let [px, py] = [-1, -1];
      for (let y = by; y < Math.min(height, by + block); y++) {
        for (let x = bx; x < Math.min(width, bx + block); x++) {
          const h = d[y * width + x] as number;
          if (h > best) [best, px, py] = [h, x, y];
        }
      }
      if (px < 1 || py < 1 || px > width - 2 || py > height - 2) continue;
      const p = { lat: north - (py + 0.5) * cell, lon: west + (px + 0.5) * cell };
      const top = terrain.highestNear(p, apart);
      if (Math.abs(top.lat - p.lat) < cell / 2 && Math.abs(top.lon - p.lon) < cell / 2) out.push({ ...p, height: best });
    }
  }
  return out;
}

export interface Route {
  readonly stops: readonly Peak[];
  /** Light on the darkest leg, lux. */
  readonly weakest: number;
}

/**
 * The fewest fires that carry the news from start to end tonight. Among the
 * chains with that many, the one whose darkest leg is brightest.
 */
export function fewestFires(terrain: Terrain, start: Peak, end: Peak, night: Night, candidates: readonly Peak[]): Route | null {
  const nodes = [start, ...candidates.filter((p) => distance(p, start) > 1500 && distance(p, end) > 1500), end];
  const goal = nodes.length - 1;
  const best = new Float64Array(nodes.length).fill(-1);
  const from = new Int32Array(nodes.length).fill(-1);
  best[0] = Infinity;
  let settled = new Uint8Array(nodes.length);
  settled[0] = 1;
  let ring = [0];
  while (ring.length && !settled[goal]) {
    const reached = new Set<number>();
    for (const i of ring) {
      const a = nodes[i] as Peak;
      for (let j = 1; j < nodes.length; j++) {
        if (settled[j]) continue;
        const b = nodes[j] as Peak;
        if ((best[i] as number) <= (best[j] as number) || surelyBlocked(terrain, a, b, night)) continue;
        const s = sight(terrain, a, b, night);
        if (!s.seen) continue;
        const worst = Math.min(best[i] as number, s.lux);
        if (worst > (best[j] as number)) {
          best[j] = worst;
          from[j] = i;
          reached.add(j);
        }
      }
    }
    settled = settled.slice();
    for (const j of reached) settled[j] = 1;
    ring = [...reached];
  }
  if (!settled[goal]) return null;
  const stops: Peak[] = [];
  for (let i = goal; i >= 0; i = from[i] as number) stops.unshift(nodes[i] as Peak);
  return { stops, weakest: best[goal] as number };
}
