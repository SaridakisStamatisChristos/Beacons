/** Prints what the real terrain says about the play. Run after npm run terrain. */
import { Chain, DEFAULT_NIGHT, stationAt } from '../src/chain/chain.ts';
import { fewestFires, peaks } from '../src/chain/solver.ts';
import { AESCHYLUS, SITES, TROY } from '../src/chain/stations.ts';
import { sight } from '../src/physics/sight.ts';
import { loadTerrain } from './load.ts';

const terrain = loadTerrain();
console.log(`${terrain.meta.source}, sha256 ${(terrain.meta as unknown as { sha256: string }).sha256}\n`);

console.log('site: terrain height / surveyed height, position');
for (const s of SITES) {
  const t = stationAt(terrain, s.id);
  console.log(`  ${s.id}: ${t.height} / ${s.height}  ${t.lat.toFixed(4)},${t.lon.toFixed(4)}`);
}

const km = (m: number): string => (m / 1000).toFixed(1);
const leg = (a: string, b: string, night = DEFAULT_NIGHT): string => {
  const s = sight(terrain, stationAt(terrain, a), stationAt(terrain, b), night);
  return `${a} > ${b}: ${km(s.metres)} km, ${s.blocked ? `BLOCKED by ${(-s.clearance).toFixed(0)} m at ${km(s.pinch.at)} km, ground ${s.pinch.ground.toFixed(0)} m` : `room ${s.room.toFixed(0)} m`}, magnitude ${s.magnitude.toFixed(1)}, ${s.seen ? s.brightness : 'NOT SEEN'}`;
};

console.log(`\nthe chain in the play, fire 5 m, visibility 100 km`);
AESCHYLUS.slice(1).forEach((b, i) => console.log(`  ${leg(AESCHYLUS[i] as string, b)}`));
console.log('\nother readings');
for (const [a, b] of [
  ['ida', 'lemnos'], ['ida', 'plaka'], ['ida-west', 'plaka'], ['plaka', 'athos'], ['ida-west', 'lemnos-south'], ['ida', 'lemnos-south'], ['ida-west', 'athos'], ['lemnos-south', 'athos'], ['ida', 'athos'], ['athos', 'kandili'], ['kandili', 'messapion'], ['athos', 'skopelos'], ['skopelos', 'dirphys'],
  ['skopelos', 'kandili'], ['athos', 'messapion'], ['dirphys', 'kithairon'], ['kithairon', 'arachnaion'], ['arachnaion', 'mycenae'], ['geraneia', 'argos'], ['geraneia', 'mycenae'], ['dirphys', 'geraneia'],
] as const) console.log(`  ${leg(a, b)}`);
for (const id of ['ida', 'ida-west']) {
  const fromTroy = sight(terrain, terrain.highestNear(TROY, 600), stationAt(terrain, id), DEFAULT_NIGHT);
  console.log(`  Troy > ${id}: ${km(fromTroy.metres)} km, blocked ${fromTroy.blocked}, room ${fromTroy.room.toFixed(0)} m`);
}

console.log('\nhow clear must the air be? first broken leg by visibility (km) and fire (m)');
const play = Chain.aeschylus(terrain);
for (const fire of [1, 2, 3, 5, 8, 12]) {
  const cells = [20, 30, 40, 50, 60, 70, 80, 100, 125, 150, 200, 250].map((v) => {
    const c = play.withNight({ fire, visibility: v * 1000 });
    return `${v}:${c.brokenAt < 0 ? `ok ${(c.arrivals.at(-1) as number / 60).toFixed(1)}h` : `leg${c.brokenAt + 1}`}`;
  });
  console.log(`  ${fire} m  ${cells.join('  ')}`);
}
console.log('\nbending of light: does anything change?');
for (const bending of [0, 0.07, 0.13, 0.2, 0.3]) console.log(`  ${bending}: ${play.withNight({ bending }).legs.map((l) => (l.blocked ? 'x' : l.room.toFixed(0))).join(' ')}`);

const all = peaks(terrain);
console.log(`\nfewest fires, from ${all.length} summits`);
for (const goal of ['argos', 'mycenae']) {
  for (const v of [30, 50, 100, 150, 250]) {
    const t0 = performance.now();
    const r = fewestFires(terrain, stationAt(terrain, 'ida-west'), stationAt(terrain, goal), { ...DEFAULT_NIGHT, visibility: v * 1000 }, all);
    console.log(`  to ${goal}, ${v} km: ${r ? `${r.stops.length} fires: ${r.stops.map((s) => `${s.lat.toFixed(3)},${s.lon.toFixed(3)} (${s.height} m)`).join(' > ')}` : 'no way'}  [${(performance.now() - t0).toFixed(0)} ms]`);
  }
}
