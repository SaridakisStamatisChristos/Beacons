import type { Chain, Station } from '../chain/chain.ts';
import { SITE } from '../chain/stations.ts';
import { fire } from '../physics/light.ts';
import type { Sight } from '../physics/sight.ts';

/** Every sentence that depends on a number, kept apart from the page so it can be tested. */
export const km = (m: number): string => `${m < 9950 ? (m / 1000).toFixed(1) : Math.round(m / 1000)} km`;
export const metres = (m: number): string => `${Math.round(m).toLocaleString('en-GB')} m`;

export const nameOf = (s: Station): string => (s.site ? (SITE.get(s.site)?.name ?? 'Fire') : `Hill of ${metres(s.height)}`);

export function sayTime(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (!h) return `${m} minutes`;
  return `${h} hour${h === 1 ? '' : 's'}${rest ? ` ${rest} min` : ''}`;
}

/** What a light of this magnitude would pass for in the sky. */
export function sayBright(magnitude: number): string {
  if (magnitude < -3.8) return 'brighter than Venus';
  if (magnitude < -1.5) return 'brighter than any star';
  if (magnitude < 0.6) return 'like one of the brightest stars';
  if (magnitude < 2.3) return 'like a star of the Plough';
  if (magnitude < 3.4) return 'like a middling star';
  if (magnitude < 4.9) return 'like a faint star';
  return 'fainter than most eyes can find';
}

export function sayLeg(s: Sight): string {
  if (s.blocked) {
    const by = metres(Math.max(1, -s.clearance));
    if (s.pinch.ground < 3) return `Hidden by the curve of the Earth. The sea stands ${by} too high, ${km(s.pinch.at)} out.`;
    return `Hidden by high ground ${km(s.pinch.at)} from the fire. The line of sight passes ${by} too low.`;
  }
  if (s.brightness === 'lost') return `Nothing stands in the way, but too little light gets through the air. It would look ${sayBright(s.magnitude)}.`;
  const clear = `The line of sight clears the ground by ${metres(s.room)}.`;
  if (s.brightness === 'faint') return `Just visible, ${sayBright(s.magnitude)}, to someone who knows where to look. ${clear}`;
  return `Plain to see, ${sayBright(s.magnitude)}. ${clear}`;
}

export const sayLegShort = (s: Sight): string => (s.blocked ? 'hidden' : s.brightness === 'lost' ? 'too faint' : s.brightness === 'faint' ? 'just visible' : 'plain');

export function sayFire(width: number): string {
  const f = fire(width);
  const wood = f.tonnesPerHour < 1 ? `${Math.round(f.tonnesPerHour * 10) * 100} kg` : `${f.tonnesPerHour.toFixed(f.tonnesPerHour < 10 ? 1 : 0)} tonnes`;
  return `${width} m wide, flames ${f.flameHeight.toFixed(0)} m high, ${wood} of wood an hour`;
}

export function sayAir(visibility: number): string {
  const v = visibility / 1000;
  const how = v < 20 ? 'Hazy' : v < 45 ? 'Ordinary summer air' : v < 90 ? 'Clear' : v < 160 ? 'Very clear, after rain or a north wind' : 'About as clear as air gets';
  return `${how}: hills visible ${Math.round(v)} km off by day`;
}

/** The verdict on a whole chain. */
export function sayVerdict(c: Chain): string {
  const bad = c.brokenAt;
  const first = nameOf(c.stations[0] as Station);
  const last = nameOf(c.stations.at(-1) as Station);
  if (bad < 0) {
    return `The news gets through. ${last} sees it ${sayTime(c.arrivals.at(-1) as number)} after the pile is lit on ${first}, ${km(c.metres)} away along the chain.`;
  }
  const [a, b] = [nameOf(c.stations[bad] as Station), nameOf(c.stations[bad + 1] as Station)];
  const leg = c.legs[bad] as Sight;
  return `The news stops at ${a}. ${leg.blocked ? (leg.pinch.ground < 3 ? 'The curve of the Earth hides' : 'High ground hides') : 'The air swallows'} its fire from ${b}.`;
}
