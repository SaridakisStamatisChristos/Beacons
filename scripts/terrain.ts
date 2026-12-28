/**
 * Builds the terrain the whole site stands on: public/terrain.json and
 * public/terrain.bin.gz. Run once: npm run terrain
 *
 * Source: Copernicus DEM GLO-90, one GeoTIFF for each square degree, from the
 * public AWS Open Data bucket. Squares that are all sea have no file.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fromArrayBuffer } from 'geotiff';
import { pack } from '../src/geo/terrain.ts';
import type { TerrainMeta } from '../src/geo/terrain.ts';

const BUCKET = 'https://copernicus-dem-90m.s3.eu-central-1.amazonaws.com';
const CACHE = new URL('../.cache/', import.meta.url);
const OUT = new URL('../public/', import.meta.url);

/** Whole degrees fetched, then trimmed to the frame below. */
const FRAME = { west: 21.9, east: 27.3, south: 37.3, north: 40.7 };
const PER_DEGREE = 600;
const SOURCE_PER_DEGREE = 1200;

const two = (n: number): string => String(n).padStart(2, '0');
const three = (n: number): string => String(n).padStart(3, '0');

async function square(lat: number, lon: number): Promise<{ bytes: Buffer; name: string } | null> {
  const name = `Copernicus_DSM_COG_30_N${two(lat)}_00_E${three(lon)}_00_DEM`;
  const file = new URL(`${name}.tif`, CACHE);
  if (existsSync(file)) return { bytes: readFileSync(file), name };
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${BUCKET}/${name}/${name}.tif`).catch((e: unknown) => e as Error);
    if (res instanceof Response && res.ok) {
      const bytes = Buffer.from(await res.arrayBuffer());
      writeFileSync(file, bytes);
      return { bytes, name };
    }
    if (res instanceof Response && (res.status === 404 || res.status === 403)) return null;
    if (attempt === 5) throw new Error(`${name}: ${res instanceof Response ? res.status : res.message}`);
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

async function main(): Promise<void> {
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const width = Math.round((FRAME.east - FRAME.west) * PER_DEGREE);
  const height = Math.round((FRAME.north - FRAME.south) * PER_DEGREE);
  const cell = 1 / PER_DEGREE;
  const data = new Int16Array(width * height);
  const hash = createHash('sha256');
  const missing: string[] = [];
  let squares = 0;
  for (let lat = Math.floor(FRAME.south); lat < FRAME.north; lat++) {
    for (let lon = Math.floor(FRAME.west); lon < FRAME.east; lon++) {
      const got = await square(lat, lon);
      if (!got) {
        missing.push(`N${lat}E${lon}`);
        continue;
      }
      squares += 1;
      hash.update(got.name).update(got.bytes);
      const image = await (await fromArrayBuffer(new Uint8Array(got.bytes).buffer)).getImage();
      const [w, h] = [image.getWidth(), image.getHeight()];
      if (w !== SOURCE_PER_DEGREE || h !== SOURCE_PER_DEGREE) throw new Error(`${got.name} is ${w} × ${h}`);
      const band = (await image.readRasters({ interleave: true })) as unknown as Float32Array;
      for (let y = 0; y < h; y++) {
        const row = Math.floor((FRAME.north - (lat + 1 - (y + 0.5) / h)) / cell);
        if (row < 0 || row >= height) continue;
        for (let x = 0; x < w; x++) {
          const col = Math.floor((lon + (x + 0.5) / w - FRAME.west) / cell);
          if (col < 0 || col >= width) continue;
          const i = row * width + col;
          const v = Math.round(band[y * w + x] as number);
          if (v > (data[i] as number)) data[i] = v;
        }
      }
    }
  }
  // All-sea squares have no file, but a refused download looks the same. This frame holds only a few.
  if (squares < 18) throw new Error(`Only ${squares} squares arrived; missing ${missing.join(', ')}`);
  const meta: TerrainMeta & { sha256: string } = {
    west: FRAME.west, north: FRAME.north, cell, width, height,
    source: 'Copernicus DEM GLO-90',
    credit: '© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved',
    sha256: hash.digest('hex'),
  };
  const diff = pack(data, width);
  const zipped = gzipSync(new Uint8Array(diff.buffer), { level: 9 });
  writeFileSync(new URL('terrain.json', OUT), JSON.stringify(meta, null, 1));
  writeFileSync(new URL('terrain.bin.gz', OUT), zipped);
  console.log(`${width} × ${height} cells from ${squares} squares, ${(zipped.length / 1e6).toFixed(1)} MB. No file for ${missing.join(', ') || 'none'}. sha256 ${meta.sha256}`);
}

await main();
