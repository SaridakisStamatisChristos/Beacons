import { EARTH_RADIUS, destination } from '../geo/sphere.ts';
import type { Place } from '../geo/sphere.ts';
import type { Terrain } from '../geo/terrain.ts';
import { FAINT, HAZE_SCALE, PLAIN, fire, hazeFor, illuminance } from './light.ts';
import { WATCHER } from './sight.ts';
import type { Night } from './sight.ts';

export interface Shed {
  readonly width: number;
  readonly height: number;
  /** 0 dark, 1 faintly visible, 2 plainly visible. */
  readonly cells: Uint8Array;
}

const CLEAN = 1.05e-5;
const CLEAN_SCALE = 8000;

/** Average of exp(−z/scale) between two altitudes. */
const thin = (a: number, b: number, scale: number): number => {
  const [x, y] = [Math.max(0, a) / scale, Math.max(0, b) / scale];
  return Math.abs(x - y) < 1e-4 ? Math.exp(-(x + y) / 2) : (Math.exp(-x) - Math.exp(-y)) / (y - x);
};

/** Everywhere a fire can be seen from, found by walking out along rays and keeping the steepest horizon so far. */
export function shed(terrain: Terrain, at: Place, night: Night, shrink = 4, rays = 3600): Shed {
  const { west, north, cell, width: w, height: h } = terrain.meta;
  const [width, height] = [Math.ceil(w / shrink), Math.ceil(h / shrink)];
  const cells = new Uint8Array(width * height);
  const f = fire(night.fire);
  const top = terrain.height(at.lat, at.lon) + f.flameHeight / 2;
  const haze = hazeFor(night.visibility);
  const drop = (1 - night.bending) / (2 * EARTH_RADIUS);
  const step = 300;
  const furthest = 420_000;
  for (let r = 0; r < rays; r++) {
    const bearing = (r / rays) * 360;
    let horizon = -Infinity;
    // Rays bend little over a few kilometres, so walk straight between exact points.
    const leap = 20;
    let a: Place = at;
    walk: for (let k = 0; k * step < furthest; k += leap) {
      const b = destination(at, bearing, (k + leap) * step);
      for (let i = 1; i <= leap; i++) {
        const s = (k + i) * step;
        const lat = a.lat + ((b.lat - a.lat) * i) / leap;
        const lon = a.lon + ((b.lon - a.lon) * i) / leap;
        const x = Math.floor((lon - west) / cell / shrink);
        const y = Math.floor((north - lat) / cell / shrink);
        if (x < 0 || y < 0 || x >= width || y >= height) break walk;
        const ground = terrain.height(lat, lon);
        const fall = s * s * drop;
        const slope = (ground - fall - top) / s;
        if ((ground + WATCHER - fall - top) / s >= horizon) {
          // The line sags below the straight chord by d²/12R on average.
          const low = (s * s * drop) / 6;
          const depth = s * (CLEAN * thin(top - low, ground - low, CLEAN_SCALE) + haze * thin(top - low, ground - low, HAZE_SCALE));
          const lux = illuminance(f.candela, s, depth);
          const v = lux >= PLAIN ? 2 : lux >= FAINT ? 1 : 0;
          const c = y * width + x;
          if (v > (cells[c] as number)) cells[c] = v;
        }
        if (s >= 300 && slope > horizon) horizon = slope;
      }
      a = b;
    }
  }
  return { width, height, cells };
}
