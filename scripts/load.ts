import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Terrain, unpack } from '../src/geo/terrain.ts';
import type { TerrainMeta } from '../src/geo/terrain.ts';

const file = (name: string): URL => new URL(`../public/${name}`, import.meta.url);

export const hasTerrain = (): boolean => existsSync(file('terrain.json')) && existsSync(file('terrain.bin.gz'));

export function loadTerrain(): Terrain {
  const meta = JSON.parse(readFileSync(file('terrain.json'), 'utf8')) as TerrainMeta;
  const raw = gunzipSync(readFileSync(file('terrain.bin.gz')));
  return new Terrain(meta, unpack(new Int16Array(new Uint8Array(raw).buffer), meta.width));
}
