import { Terrain } from '../src/geo/terrain.ts';

/** A small invented sea, 4° by 3°, with cone-shaped islands wherever a test wants them. */
export function sea(cones: { lat: number; lon: number; height: number; radius: number }[] = []): Terrain {
  const [west, north, cell, width, height] = [22, 40, 1 / 300, 1200, 900];
  const data = new Int16Array(width * height);
  for (const c of cones) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dy = (north - (y + 0.5) * cell - c.lat) * 111_195;
        const dx = (west + (x + 0.5) * cell - c.lon) * 111_195 * Math.cos((c.lat * Math.PI) / 180);
        const h = Math.round(c.height * (1 - Math.hypot(dx, dy) / c.radius));
        const i = y * width + x;
        if (h > (data[i] as number)) data[i] = h;
      }
    }
  }
  return new Terrain({ west, north, cell, width, height, source: 'invented', credit: '' }, data);
}
/** The centre of a cell, so that a cone's tip lands exactly on it. */
export const on = (lat: number, lon: number): { lat: number; lon: number } => ({
  lat: 40 - (Math.floor((40 - lat) * 300) + 0.5) / 300, lon: 22 + (Math.floor((lon - 22) * 300) + 0.5) / 300,
});
