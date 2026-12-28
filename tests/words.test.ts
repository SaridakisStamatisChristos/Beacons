import { describe, expect, it } from 'vitest';
import { Chain, DEFAULT_NIGHT, stationNear } from '../src/chain/chain.ts';
import type { Sight } from '../src/physics/sight.ts';
import { sayAir, sayBright, sayFire, sayLeg, sayTime, sayVerdict } from '../src/ui/words.ts';
import { on, sea } from './world.ts';

const base: Sight = { metres: 90_000, clearance: 20, room: 412, pinch: { at: 45_000, ground: 0 }, blocked: false, lux: 1e-6, magnitude: 1, brightness: 'plain', seen: true };

describe('words', () => {
  it('tells time', () => {
    expect([48, 60, 88, 125].map(sayTime)).toEqual(['48 minutes', '1 hour', '1 hour 28 min', '2 hours 5 min']);
  });
  it('explains each way a leg can go', () => {
    expect(sayLeg(base)).toBe('Plain to see, like a star of the Plough. The line of sight clears the ground by 412 m.');
    expect(sayLeg({ ...base, blocked: true, seen: false, clearance: -31 })).toBe('Hidden by the curve of the Earth. The sea stands 31 m too high, 45 km out.');
    expect(sayLeg({ ...base, blocked: true, seen: false, clearance: -31, pinch: { at: 3100, ground: 1700 } })).toBe('Hidden by high ground 3.1 km from the fire. The line of sight passes 31 m too low.');
    expect(sayLeg({ ...base, brightness: 'lost', seen: false, magnitude: 7 })).toContain('fainter than most eyes can find');
  });
  it('ranks brightness from Venus down', () => {
    expect(new Set([-4, -2, 0, 2, 3, 4.5, 6].map(sayBright)).size).toBe(7);
  });
  it('puts a fire in terms of wood', () => {
    expect(sayFire(5)).toMatch(/^5 m wide, flames 7 m high, 5\.9 tonnes/);
    expect(sayFire(1)).toContain('200 kg');
    expect(sayAir(100_000)).toContain('100 km off by day');
  });
  it('gives the verdict', () => {
    const a = { ...on(38, 22.3), height: 500, radius: 5000 };
    const b = { ...on(38, 23), height: 500, radius: 5000 };
    const w = sea([a, b]);
    const c = new Chain(w, [stationNear(w, a), stationNear(w, b)], DEFAULT_NIGHT);
    expect(sayVerdict(c)).toMatch(/^The news gets through\./);
    expect(sayVerdict(c.withNight({ visibility: 10_000 }))).toMatch(/^The news stops at Hill of 5\d\d m\. The air swallows/);
  });
});
