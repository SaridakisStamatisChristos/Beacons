import type { Place } from './sphere.ts';

export interface TerrainMeta {
  readonly west: number;
  readonly north: number;
  /** Degrees per cell, the same in both directions. */
  readonly cell: number;
  readonly width: number;
  readonly height: number;
  readonly source: string;
  readonly credit: string;
}

/**
 * Heights in whole metres, row by row from the north-west corner. Each cell
 * keeps the highest point found inside it, so the ground errs on the side of
 * getting in the way, and a summit is never averaged into its slopes.
 */
export class Terrain {
  readonly meta: TerrainMeta;
  readonly data: Int16Array;

  constructor(meta: TerrainMeta, data: Int16Array) {
    if (data.length !== meta.width * meta.height) throw new RangeError('The terrain does not match its description');
    this.meta = meta;
    this.data = data;
  }

  get south(): number {
    return this.meta.north - this.meta.height * this.meta.cell;
  }
  get east(): number {
    return this.meta.west + this.meta.width * this.meta.cell;
  }

  contains({ lat, lon }: Place): boolean {
    return lat < this.meta.north && lat > this.south && lon > this.meta.west && lon < this.east;
  }

  /** Smooth height between cell centres. Beyond the map is open sea. */
  height(lat: number, lon: number): number {
    const { west, north, cell, width, height } = this.meta;
    const x = (lon - west) / cell - 0.5;
    const y = (north - lat) / cell - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    if (x0 < 0 || y0 < 0 || x0 >= width - 1 || y0 >= height - 1) return 0;
    const i = y0 * width + x0;
    const d = this.data;
    const fx = x - x0;
    const fy = y - y0;
    const top = (d[i] as number) * (1 - fx) + (d[i + 1] as number) * fx;
    const low = (d[i + width] as number) * (1 - fx) + (d[i + width + 1] as number) * fx;
    return top * (1 - fy) + low * fy;
  }

  /** The highest cell within a distance, which is where anyone would build a beacon. */
  highestNear(p: Place, metres: number): Place & { height: number } {
    const { west, north, cell, width, height } = this.meta;
    const perCell = cell * 111_195;
    const squeeze = Math.cos((p.lat * Math.PI) / 180);
    const cx = Math.min(width - 2, Math.max(1, Math.floor((p.lon - west) / cell)));
    const cy = Math.min(height - 2, Math.max(1, Math.floor((north - p.lat) / cell)));
    const ry = Math.ceil(metres / perCell);
    const rx = Math.ceil(metres / perCell / squeeze);
    let best = -1;
    let [bx, by] = [cx, cy];
    for (let y = Math.max(1, cy - ry); y <= Math.min(height - 2, cy + ry); y++) {
      for (let x = Math.max(1, cx - rx); x <= Math.min(width - 2, cx + rx); x++) {
        if (Math.hypot((x - cx) * perCell * squeeze, (y - cy) * perCell) > metres) continue;
        const h = this.data[y * width + x] as number;
        if (h > best) [best, bx, by] = [h, x, y];
      }
    }
    return { lat: north - (by + 0.5) * cell, lon: west + (bx + 0.5) * cell, height: best };
  }
}

/** Stored as differences along each row, which gzip squeezes far better than heights. */
export function pack(data: Int16Array, width: number): Int16Array {
  const out = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = (data[i] as number) - (i % width ? (data[i - 1] as number) : 0);
  return out;
}

export function unpack(diff: Int16Array, width: number): Int16Array {
  const out = new Int16Array(diff.length);
  for (let i = 0; i < diff.length; i++) out[i] = (diff[i] as number) + (i % width ? (out[i - 1] as number) : 0);
  return out;
}
