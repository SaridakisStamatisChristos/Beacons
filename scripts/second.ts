/**
 * The line from Ida to Cape Plaka again, on a second elevation set: the open "skadi" tiles, which
 * are built mainly from NASA's SRTM (2000) and not from the Copernicus radar mission.
 * Run: npm run second
 */
import { gunzipSync } from 'node:zlib';
import { EARTH_RADIUS, along, distance } from '../src/geo/sphere.ts';
import type { Place } from '../src/geo/sphere.ts';

const N = 3600;
const tiles = new Map<string, Buffer>();
for (const name of ['N39E025', 'N39E026', 'N40E025', 'N40E026']) {
  const res = await fetch(`https://elevation-tiles-prod.s3.amazonaws.com/skadi/${name.slice(0, 3)}/${name}.hgt.gz`);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const data = gunzipSync(Buffer.from(await res.arrayBuffer()));
  if (data.length !== (N + 1) ** 2 * 2) throw new Error(`${name}: ${data.length} bytes`);
  tiles.set(name, data);
}
/** Height at whole arc-seconds north and east. */
function post(n: number, e: number): number {
  const [south, west] = [Math.min(Math.floor(n / N), 40), Math.min(Math.floor(e / N), 26)];
  const t = tiles.get(`N${south}E0${west}`);
  if (!t) throw new Error(`no tile for ${n / N}, ${e / N}`);
  const h = t.readInt16BE(2 * (((south + 1) * N - n) * (N + 1) + (e - west * N)));
  return h < -500 ? 0 : h;
}
function height({ lat, lon }: Place): number {
  const [n, e] = [lat * N, lon * N];
  const [n0, e0] = [Math.floor(n), Math.floor(e)];
  const [a, b] = [n - n0, e - e0];
  return (post(n0, e0) * (1 - b) + post(n0, e0 + 1) * b) * (1 - a) + (post(n0 + 1, e0) * (1 - b) + post(n0 + 1, e0 + 1) * b) * a;
}
function highest(lat: number, lon: number, reach: number): Place & { h: number } {
  let best = { lat, lon, h: -1 };
  const r = Math.ceil(reach / 24);
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const p = { lat: (Math.round(lat * N) + y) / N, lon: (Math.round(lon * N) + x) / N };
    if (distance(p, { lat, lon }) <= reach && height(p) > best.h) best = { ...p, h: height(p) };
  }
  return best;
}
function look(a: Place, b: Place, up: number, eye: number, refraction: number): string {
  const d = distance(a, b);
  const path = along(a, b);
  const [ha, hb] = [height(a) + up, height(b) + eye];
  let worst = { gap: Infinity, at: 0, ground: 0 };
  for (let s = 150; s < d - 150; s += 20) {
    const ground = height(path(s / d));
    const gap = ha + ((hb - ha) * s) / d - ((s * (d - s)) / (2 * EARTH_RADIUS)) * (1 - refraction) - ground;
    if (gap < worst.gap) worst = { gap, at: s, ground };
  }
  return `${worst.gap < 0 ? 'BLOCKED' : 'clear'} ${worst.gap.toFixed(1)} m at ${(worst.at / 1000).toFixed(2)} km (ground ${worst.ground.toFixed(0)})`;
}
const from = { 'Ida summit': highest(39.6994, 26.8569, 600), 'Ida west top': highest(39.7044, 26.8294, 600), 'Ida north top': highest(39.7047, 26.8633, 200) };
const to = { 'Cape Plaka tip': highest(40.035, 25.445, 700), 'behind Cape Plaka': highest(40.02, 25.43, 3000), 'Lemnos Skopia': highest(39.9833, 25.0806, 1000), 'Lemnos south': highest(39.8128, 25.1908, 1500) };
for (const [n, p] of [...Object.entries(from), ...Object.entries(to)]) console.log(`SECOND ${n}: ${p.h.toFixed(0)} m at ${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`);
for (const [n, p] of Object.entries(from)) for (const [m, q] of Object.entries(to)) console.log(`SECOND ${n} > ${m}: usual ${look(p, q, 3.5, 1.7, 0.13)} | generous ${look(p, q, 10, 10, 0.25)}`);
