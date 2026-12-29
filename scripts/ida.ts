/**
 * The first relay of the play, on 30 m terrain: which parts of Lemnos can see a
 * fire on Ida and be seen from Athos? Run: npm run ida (downloads about 500 MB once).
 */
import { EARTH_RADIUS, along, distance } from '../src/geo/sphere.ts';
import type { Place } from '../src/geo/sphere.ts';
import { GENEROUS, USUAL, height, highest, load, look, sees } from './glo30.ts';
import type { High, Setup } from './glo30.ts';

for (let lat = 37; lat <= 40; lat++) for (let lon = 22; lon <= 27; lon++) await load(lat, lon);

const at = (lat: number, lon: number, reach: number): High => highest({ lat, lon }, reach);
const summit = at(39.6994, 26.8569, 600);
const west = at(39.7044, 26.8294, 600);
const spots: Record<string, High> = {
  'Ida summit': summit, 'Ida west top': west,
  Hisarlik: at(39.9574, 26.2389, 300),
  'Lemnos Skopia (NW)': at(39.9833, 25.0806, 1000), 'Lemnos south': at(39.8128, 25.1908, 1500), 'Cape Plaka (NE), highest within 3 km': at(40.02, 25.43, 3000), 'Cape Plaka tip': at(40.035, 25.445, 700),
  Athos: at(40.1583, 24.3275, 600), Skopelos: at(39.1458, 23.6692, 1500), Dirphys: at(38.6264, 23.8411, 800), Kandili: at(38.6992, 23.4358, 2500), Messapion: at(38.4642, 23.4875, 1500),
  Arachnaion: at(37.6408, 22.9694, 1000), 'Argos Larisa': at(37.6383, 22.7153, 400), 'Mycenae citadel': at(37.7306, 22.7578, 200),
};
console.log('HIGH POINTS');
for (const [n, p] of Object.entries(spots)) console.log(`  ${n}: ${p.h.toFixed(0)} m, ${p.lat.toFixed(4)} ${p.lon.toFixed(4)}`);

const pairs: [string, string][] = [
  ['Ida summit', 'Hisarlik'], ['Ida west top', 'Hisarlik'],
  ...['Lemnos Skopia (NW)', 'Lemnos south', 'Cape Plaka (NE), highest within 3 km', 'Cape Plaka tip', 'Athos'].flatMap((l): [string, string][] => [['Ida summit', l], ['Ida west top', l]]),
  ...['Lemnos Skopia (NW)', 'Lemnos south', 'Cape Plaka (NE), highest within 3 km', 'Cape Plaka tip'].map((l): [string, string] => [l, 'Athos']),
  ['Athos', 'Dirphys'], ['Athos', 'Kandili'], ['Athos', 'Messapion'], ['Athos', 'Skopelos'], ['Skopelos', 'Dirphys'], ['Skopelos', 'Kandili'], ['Arachnaion', 'Argos Larisa'], ['Arachnaion', 'Mycenae citadel'],
];
console.log('\nSIGHTLINES: usual setup, then generous');
for (const [a, b] of pairs) {
  const [p, q] = [spots[a], spots[b]] as [High, High];
  const [u, g] = [look(p, q, USUAL), look(p, q, GENEROUS)];
  const word = (r: typeof u): string => `${r.clearance < 0 ? 'BLOCKED' : 'clear'} ${r.clearance.toFixed(1)} m at ${(r.at / 1000).toFixed(2)} km (ground ${r.ground.toFixed(0)})`;
  console.log(`  ${a} > ${b}: ${(u.metres / 1000).toFixed(1)} km | ${word(u)} | ${word(g)}`);
}

/** Every standing place on a mountain top: within reach of the peak and not far below it. */
function top(p: High, reach: number, below: number): Place[] {
  const out: Place[] = [];
  const k = Math.cos((p.lat * Math.PI) / 180);
  for (let y = -reach; y <= reach; y += 50) for (let x = -reach; x <= reach; x += 50) {
    const q = { lat: p.lat + y / 111_195, lon: p.lon + x / 111_195 / k };
    if (Math.hypot(x, y) <= reach && height(q) >= p.h - below) out.push(q);
  }
  return out;
}
const summitTop = [summit, ...top(summit, 500, 45)];
const westTop = [west, ...top(west, 500, 45)];
console.log(`\nTOPS: summit area ${summitTop.length} spots, west top ${westTop.length} spots, within 500 m and 45 m of each peak`);
const share = (from: Place[], to: High, s: Setup): string => `${from.filter((q) => sees(q, to, s, 60)).length}/${from.length}`;
for (const t of ['Hisarlik', 'Lemnos Skopia (NW)', 'Lemnos south', 'Cape Plaka (NE), highest within 3 km', 'Athos']) {
  const q = spots[t] as High;
  console.log(`  ${t}: summit area ${share(summitTop, q, USUAL)} usual, ${share(summitTop, q, GENEROUS)} generous; west top ${share(westTop, q, USUAL)} usual, ${share(westTop, q, GENEROUS)} generous`);
}

