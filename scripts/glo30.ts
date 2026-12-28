/** Copernicus DEM GLO-30 at full resolution (1 arc-second), fetched into .cache/glo30 as needed. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fromArrayBuffer } from 'geotiff';
import { EARTH_RADIUS, along, distance } from '../src/geo/sphere.ts';
import type { Place } from '../src/geo/sphere.ts';

const BUCKET = 'https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com';
const CACHE = new URL('../.cache/glo30/', import.meta.url);
const N = 3600;
const tiles = new Map<number, Float32Array | null>();
const key = (lat: number, lon: number): number => lat * 1000 + lon;

export async function load(lat: number, lon: number): Promise<void> {
  if (tiles.has(key(lat, lon))) return;
  mkdirSync(CACHE, { recursive: true });
  const name = `Copernicus_DSM_COG_10_N${String(lat).padStart(2, '0')}_00_E${String(lon).padStart(3, '0')}_00_DEM`;
  const file = new URL(`${name}.tif`, CACHE);
  if (!existsSync(file)) {
    const res = await fetch(`${BUCKET}/${name}/${name}.tif`);
    if (res.status === 404 || res.status === 403) {
      console.log(`no tile ${name} (${res.status}), taken as sea`);
      tiles.set(key(lat, lon), null);
      return;
    }
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const image = await (await fromArrayBuffer(new Uint8Array(readFileSync(file)).buffer)).getImage();
  if (image.getWidth() !== N || image.getHeight() !== N) throw new Error(`${name} is not ${N} square`);
  tiles.set(key(lat, lon), (await image.readRasters({ interleave: true })) as unknown as Float32Array);
}

/** The value at a post. Posts lie every arc-second, starting at a tile's north and west edges. */
function post(north: number, east: number): number {
  const south = Math.ceil(north / N) - 1;
  const west = Math.floor(east / N);
  const t = tiles.get(key(south, west));
  if (t === undefined) throw new Error(`tile N${south} E${west} was not loaded`);
  return t ? (t[((south + 1) * N - north) * N + (east - west * N)] as number) : 0;
}

/** Height between posts, by bilinear interpolation. */
export function height({ lat, lon }: Place): number {
  const [n, e] = [lat * N, lon * N];
  const [n0, e0] = [Math.floor(n), Math.floor(e)];
  const [fn, fe] = [n - n0, e - e0];
  return (post(n0, e0) * (1 - fe) + post(n0, e0 + 1) * fe) * (1 - fn) + (post(n0 + 1, e0) * (1 - fe) + post(n0 + 1, e0 + 1) * fe) * fn;
}

export type High = Place & { readonly h: number };
export function highest(p: Place, reach: number): High {
  let best = { ...p, h: -Infinity };
  const dLat = reach / 111_195;
  const dLon = dLat / Math.cos((p.lat * Math.PI) / 180);
  for (let y = Math.ceil((p.lat - dLat) * N); y <= (p.lat + dLat) * N; y++) {
    for (let x = Math.ceil((p.lon - dLon) * N); x <= (p.lon + dLon) * N; x++) {
      const q = { lat: y / N, lon: x / N };
      if (distance(p, q) > reach) continue;
      const h = post(y, x);
      if (h > best.h) best = { ...q, h };
    }
  }
  return best;
}

export interface Setup {
  /** Middle of the flame above the ground, and the watcher's eye, metres. */
  readonly up: number;
  readonly eye: number;
  readonly refraction: number;
}
export const USUAL: Setup = { up: 3.5, eye: 1.7, refraction: 0.13 };
/** Tall platforms and unusually strong bending: if this is blocked, it is blocked. */
export const GENEROUS: Setup = { up: 10, eye: 10, refraction: 0.25 };

export interface Look { readonly clearance: number; readonly at: number; readonly ground: number; readonly metres: number }

/** The least gap between the line of sight and the ground, leaving out `skip` metres at each end. */
export function look(a: Place, b: Place, s: Setup = USUAL, skip = 150, step = 20): Look {
  const metres = distance(a, b);
  const [ha, hb] = [height(a) + s.up, height(b) + s.eye];
  const at = along(a, b);
  const n = Math.ceil(metres / step);
  let out: Look = { clearance: Infinity, at: 0, ground: 0, metres };
  for (let i = 1; i < n; i++) {
    const d = (i / n) * metres;
    if (d < skip || metres - d < skip) continue;
    const ground = height(at(i / n));
    const gap = ha + ((hb - ha) * i) / n - ((d * (metres - d)) / (2 * EARTH_RADIUS)) * (1 - s.refraction) - ground;
    if (gap < out.clearance) out = { clearance: gap, at: d, ground, metres };
  }
  return out;
}

/** Yes or no, stopping at the first obstacle. Looks at both ends first, where obstacles usually are. */
export function sees(a: Place, b: Place, s: Setup = USUAL, skip = 150, step = 30): boolean {
  const metres = distance(a, b);
  const [ha, hb] = [height(a) + s.up, height(b) + s.eye];
  const at = along(a, b);
  const n = Math.ceil(metres / step);
  const clear = (i: number): boolean => {
    const d = (i / n) * metres;
    return d < skip || metres - d < skip || height(at(i / n)) <= ha + ((hb - ha) * i) / n - ((d * (metres - d)) / (2 * EARTH_RADIUS)) * (1 - s.refraction);
  };
  for (let i = 1; i <= n / 2; i++) if (!clear(i) || !clear(n - i)) return false;
  return true;
}
