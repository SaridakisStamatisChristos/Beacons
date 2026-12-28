import { describe, expect, it } from 'vitest';
import { along, bearing, destination, distance } from '../src/geo/sphere.ts';
import { pack, unpack } from '../src/geo/terrain.ts';
import { FAINT, brightness, extinction, fire, hazeFor, illuminance, magnitude } from '../src/physics/light.ts';
import { sag, sight, surelyBlocked } from '../src/physics/sight.ts';
import type { Night } from '../src/physics/sight.ts';
import { shed } from '../src/physics/shed.ts';
import { on, sea } from './world.ts';

const night: Night = { fire: 5, visibility: 200_000, bending: 0.13 };

describe('the sphere', () => {
  it('measures known distances', () => {
    expect(distance({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(111_194.9, 0);
    // Athens to Istanbul, about 562 km.
    expect(distance({ lat: 37.9838, lon: 23.7275 }, { lat: 41.0082, lon: 28.9784 }) / 1000).toBeCloseTo(561, -1);
  });
  it('goes out and comes back', () => {
    const a = { lat: 39.7, lon: 26.86 };
    const b = destination(a, 251, 180_000);
    expect(distance(a, b)).toBeCloseTo(180_000, 3);
    expect(bearing(a, b)).toBeCloseTo(251, 6);
    const half = along(a, b)(0.5);
    expect(distance(a, half)).toBeCloseTo(90_000, 3);
    expect(distance(half, b)).toBeCloseTo(90_000, 3);
  });
});

describe('light', () => {
  it('follows Allard’s law', () => {
    expect(illuminance(100, 10, 0)).toBe(1);
    expect(illuminance(100, 10, 1)).toBeCloseTo(1 / Math.E, 12);
  });
  it('puts the star scale where astronomers do', () => {
    expect(magnitude(2.54e-6)).toBeCloseTo(0, 9);
    expect(magnitude(2.54e-8)).toBeCloseTo(5, 9);
    expect(brightness(FAINT * 0.99)).toBe('lost');
  });
  it('means what it says about visibility: a twentieth of the contrast is left', () => {
    for (const v of [10_000, 50_000, 200_000]) expect(Math.exp(-extinction(hazeFor(v), 0) * v)).toBeCloseTo(0.05, 9);
  });
  it('has clearer air higher up', () => expect(extinction(hazeFor(50_000), 2000)).toBeLessThan(extinction(hazeFor(50_000), 0) / 3));
  it('gives a five-metre fire a flame of house height and a hungry appetite', () => {
    const f = fire(5);
    expect(f.flameHeight).toBeGreaterThan(5);
    expect(f.flameHeight).toBeLessThan(10);
    expect(f.tonnesPerHour).toBeGreaterThan(4);
    expect(f.tonnesPerHour).toBeLessThan(8);
    for (let w = 1; w < 12; w += 0.5) expect(fire(w + 0.5).candela).toBeGreaterThan(fire(w).candela);
  });
});

describe('sightlines over an empty sea', () => {
  // Two islands whose tips are h metres high can see each other while their horizons touch.
  const reach = (h1: number, h2: number, bending: number): number => Math.sqrt((2 * 6_371_000) / (1 - bending)) * (Math.sqrt(h1) + Math.sqrt(h2));
  const pair = (km: number, h: number) => {
    const a = on(38.5, 22.3);
    const b = destination(a, 90, km * 1000);
    return { a, b: on(b.lat, b.lon), world: sea([{ ...a, height: h, radius: 3000 }, { ...on(b.lat, b.lon), height: h, radius: 3000 }]) };
  };

  it('agrees with the textbook distance to the horizon', () => {
    const h = 500;
    const limit = reach(h + fire(5).flameHeight / 2, h + 1.7, 0.13) / 1000;
    expect(limit).toBeCloseTo(171.7, 0);
    const near = pair(limit - 3, h);
    const far = pair(limit + 3, h);
    expect(sight(near.world, near.a, near.b, night).blocked).toBe(false);
    const s = sight(far.world, far.a, far.b, night);
    expect(s.blocked).toBe(true);
    expect(s.pinch.ground).toBe(0);
    expect(s.pinch.at / s.metres).toBeCloseTo(0.5, 1);
  });

  it('sees further when the air bends light more', () => {
    const p = pair(172.5, 500);
    expect(sight(p.world, p.a, p.b, { ...night, bending: 0 }).blocked).toBe(true);
    expect(sight(p.world, p.a, p.b, { ...night, bending: 0.25 }).blocked).toBe(false);
    expect(sag(50_000, 100_000, 0)).toBeCloseTo(196.2, 1);
  });

  it('names the hill in the way', () => {
    const a = on(38.5, 22.5);
    const b = on(38.5, 23.5);
    const world = sea([{ ...a, height: 600, radius: 3000 }, { ...b, height: 600, radius: 3000 }, { ...on(38.5, 22.9), height: 900, radius: 4000 }]);
    const s = sight(world, a, b, night);
    expect(s.blocked).toBe(true);
    expect(s.seen).toBe(false);
    expect(s.pinch.at / s.metres).toBeCloseTo(0.4, 1);
    expect(s.pinch.ground).toBeGreaterThan(850);
  });

  it('loses the fire in haze before the hill', () => {
    const p = pair(120, 700);
    expect(sight(p.world, p.a, p.b, night).seen).toBe(true);
    const murky = sight(p.world, p.a, p.b, { ...night, visibility: 15_000 });
    expect(murky.blocked).toBe(false);
    expect(murky.seen).toBe(false);
  });

  it('never rejects a clear view in the quick check', () => {
    const spots = Array.from({ length: 14 }, (_, i) => ({ ...on(37.4 + ((i * 7) % 11) * 0.22, 22.2 + ((i * 5) % 13) * 0.27), height: 150 + ((i * 373) % 1100), radius: 5000 }));
    const world = sea(spots);
    let clear = 0;
    for (const a of spots) {
      for (const b of spots) {
        if (a === b || sight(world, a, b, night).blocked) continue;
        clear += 1;
        expect(surelyBlocked(world, a, b, night)).toBe(false);
      }
    }
    expect(clear).toBeGreaterThan(20);
  });

  it('paints a map of who can see the fire that matches single sightlines', () => {
    const a = on(38.6, 23.9);
    const world = sea([{ ...a, height: 800, radius: 6000 }, { ...on(38.9, 24.4), height: 700, radius: 9000 }, { ...on(38.2, 23.2), height: 500, radius: 8000 }]);
    const map = shed(world, a, night);
    let [same, all] = [0, 0];
    for (let y = 5; y < map.height; y += 7) {
      for (let x = 5; x < map.width; x += 7) {
        const p = { lat: 40 - (y + 0.5) * (4 / 300), lon: 22 + (x + 0.5) * (4 / 300) };
        if (distance(a, p) < 2000) continue;
        all += 1;
        if ((map.cells[y * map.width + x] as number) > 0 === sight(world, a, p, night).seen) same += 1;
      }
    }
    expect(same / all).toBeGreaterThan(0.95);
  });
});

it('packs terrain without losing a metre', () => {
  const d = Int16Array.from({ length: 600 }, (_, i) => (i * 7919) % 2600);
  expect(unpack(pack(d, 30), 30)).toEqual(d);
});