console.log('\nLEMNOS, every 6 arc-seconds of land');
const [S, Nn, W, E] = [39.77, 40.05, 25.02, 25.46];
const step = 6 / 3600;
const [rows, cols] = [Math.round((Nn - S) / step), Math.round((E - W) / step)];
const grid = new Int8Array(rows * cols).fill(-1);
const athos = spots.Athos as High;
let area = 0;
const tally = new Map<number, number>();
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const q = { lat: Nn - (r + 0.5) * step, lon: W + (c + 0.5) * step };
  const h = height(q);
  if (h < 2 || (q.lat > 40.02 && q.lon < 25.2 && h < 2)) continue;
  const code = (sees(summit, q) ? 1 : 0) + (sees(west, q) ? 2 : 0) + (sees(q, athos) ? 4 : 0);
  grid[r * cols + c] = code;
  area += 1;
  tally.set(code, (tally.get(code) ?? 0) + 1);
}
const pct = (f: (c: number) => boolean): string => `${((100 * [...tally].filter(([c]) => f(c)).reduce((a, [, n]) => a + n, 0)) / area).toFixed(1)}%`;
const cellKm2 = (step * 111.195) ** 2 * Math.cos((39.9 * Math.PI) / 180);
console.log(`  land ${(area * cellKm2).toFixed(0)} km2; sees summit ${pct((c) => !!(c & 1))}, west top ${pct((c) => !!(c & 2))}, Athos ${pct((c) => !!(c & 4))}`);
console.log(`  relay (Ida and Athos): from summit ${pct((c) => (c & 5) === 5)}, from west top ${pct((c) => (c & 6) === 6)}, either ${pct((c) => !!(c & 4) && !!(c & 3))}`);
for (const [name, f] of [['summit+Athos', (c: number) => (c & 5) === 5], ['west+Athos', (c: number) => (c & 6) === 6]] as const) {
  const list: { h: number; p: Place }[] = [];
  grid.forEach((c, i) => {
    if (c < 0 || !f(c)) return;
    const p = { lat: Nn - (Math.floor(i / cols) + 0.5) * step, lon: W + ((i % cols) + 0.5) * step };
    list.push({ h: height(p), p });
  });
  list.sort((a, b) => b.h - a.h);
  const picked: typeof list = [];
  for (const x of list) if (picked.every((y) => distance(x.p, y.p) > 2500)) picked.push(x);
  console.log(`  ${name}, highest separate hills: ${picked.slice(0, 14).map((x) => `${x.h.toFixed(0)} m ${x.p.lat.toFixed(3)},${x.p.lon.toFixed(3)}`).join('; ')}`);
}
console.log(`MAP ${rows / 4 | 0} x ${cols / 4 | 0}, N ${Nn}, W ${W}, cell ${(step * 4).toFixed(6)}. . sea, 0-7 = summit 1 + west 2 + Athos 4 (most able of 16 cells)`);
for (let r = 0; r + 4 <= rows; r += 4) {
  let line = '';
  for (let c = 0; c + 4 <= cols; c += 4) {
    let m = -1;
    let land = 0;
    const score = (x: number): number => ((x & 5) === 5 ? 20 : 0) + ((x & 6) === 6 ? 10 : 0) + x;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = grid[(r + y) * cols + c + x] as number;
      if (v >= 0) land += 1;
      if (v >= 0 && (m < 0 || score(v) > score(m))) m = v;
    }
    line += land < 6 ? '.' : String(m);
  }
  console.log(line);
}

