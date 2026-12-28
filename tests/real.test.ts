import { describe, expect, it } from 'vitest';
import { hasTerrain, loadTerrain } from '../scripts/load.ts';
import { Chain, DEFAULT_NIGHT, stationAt } from '../src/chain/chain.ts';
import { fewestFires, peaks } from '../src/chain/solver.ts';
import { SITES } from '../src/chain/stations.ts';
import { sight } from '../src/physics/sight.ts';

const terrain = hasTerrain() ? loadTerrain() : null;
const real = terrain?.meta.source.startsWith('Copernicus') ?? false;

it('has the real terrain when the site is being published', () => {
  if (process.env.CI) expect(real).toBe(true);
});

/** Every claim the page makes about real mountains is checked here. */
describe.runIf(real)('the play on real ground', () => {
  const t = terrain as NonNullable<typeof terrain>;
  const see = (a: string, b: string, night = DEFAULT_NIGHT) => sight(t, stationAt(t, a), stationAt(t, b), night);

  it.each(SITES.map((s) => [s.name, s] as const))('finds %s at its surveyed height', (_, s) => {
    const h = stationAt(t, s.id).height;
    expect(h).toBeLessThan(s.height + 15);
    expect(h).toBeGreaterThan(s.height - 40);
  });

  it('gets the news to Argos on a clear night, in about an hour and a half', () => {
    const c = Chain.aeschylus(t);
    expect(c.legs.map((l) => l.blocked)).toEqual(Array(8).fill(false));
    expect(c.brokenAt).toBe(-1);
    const minutes = c.arrivals.at(-1) as number;
    expect(minutes).toBeGreaterThan(75);
    expect(minutes).toBeLessThan(105);
  });

  it('hides the summit of Ida from Lemnos, but not its western shoulder', () => {
    const summit = see('ida', 'lemnos');
    expect(summit.blocked).toBe(true);
    expect(summit.pinch.at).toBeGreaterThan(2000);
    expect(summit.pinch.at).toBeLessThan(4500);
    expect(see('ida-west', 'lemnos').blocked).toBe(false);
    // Not a matter of how the air bends.
    expect(see('ida', 'lemnos', { ...DEFAULT_NIGHT, bending: 0.3 }).blocked).toBe(true);
    expect(see('ida-west', 'lemnos', { ...DEFAULT_NIGHT, bending: 0 }).blocked).toBe(false);
  });

  it('clears the long leap from Athos by more than a kilometre', () => {
    const leap = see('athos', 'dirphys');
    expect(leap.metres / 1000).toBeCloseTo(175, -0.5);
    expect(leap.room).toBeGreaterThan(1000);
    expect(see('athos', 'dirphys', { ...DEFAULT_NIGHT, visibility: 30_000 }).brightness).toBe('lost');
  });

  it('shows Arachnaion to Argos but not to Mycenae', () => {
    expect(see('arachnaion', 'argos').seen).toBe(true);
    const m = see('arachnaion', 'mycenae');
    expect(m.blocked).toBe(true);
    expect(m.metres - m.pinch.at).toBeLessThan(3000);
  });

  it('finds a shorter chain than the play’s', () => {
    const all = peaks(t);
    expect(all.length).toBeGreaterThan(150);
    const r = fewestFires(t, stationAt(t, 'ida-west'), stationAt(t, 'argos'), DEFAULT_NIGHT, all);
    expect(r?.stops.length).toBeLessThan(9);
    r?.stops.slice(1).forEach((s, i) => expect(sight(t, r.stops[i] as typeof s, s, DEFAULT_NIGHT).seen).toBe(true));
  });
});
