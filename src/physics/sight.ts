import { EARTH_RADIUS, along, distance } from '../geo/sphere.ts';
import type { Place } from '../geo/sphere.ts';
import type { Terrain } from '../geo/terrain.ts';
import { brightness, extinction, fire, hazeFor, illuminance, magnitude } from './light.ts';
import type { Brightness } from './light.ts';

/** What the night is like, and how big the fires are. */
export interface Night {
  /** Width of each fire, metres. */
  readonly fire: number;
  /** How far one could see by day at sea level, metres. */
  readonly visibility: number;
  /** How much air bends light along the Earth's curve: 0 not at all, 0.13 on an ordinary day. */
  readonly bending: number;
}

export const WATCHER = 1.7;
/** Ground this close to either end is ignored: fire and watcher stand on the brow. */
const DOORSTEP = 300;
const STEP = 120;
/** Ground this close to either end belongs to the mountain one stands on. */
const SLOPE = 4000;

/** Height lost to the curve of the Earth at distance s along a line of length d. */
export const sag = (s: number, d: number, bending: number): number => ((s * (d - s)) / (2 * EARTH_RADIUS)) * (1 - bending);

export interface Sight {
  readonly metres: number;
  /** The least gap between the line and the ground; negative when something is in the way. */
  readonly clearance: number;
  /** Where that is: metres from the fire, and the height of the ground there. */
  readonly pinch: { readonly at: number; readonly ground: number };
  /** How far the line passes above the ground out in the middle, away from both slopes. */
  readonly room: number;
  readonly blocked: boolean;
  readonly lux: number;
  readonly magnitude: number;
  readonly brightness: Brightness;
  /** Blocked beats bright: only this says whether the message gets through. */
  readonly seen: boolean;
}

/** Can someone standing at `to` see a fire burning at `from`? */
export function sight(terrain: Terrain, from: Place, to: Place, night: Night): Sight {
  const d = distance(from, to);
  const f = fire(night.fire);
  const a = terrain.height(from.lat, from.lon) + f.flameHeight / 2;
  const b = terrain.height(to.lat, to.lon) + WATCHER;
  const haze = hazeFor(night.visibility);
  const at = along(from, to);
  const n = Math.max(2, Math.ceil(d / STEP));
  const ds = d / n;
  let clearance = Infinity;
  let room = Infinity;
  let pinch = { at: d / 2, ground: 0 };
  let depth = 0;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * ds;
    const line = a + ((b - a) * s) / d - sag(s, d, night.bending);
    depth += extinction(haze, line) * ds;
    if (s < DOORSTEP || d - s < DOORSTEP) continue;
    const p = at(s / d);
    const ground = terrain.height(p.lat, p.lon);
    if (s > SLOPE && d - s > SLOPE) room = Math.min(room, line - ground);
    if (line - ground < clearance) {
      clearance = line - ground;
      pinch = { at: s, ground };
    }
  }
  const lux = illuminance(f.candela, Math.max(d, 1), depth);
  const blocked = clearance < 0;
  const how = brightness(lux);
  return { metres: d, clearance, room: Number.isFinite(room) ? room : clearance, pinch, blocked, lux, magnitude: magnitude(lux), brightness: how, seen: !blocked && how !== 'lost' };
}

/** A quick, coarse no. Any sampled ground above the line is a real obstacle, so this never rejects a clear view. */
export function surelyBlocked(terrain: Terrain, from: Place, to: Place, night: Night): boolean {
  const d = distance(from, to);
  const a = terrain.height(from.lat, from.lon) + fire(night.fire).flameHeight / 2;
  const b = terrain.height(to.lat, to.lon) + WATCHER;
  const middle = (a + b) / 2 - sag(d / 2, d, night.bending);
  if (middle < 0) return true;
  const at = along(from, to);
  const n = Math.floor(d / 900);
  for (let i = 1; i < n; i++) {
    const s = (i / n) * d;
    if (s < DOORSTEP || d - s < DOORSTEP) continue;
    const p = at(i / n);
    if (terrain.height(p.lat, p.lon) > a + ((b - a) * i) / n - sag(s, d, night.bending)) return true;
  }
  return false;
}

/** Heights along a leg for drawing: ground, and the line of sight, both on a curved Earth. */
export function profile(terrain: Terrain, from: Place, to: Place, night: Night, points: number): { s: number; ground: number; line: number }[] {
  const d = distance(from, to);
  const a = terrain.height(from.lat, from.lon) + fire(night.fire).flameHeight / 2;
  const b = terrain.height(to.lat, to.lon) + WATCHER;
  const at = along(from, to);
  const per = Math.max(1, Math.ceil(d / points / STEP));
  return Array.from({ length: points + 1 }, (_, i) => {
    const s = (i / points) * d;
    let ground = 0;
    // Keep the highest ground in each slice, so that no ridge falls between two points.
    for (let j = 0; j < per; j++) {
      const t = Math.min(1, Math.max(0, (i + (j + 0.5) / per - 0.5) / points));
      const p = at(t);
      ground = Math.max(ground, terrain.height(p.lat, p.lon));
    }
    return { s, ground, line: a + ((b - a) * s) / d - sag(s, d, night.bending) };
  });
}
