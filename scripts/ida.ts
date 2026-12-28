/**
 * A closer look at the sightlines the note depends on, on Copernicus DEM GLO-30
 * at its full resolution (1 arc-second, about 30 m), with no cells merged.
 * Run: npm run ida. Downloads about 200 MB into .cache/glo30.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fromArrayBuffer } from 'geotiff';
import { EARTH_RADIUS, along, bearing, destination, distance } from '../src/geo/sphere.ts';
import type { Place } from '../src/geo/sphere.ts';

const BUCKET = 'https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com';
const CACHE = new URL('../.cache/glo30/', import.meta.url);
mkdirSync(CACHE, { recursive: true });
const N = 3600;
const tiles = new Map<string, Float32Array | null>();

async function load(lat: number, lon: number): Promise<void> {
  const key = `${lat},${lon}`;
  if (tiles.has(key)) return;
  const name = `Copernicus_DSM_COG_10_N${String(lat).padStart(2, '0')}_00_E${String(lon).padStart(3, '0')}_00_DEM`;
  const file = new URL(`${name}.tif`, CACHE);
  if (!existsSync(file)) {
    const res = await fetch(`${BUCKET}/${name}/${name}.tif`);
    if (res.status === 404 || res.status === 403) {
      console.log(`  no tile ${name} (${res.status}), taken as sea`);
      tiles.set(key, null);
      return;
    }
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const image = await (await fromArrayBuffer(new Uint8Array(readFileSync(file)).buffer)).getImage();
  if (image.getWidth() !== N || image.getHeight() !== N) throw new Error(`${name} is not ${N} square`);
  tiles.set(key, (await image.readRasters({ interleave: true })) as unknown as Float32Array);
}

/** Bilinear height between GLO-30 posts. */
function height({ lat, lon }: Place): number {
  // Posts sit on the tile's north and west edges, every arc-second.
  const gy = -lat * N;
  const gx = lon * N;
  const [y0, x0] = [Math.floor(gy), Math.floor(gx)];
  const post = (y: number, x: number): number => {
    const top = Math.floor(-y / N);
    const south = -y % N === 0 ? top - 1 : top;
    const west = Math.floor(x / N);
    const t = tiles.get(`${south},${west}`);
    if (t === undefined) throw new Error(`tile ${south},${west} was not loaded`);
    return t ? (t[(y + (south + 1) * N) * N + (x - west * N)] as number) : 0;
  };
  const [fy, fx] = [gy - y0, gx - x0];
  return (post(y0, x0) * (1 - fx) + post(y0, x0 + 1) * fx) * (1 - fy) + (post(y0 + 1, x0) * (1 - fx) + post(y0 + 1, x0 + 1) * fx) * fy;
}

function highest(p: Place, reach: number): Place & { h: number } {
  let best = { ...p, h: -1 };
  const dLat = reach / 111_195;
  const dLon = dLat / Math.cos((p.lat * Math.PI) / 180);
  for (let y = Math.ceil((p.lat - dLat) * N); y <= (p.lat + dLat) * N; y++) {
    for (let x = Math.ceil((p.lon - dLon) * N); x <= (p.lon + dLon) * N; x++) {
      const q = { lat: y / N, lon: x / N };
      if (distance(p, q) > reach) continue;
      const h = height(q);
      if (h > best.h) best = { ...q, h };
    }
  }
  return best;
}

interface Look { clearance: number; at: number; ground: number; metres: number }
/** Least gap between the line and the ground. `skip`: ground this near either end belongs to the viewpoint. */
function look(a: Place, b: Place, up: number, eye: number, k: number, skip = 300): Look {
  const metres = distance(a, b);
  const [ha, hb] = [height(a) + up, height(b) + eye];
  const at = along(a, b);
  const n = Math.ceil(metres / 20);
  let out: Look = { clearance: Infinity, at: 0, ground: 0, metres };
  for (let i = 1; i < n; i++) {
    const s = (i / n) * metres;
    if (s < skip || metres - s < skip) continue;
    const ground = height(at(i / n));
    const gap = ha + ((hb - ha) * i) / n - ((s * (metres - s)) / (2 * EARTH_RADIUS)) * (1 - k) - ground;
    if (gap < out.clearance) out = { clearance: gap, at: s, ground, metres };
  }
  return out;
}

for (let lat = 39; lat <= 40; lat++) for (let lon = 24; lon <= 26; lon++) await load(lat, lon);
await load(38, 23); await load(38, 24); await load(37, 22); await load(37, 23); await load(39, 23); await load(40, 23); await load(38, 22);

