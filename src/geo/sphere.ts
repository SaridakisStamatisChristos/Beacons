/** Great circles on a spherical Earth. Angles in degrees, lengths in metres. */
export interface Place {
  readonly lat: number;
  readonly lon: number;
}

export const EARTH_RADIUS = 6_371_000;
const RAD = Math.PI / 180;

export function distance(a: Place, b: Place): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing at a towards b, 0 to 360. */
export function bearing(a: Place, b: Place): number {
  const dLon = (b.lon - a.lon) * RAD;
  const y = Math.sin(dLon) * Math.cos(b.lat * RAD);
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(dLon);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

export function destination(a: Place, bearingDeg: number, metres: number): Place {
  const d = metres / EARTH_RADIUS;
  const t = bearingDeg * RAD;
  const lat1 = a.lat * RAD;
  const lat = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(t));
  const lon = a.lon * RAD + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat));
  return { lat: lat / RAD, lon: lon / RAD };
}

/** A function giving the point a fraction of the way along the great circle from a to b. */
export function along(a: Place, b: Place): (t: number) => Place {
  const vec = (p: Place): [number, number, number] => {
    const c = Math.cos(p.lat * RAD);
    return [c * Math.cos(p.lon * RAD), c * Math.sin(p.lon * RAD), Math.sin(p.lat * RAD)];
  };
  const [u, v] = [vec(a), vec(b)];
  const w = distance(a, b) / EARTH_RADIUS;
  if (w < 1e-9) return () => a;
  const s = Math.sin(w);
  return (t) => {
    const [p, q] = [Math.sin((1 - t) * w) / s, Math.sin(t * w) / s];
    const [x, y, z] = [p * u[0] + q * v[0], p * u[1] + q * v[1], p * u[2] + q * v[2]];
    return { lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lon: Math.atan2(y, x) / RAD };
  };
}