console.log('\nTROAD: high ground that sees both Hisarlik and Lemnos');
const targets = { Skopia: spots['Lemnos Skopia (NW)'], south: spots['Lemnos south'], Plaka: spots['Cape Plaka (NE), highest within 3 km'] } as Record<string, High>;
const hills: High[] = [];
for (let lat = 39.5; lat < 40.12; lat += 0.02) for (let lon = 26.08; lon < 27.0; lon += 0.025) {
  const h = at(lat, lon, 1300);
  if (h.h > 60 && hills.every((x) => distance(x, h) > 800)) hills.push(h);
}
const troy = spots.Hisarlik as High;
const both = hills.filter((h) => sees(h, troy)).map((h) => ({ h, sees: Object.entries(targets).filter(([, t]) => sees(h, t)).map(([n]) => n) })).filter((x) => x.sees.length);
console.log(`  ${hills.length} hills tried, ${hills.filter((h) => sees(h, troy)).length} see Hisarlik, ${both.length} of those also see Lemnos`);
for (const x of both.sort((a, b) => b.h.h - a.h.h).slice(0, 40)) console.log(`  ${x.h.h.toFixed(0)} m ${x.h.lat.toFixed(4)},${x.h.lon.toFixed(4)}, ${(distance(x.h, troy) / 1000).toFixed(1)} km from Troy, ${(distance(x.h, targets.Skopia as High) / 1000).toFixed(0)} km from Skopia: ${x.sees.join(' ')}`);

console.log('\nPROFILE from the summit towards Cape Plaka tip, every 50 m: metres out, ground, line of sight (usual setup)');
{
  const plaka = spots['Cape Plaka tip'] as High;
  const d = distance(summit, plaka);
  const path = along(summit, plaka);
  const [a, b] = [summit.h + USUAL.up, plaka.h + USUAL.eye];
  const out: string[] = [];
  for (let s = 0; s <= 5000; s += 50) out.push(`${s},${height(path(s / d)).toFixed(0)},${(a + ((b - a) * s) / d - ((s * (d - s)) / (2 * EARTH_RADIUS)) * (1 - USUAL.refraction)).toFixed(0)}`);
  console.log(`PROFILE ${out.join(' ')}`);
  console.log(`  west top lies ${distance(west, path(2400 / d)).toFixed(0)} m from this line at 2.4 km`);
}
console.log('\nHOW ROBUST: raise the summit alone, or lower the ridge alone, and look again at Cape Plaka and Skopia');
for (const [name, q] of [['Cape Plaka tip', spots['Cape Plaka tip']], ['Cape Plaka highest', spots['Cape Plaka (NE), highest within 3 km']], ['Skopia', spots['Lemnos Skopia (NW)']]] as [string, High][]) {
  for (let up = 0; up <= 60; up += 1) if (look(summit, q, { ...USUAL, up }).clearance >= 0) { console.log(`  ${name}: flame must stand ${up} m above the summit to be seen`); break; }
}

/** Schliemann in 1881 saw Hisarlik, Lemnos and Athos from the top he called Sarikis (Troja, 1884, 333). Which tops allow that? */
console.log('\nSCHLIEMANN: every top of Ida above 1600 m, and what it sees (usual, generous; then share of places within 150 m)');
{
  const tops: High[] = [];
  for (let lat = 39.66; lat < 39.74; lat += 0.002) for (let lon = 26.77; lon < 26.94; lon += 0.0025) {
    const h = highest({ lat, lon }, 350);
    const peak = highest(h, 350);
    if (peak.h > 1600 && distance(peak, h) < 1 && tops.every((x) => distance(x, h) > 300)) tops.push(h);
  }
  const views = ['Hisarlik', 'Lemnos Skopia (NW)', 'Lemnos south', 'Cape Plaka (NE), highest within 3 km', 'Athos'];
  for (const t of tops.sort((a, b) => b.h - a.h)) {
    const near = [t, ...top(t, 150, 25)];
    const seen = views.map((v) => {
      const q = spots[v] as High;
      const mark = (s: Setup): string => (look(t, q, s).clearance >= 0 ? 'y' : 'n');
      return `${v.split(' ').slice(0, 2).join(' ')} ${mark(USUAL)}${mark(GENEROUS)} ${near.filter((n) => sees(n, q, USUAL, 60)).length}/${near.length}`;
    });
    console.log(`  TOP ${t.h.toFixed(0)} m ${t.lat.toFixed(4)},${t.lon.toFixed(4)}, ${distance(t, summit).toFixed(0)} m from the summit | ${seen.join(' | ')}`);
  }
}