const f = (x: number): string => x.toFixed(0);
const say = (name: string, p: Place & { h: number }): void => console.log(`  ${name}: ${p.h.toFixed(1)} m at ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`);
const summit = highest({ lat: 39.6992, lon: 26.8658 }, 1500);
const shoulder = highest({ lat: 39.7042, lon: 26.8292 }, 700);
const skopia = highest({ lat: 39.9825, lon: 25.0808 }, 1500);
const south = highest({ lat: 39.8125, lon: 25.1908 }, 2500);
const athos = highest({ lat: 40.1575, lon: 24.3275 }, 1500);
const dirphys = highest({ lat: 38.6258, lon: 23.8408 }, 1500);
const arachnaion = highest({ lat: 37.6408, lon: 22.9692 }, 1500);
const larisa = highest({ lat: 37.6375, lon: 22.7158 }, 500);
const mycenae = highest({ lat: 37.7308, lon: 22.7575 }, 200);
const hisarlik = highest({ lat: 39.9574, lon: 26.2389 }, 300);
console.log('GLO-30 high points');
for (const [n, p] of Object.entries({ summit, shoulder, skopia, south, athos, dirphys, arachnaion, larisa, mycenae, hisarlik })) say(n, p);
console.log(`  summit to shoulder: ${f(distance(summit, shoulder))} m, bearing ${f(bearing(summit, shoulder))}; summit to Skopia bearing ${bearing(summit, skopia).toFixed(1)}; shoulder to Skopia ${bearing(shoulder, skopia).toFixed(1)}`);

const pairs: [string, Place, Place][] = [
  ['Ida summit > Lemnos Skopia', summit, skopia], ['Ida summit > Lemnos south', summit, south], ['Ida summit > Athos', summit, athos],
  ['Ida shoulder > Lemnos Skopia', shoulder, skopia], ['Ida shoulder > Lemnos south', shoulder, south], ['Ida shoulder > Athos', shoulder, athos],
  ['Hisarlik > Ida summit', hisarlik, summit], ['Hisarlik > Ida shoulder', hisarlik, shoulder],
  ['Lemnos Skopia > Athos', skopia, athos], ['Athos > Dirphys', athos, dirphys], ['Arachnaion > Argos Larisa', arachnaion, larisa], ['Arachnaion > Mycenae', arachnaion, mycenae],
];
for (const [up, eye, k] of [[3.5, 1.7, 0.13], [0, 0, 0], [10, 10, 0.13], [10, 10, 0.25]] as const) {
  console.log(`\nfire centre ${up} m up, eye ${eye} m, refraction ${k}`);
  for (const [name, a, b] of pairs) {
    const r = look(a, b, up, eye, k);
    console.log(`  ${name}: ${(r.metres / 1000).toFixed(1)} km, ${r.clearance < 0 ? 'BLOCKED' : 'clear'} by ${Math.abs(r.clearance).toFixed(1)} m at ${(r.at / 1000).toFixed(2)} km, ground ${f(r.ground)} m`);
  }
}

console.log('\nhow much of the summit fails? spots within 400 m of the top and within 40 m of its height, seen from all of Lemnos above 250 m');
const lemnos: Place[] = [];
for (let y = Math.ceil(39.78 * 600); y <= 40.03 * 600; y++) for (let x = Math.ceil(25.02 * 600); x <= 25.45 * 600; x++) {
  const q = { lat: y / 600, lon: x / 600 };
  if (height(q) >= 250) lemnos.push(q);
}
const scan = (top: Place & { h: number }, reach: number, below: number, label: string): void => {
  let [spots, seen, best] = [0, 0, -Infinity];
  let where = '';
  for (let dy = -reach; dy <= reach; dy += 40) for (let dx = -reach; dx <= reach; dx += 40) {
    if (Math.hypot(dx, dy) > reach) continue;
    const q = destination(destination(top, 0, dy), 90, dx);
    if (height(q) < top.h - below) continue;
    spots += 1;
    let any = false;
    for (const l of lemnos) {
      const c = look(q, l, 3.5, 1.7, 0.13, 100).clearance;
      if (c > best) [best, where] = [c, `${q.lat.toFixed(4)},${q.lon.toFixed(4)} h ${f(height(q))} to ${l.lat.toFixed(3)},${l.lon.toFixed(3)} h ${f(height(l))}`];
      if (c >= 0) { any = true; break; }
    }
    if (any) seen += 1;
  }
  console.log(`  ${label}: ${seen} of ${spots} spots see some of Lemnos's ${lemnos.length} hill points; best gap ${best.toFixed(1)} m, ${where}`);
};
scan(summit, 400, 40, 'summit');
scan(shoulder, 400, 40, 'shoulder');

console.log('\nskyline west of the summit, bearing to Skopia: distance km, ground m, line m');
{
  const at = along(summit, skopia);
  const d = distance(summit, skopia);
  const [a, b] = [summit.h + 3.5, skopia.h + 1.7];
  for (let s = 0; s <= 6000; s += 200) console.log(`  ${(s / 1000).toFixed(1)}  ${f(height(at(s / d)))}  ${f(a + ((b - a) * s) / d - ((s * (d - s)) / (2 * EARTH_RADIUS)) * 0.87)}`);
}
