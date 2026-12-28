import type { Chain, Station } from '../chain/chain.ts';
import { EARTH_RADIUS, bearing, destination } from '../geo/sphere.ts';
import { fire } from '../physics/light.ts';
import { WATCHER, profile, sag } from '../physics/sight.ts';
import { km, metres, nameOf } from './words.ts';

const FONT = '"Alegreya Sans", sans-serif';

function fresh(canvas: HTMLCanvasElement): { c: CanvasRenderingContext2D; w: number; h: number; dpr: number } | null {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (!w || !h) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, w, h, dpr };
}

export const STRETCH = 5;

/**
 * What the watchman sees: the real skyline towards the previous fire, found by
 * walking outwards along each column of the picture.
 */
export function drawEye(canvas: HTMLCanvasElement, chain: Chain, leg: number): void {
  const f = fresh(canvas);
  const [from, to] = [chain.stations[leg], chain.stations[leg + 1]] as [Station, Station];
  const s = chain.legs[leg];
  if (!f || !s) return;
  const { c, w, h, dpr } = f;
  const { terrain, night } = chain;
  const field = Math.min(40, Math.max(16, w / 26));
  const across = w / field;
  const up = across * STRETCH;
  const eye = terrain.height(to.lat, to.lon) + WATCHER;
  const drop = (1 - night.bending) / (2 * EARTH_RADIUS);
  const flame = terrain.height(from.lat, from.lon) + fire(night.fire).flameHeight / 2;
  const tilt = (z: number, d: number): number => (Math.atan((z - eye - d * d * drop) / d) * 180) / Math.PI;
  const aim = tilt(flame, s.metres);
  const level = h * 0.46;
  const yOf = (deg: number): number => level - (deg - aim) * up;

  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0a1430');
  sky.addColorStop(0.5, '#1c3160');
  sky.addColorStop(1, '#2a4476');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  let seed = 9;
  const next = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 120; i++) {
    c.fillStyle = `rgba(226,234,255,${0.15 + next() * 0.55})`;
    const r = next() < 0.1 ? 1.1 : 0.6;
    c.fillRect(next() * w, next() * h * 0.62, r, r);
  }

  const cols = Math.min(Math.round(w * dpr), 900);
  const image = document.createElement('canvas');
  image.width = cols;
  image.height = Math.round(h * dpr);
  const ic = image.getContext('2d') as CanvasRenderingContext2D;
  const look = bearing(to, from);
  const furthest = Math.max(60_000, s.metres * 1.25);
  const ky = image.height / h;
  for (let x = 0; x < cols; x++) {
    const toward = look + ((x + 0.5) / cols - 0.5) * field;
    let top = image.height;
    let steepest = -90;
    let d = 300;
    let a = to as { lat: number; lon: number };
    let aAt = 0;
    while (d < furthest && top > 0) {
      const leap = Math.max(4000, d * 0.12);
      const b = destination(to, toward, aAt + leap);
      for (; d <= aAt + leap; d += Math.max(150, d * 0.004)) {
        const k = (d - aAt) / leap;
        const z = terrain.height(a.lat + (b.lat - a.lat) * k, a.lon + (b.lon - a.lon) * k);
        const deg = tilt(z, d);
        if (deg <= steepest) continue;
        steepest = deg;
        const y = Math.max(0, Math.round(yOf(deg) * ky));
        if (y >= top) continue;
        const far = 1 - Math.exp(-d / 60_000);
        const [r, g, bl] = z > 0.5 ? [9 + 34 * far, 16 + 52 * far, 36 + 86 * far] : [16 + 24 * far, 32 + 36 * far, 64 + 56 * far];
        ic.fillStyle = `rgb(${r | 0},${g | 0},${bl | 0})`;
        ic.fillRect(x, y, 1, top - y);
        top = y;
      }
      a = b;
      aAt += leap;
    }
  }
  c.drawImage(image, 0, 0, w, h);

  const [fx, fy] = [w / 2, yOf(aim)];
  c.font = `500 15px ${FONT}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  const say = (text: string, y: number): void => {
    c.strokeStyle = 'rgba(9,18,40,.8)';
    c.lineWidth = 4;
    c.strokeText(text, fx, y);
    c.fillStyle = '#ffffff';
    c.fillText(text, fx, y);
  };
  if (s.seen) {
    const size = Math.min(7, Math.max(1.3, 3.4 - s.magnitude * 0.55));
    const glow = size * 7;
    const g = c.createRadialGradient(fx, fy, 0, fx, fy, glow);
    g.addColorStop(0, 'rgba(255,190,90,.75)');
    g.addColorStop(1, 'rgba(255,120,30,0)');
    c.fillStyle = g;
    c.fillRect(fx - glow, fy - glow, 2 * glow, 2 * glow);
    c.fillStyle = '#fff0c4';
    c.beginPath();
    c.arc(fx, fy, size, 0, Math.PI * 2);
    c.fill();
    say(nameOf(from), fy - glow * 0.5 - 16);
  } else {
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.6;
    c.setLineDash([3, 4]);
    c.beginPath();
    c.arc(fx, fy, 11, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    say(`${nameOf(from)}, ${s.blocked ? 'hidden' : 'too faint'}`, fy - 26);
  }
  canvas.setAttribute('aria-label', `The view from ${nameOf(to)} towards ${nameOf(from)}: ${s.seen ? 'the fire is visible' : s.blocked ? 'the fire is hidden' : 'the fire is too faint to see'}.`);
}

/** The leg from the side. The line of sight is drawn straight, so the Earth's curve shows as a swelling sea. */
export function drawSide(canvas: HTMLCanvasElement, chain: Chain, leg: number): void {
  const f = fresh(canvas);
  const [from, to] = [chain.stations[leg], chain.stations[leg + 1]] as [Station, Station];
  const s = chain.legs[leg];
  if (!f || !s) return;
  const { c, w, h } = f;
  const d = s.metres;
  const pts = profile(chain.terrain, from, to, chain.night, Math.min(700, Math.round(w)));
  const swell = (x: number): number => sag(x, d, chain.night.bending);
  const top = Math.max(...pts.map((p) => Math.max(p.ground, p.line) + swell(p.s)));
  const [padL, padR, padT, padB] = [10, 10, 30, 26];
  const X = (m: number): number => padL + (m / d) * (w - padL - padR);
  const Y = (z: number): number => h - padB - (z / top) * (h - padT - padB);
  c.clearRect(0, 0, w, h);
  const area = (height: (p: (typeof pts)[number]) => number, colour: string): void => {
    c.beginPath();
    c.moveTo(X(0), h);
    for (const p of pts) c.lineTo(X(p.s), Y(height(p) + swell(p.s)));
    c.lineTo(X(d), h);
    c.closePath();
    c.fillStyle = colour;
    c.fill();
  };
  area((p) => p.ground, '#8496bd');
  area(() => 0, '#24427c');
  c.beginPath();
  const [a, b] = [pts[0], pts.at(-1)] as [(typeof pts)[number], (typeof pts)[number]];
  c.moveTo(X(0), Y(a.line));
  const stop = s.blocked ? s.pinch.at / d : 1;
  c.lineTo(X(d * stop), Y(a.line + (b.line - a.line) * stop));
  c.strokeStyle = s.brightness === 'lost' ? '#b9c6e4' : '#ffc566';
  c.lineWidth = 2;
  c.stroke();
  c.font = `500 15px ${FONT}`;
  c.fillStyle = '#eef2fc';
  c.textAlign = 'left';
  c.fillText(nameOf(from), padL, 16);
  c.textAlign = 'right';
  c.fillText(nameOf(to), w - padR, 16);
  c.textAlign = 'center';
  c.fillText(km(d), w / 2, h - 8);
  if (s.blocked) {
    const [x, y] = [X(s.pinch.at), Y(a.line + (b.line - a.line) * stop)];
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.4;
    c.beginPath();
    for (const k of [1, -1]) {
      c.moveTo(x - 5, y - 5 * k);
      c.lineTo(x + 5, y + 5 * k);
    }
    c.stroke();
  }
  canvas.setAttribute('aria-label', `Side view of the leg from ${nameOf(from)} to ${nameOf(to)}, ${km(d)}, ${s.blocked ? 'blocked' : `clear by ${metres(s.room)}`}.`);
}
