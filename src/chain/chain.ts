import { along, distance } from '../geo/sphere.ts';
import type { Place } from '../geo/sphere.ts';
import type { Terrain } from '../geo/terrain.ts';
import { sight } from '../physics/sight.ts';
import type { Night, Sight } from '../physics/sight.ts';
import { AESCHYLUS, SITE, SITES } from './stations.ts';

export interface Station extends Place {
  /** A known site, or null for a fire someone placed by hand. */
  readonly site: string | null;
  readonly height: number;
}

export const DEFAULT_NIGHT: Night = { fire: 5, visibility: 100_000, bending: 0.13 };
export const LIMITS = {
  fire: [1, 12], visibility: [10_000, 250_000], bending: [0, 0.3],
} as const;
export const MOST_STATIONS = 24;

/** Minutes for a pile to catch and reach full height. A judgement. */
const CATCH = 8;
/** Minutes before a watchman is sure of what he sees. A judgement. */
const NOTICE = { plain: 2, faint: 10, lost: Infinity } as const;

export const minutesFor = (s: Sight): number => (s.seen ? CATCH + NOTICE[s.brightness] : Infinity);

export function stationAt(terrain: Terrain, id: string): Station {
  const s = SITE.get(id);
  if (!s) throw new Error(`There is no site called ${id}`);
  const { lat, lon, height } = terrain.highestNear(s, s.reach);
  return { site: id, lat, lon, height };
}

/** A fire put down by hand goes to the best ground close by, and takes a known name if it lands on one. */
export function stationNear(terrain: Terrain, p: Place, reach = 1200): Station {
  const top = terrain.highestNear(p, reach);
  for (const s of SITES) {
    const known = stationAt(terrain, s.id);
    if (distance(known, top) < 700) return known;
  }
  return { site: null, ...top };
}

export class Chain {
  readonly terrain: Terrain;
  readonly stations: readonly Station[];
  readonly night: Night;
  readonly legs: readonly Sight[];

  constructor(terrain: Terrain, stations: readonly Station[], night: Night) {
    if (stations.length < 2) throw new RangeError('A chain needs two fires');
    this.terrain = terrain;
    this.stations = stations;
    this.night = night;
    this.legs = stations.slice(1).map((to, i) => sight(terrain, stations[i] as Station, to, night));
  }

  static aeschylus(terrain: Terrain, night: Night = DEFAULT_NIGHT): Chain {
    return new Chain(terrain, AESCHYLUS.map((id) => stationAt(terrain, id)), night);
  }

  /** The first leg that fails, or −1 when the news gets through. */
  get brokenAt(): number {
    return this.legs.findIndex((l) => !l.seen);
  }

  /** Minutes after the first pile is lit when each station sees the fire before it. */
  get arrivals(): number[] {
    let t = 0;
    return [0, ...this.legs.map((l) => (t += minutesFor(l)))];
  }

  get metres(): number {
    return this.legs.reduce((a, l) => a + l.metres, 0);
  }

  withNight(night: Partial<Night>): Chain {
    return new Chain(this.terrain, this.stations, { ...this.night, ...night });
  }

  move(i: number, to: Station): Chain {
    return new Chain(this.terrain, this.stations.map((s, j) => (j === i ? to : s)), this.night);
  }

  remove(i: number): Chain {
    return this.stations.length <= 2 ? this : new Chain(this.terrain, this.stations.filter((_, j) => j !== i), this.night);
  }

  /** Put a fire on high ground near the middle of a leg. */
  insertAfter(i: number): Chain {
    const [a, b] = [this.stations[i], this.stations[i + 1]];
    if (!a || !b || this.stations.length >= MOST_STATIONS) return this;
    const middle = along(a, b)(0.5);
    const s = stationNear(this.terrain, middle, Math.min(25_000, distance(a, b) / 4));
    return new Chain(this.terrain, [...this.stations.slice(0, i + 1), s, ...this.stations.slice(i + 1)], this.night);
  }

  /** Links keep to the part after the #, which browsers do not send to a server. */
  toHash(): string {
    const places = this.stations.map((s) => s.site ?? `${s.lat.toFixed(4)},${s.lon.toFixed(4)}`).join('_');
    const n = this.night;
    return `#c=${places}&f=${n.fire}&v=${Math.round(n.visibility / 1000)}&b=${n.bending}`;
  }

  /** Links come from strangers: anything malformed gives null, never an odd chain. */
  static fromHash(terrain: Terrain, hash: string): Chain | null {
    const q = new URLSearchParams(hash.replace(/^#/, ''));
    const list = q.get('c')?.split('_');
    if (!list || list.length < 2 || list.length > MOST_STATIONS) return null;
    const stations: Station[] = [];
    for (const text of list) {
      if (SITE.has(text)) {
        stations.push(stationAt(terrain, text));
        continue;
      }
      const m = /^(\d{2}(?:\.\d{1,4})?),(\d{2}(?:\.\d{1,4})?)$/.exec(text);
      const p = { lat: Number(m?.[1]), lon: Number(m?.[2]) };
      if (!m || !terrain.contains(p)) return null;
      stations.push({ site: null, ...terrain.highestNear(p, 1) });
    }
    const pick = (key: string, [lo, hi]: readonly [number, number], usual: number, unit = 1): number => {
      const v = Number(q.get(key) ?? NaN) * unit;
      return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : usual;
    };
    return new Chain(terrain, stations, {
      fire: pick('f', LIMITS.fire, DEFAULT_NIGHT.fire),
      visibility: pick('v', LIMITS.visibility, DEFAULT_NIGHT.visibility, 1000),
      bending: pick('b', LIMITS.bending, DEFAULT_NIGHT.bending),
    });
  }
}
