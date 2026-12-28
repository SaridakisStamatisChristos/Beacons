import { describe, expect, it } from 'vitest';
import { Chain, DEFAULT_NIGHT, stationNear } from '../src/chain/chain.ts';
import { TABLETS, decode, encode, minutesToSend, spacing, toGreek } from '../src/chain/polybius.ts';
import { fewestFires, peaks } from '../src/chain/solver.ts';
import { sight } from '../src/physics/sight.ts';
import { on, sea } from './world.ts';

const night = { ...DEFAULT_NIGHT, visibility: 150_000 };
const island = (lat: number, lon: number, height: number) => ({ ...on(lat, lon), height, radius: 5000 });

describe('a chain', () => {
  const spots = [island(38, 22.3, 500), island(38.2, 23, 500), island(38, 23.8, 500)];
  const world = sea(spots);
  const stations = spots.map((p) => stationNear(world, p));
  const chain = new Chain(world, stations, night);

  it('passes the news on, leg after leg', () => {
    expect(chain.brokenAt).toBe(-1);
    expect(chain.arrivals).toHaveLength(3);
    expect(chain.arrivals[2]).toBeGreaterThan(chain.arrivals[1] as number);
  });
  it('stops at the first fire nobody sees', () => {
    const dim = chain.withNight({ visibility: 12_000 });
    expect(dim.brokenAt).toBe(0);
    expect(dim.arrivals[1]).toBe(Infinity);
  });
  it('can be rebuilt, but never below two fires', () => {
    expect(chain.remove(1).stations).toHaveLength(2);
    expect(chain.remove(1).remove(0).stations).toHaveLength(2);
    expect(chain.remove(1).insertAfter(0).stations).toHaveLength(3);
  });
  it('survives being sent as a link', () => {
    const again = Chain.fromHash(world, chain.toHash());
    expect(again?.stations.map((s) => s.height)).toEqual(chain.stations.map((s) => s.height));
    expect(again?.night).toEqual(chain.night);
    expect(again?.legs.map((l) => l.seen)).toEqual(chain.legs.map((l) => l.seen));
  });
  it('drops links that make no sense', () => {
    for (const bad of ['', '#c=', '#c=ida', '#c=38.0,22.3_99.9,22.3', '#c=__proto__x_constructor', `#c=${'38.1,22.3_'.repeat(40)}38.1,22.3`]) {
      expect(Chain.fromHash(world, bad), bad).toBeNull();
    }
    expect(Chain.fromHash(world, '#c=38.1,22.3_38.2,23&f=9999&v=-4&b=x')?.night).toEqual({ fire: 12, visibility: 10_000, bending: 0.13 });
  });
});

describe('the fewest fires', () => {
  it('finds a way round, and every leg of it works', () => {
    // A wall of a mountain stands between start and end; the way round is by sea.
    const spots = [island(38, 22.4, 400), island(38, 24, 400), { ...on(38, 23.2), height: 2500, radius: 30_000 }, island(38.9, 23.2, 600), island(39.2, 22.5, 300)];
    const world = sea(spots);
    const found = peaks(world);
    expect(found.length).toBeGreaterThanOrEqual(5);
    const [a, b] = [spots[0], spots[1]] as [(typeof spots)[0], (typeof spots)[0]];
    expect(sight(world, a, b, night).blocked).toBe(true);
    const r = fewestFires(world, a, b, night, found);
    expect(r?.stops).toHaveLength(3);
    r?.stops.slice(1).forEach((s, i) => expect(sight(world, r.stops[i] as typeof s, s, night).seen).toBe(true));
  });
  it('says so when there is no way', () => {
    const [a, b] = [island(37.5, 22.2, 200), island(39.8, 25.8, 200)];
    expect(fewestFires(sea([a, b]), a, b, night, [])).toBeNull();
  });
});

describe('the torch code', () => {
  it('sends kappa as Polybius does: two on the left, five on the right', () => {
    expect(encode('κ')).toEqual([{ letter: 'Κ', left: 2, right: 5 }]);
  });
  it('knows 24 letters and reads back what it sends', () => {
    const all = TABLETS.join('');
    expect(all).toHaveLength(24);
    expect(decode(encode(all))).toBe(all);
  });
  it('takes accents, final sigma and Latin letters', () => {
    expect(toGreek('Τροία ἑάλω')).toBe('ΤΡΟΙΑΕΑΛΩ');
    expect(toGreek('ς')).toBe('Σ');
    expect(toGreek('Troy fell 123!')).toBe('ΤΡΟΥΦΕΛΛ');
    expect(toGreek('Thebes')).toBe('ΘΕΒΕΣ');
    expect(toGreek('constructor __proto__')).toBe('ΚΟΝΣΤΡΥΚΤΟΡΠΡΟΤΟ');
  });
  it('needs torches far apart to be read from far away', () => {
    expect(spacing(100_000)).toBeCloseTo(87.3, 1);
    expect(minutesToSend(10, 8)).toBe(17);
    expect(minutesToSend(0, 8)).toBe(0);
  });
});
