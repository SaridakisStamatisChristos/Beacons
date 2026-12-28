import type { Chain, Station } from '../chain/chain.ts';
import { TROY } from '../chain/stations.ts';
import { along } from '../geo/sphere.ts';
import type { Place } from '../geo/sphere.ts';
import type { Terrain } from '../geo/terrain.ts';
import type { Shed } from '../physics/shed.ts';
import { nameOf } from './words.ts';

export interface MapEvents {
  pickStation(i: number): void;
  pickLeg(i: number): void;
  /** Called while a fire is being dragged, and once more when it is let go. */
  drag(i: number, to: Place, done: boolean): void;
}

/** How far the news has travelled: whole part, fires burning after the first; fraction, how far along the next leg. */
export type Progress = number | null;

const FONT = '"Alegreya Sans", sans-serif';
const FLAME = '#ffb03a';

/** The Aegean by moonlight, drawn once. */
function relief(t: Terrain): HTMLCanvasElement {
  const { width: w, height: h, cell, north } = t.meta;
  const shrink = 2;
  const [cw, ch] = [Math.floor(w / shrink), Math.floor(h / shrink)];
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const img = ctx.createImageData(cw, ch);
  const px = img.data;
  const d = t.data;
  const dy = cell * 111_195 * shrink;
  // Moon in the north-west, fairly low.
  const [lx, ly, lz] = [-0.56, 0.5, 0.66];
  for (let y = 0; y < ch; y++) {
    const dx = dy * Math.cos(((north - y * shrink * cell) * Math.PI) / 180);
    for (let x = 0; x < cw; x++) {
      const i = Math.min(h - 1 - shrink, Math.max(shrink, y * shrink)) * w + Math.min(w - 1 - shrink, Math.max(shrink, x * shrink));
      const z = d[i] as number;
      const o = (y * cw + x) * 4;
      let [r, g, b] = [19, 38, 74];
      if (z > 0) {
        const gx = (((d[i + shrink] as number) - (d[i - shrink] as number)) / (2 * dx)) * 2.4;
        const gy = (((d[i - shrink * w] as number) - (d[i + shrink * w] as number)) / (2 * dy)) * 2.4;
        const lit = Math.max(0, (-gx * lx - gy * ly + lz) / Math.sqrt(1 + gx * gx + gy * gy));
        const up = Math.min(1, z / 2000);
        const k = 0.16 + lit * 0.86;
        r = (74 + 66 * up) * k;
        g = (90 + 62 * up) * k;
        b = (112 + 66 * up) * k;
      } else {
        // A thread of surf where the sea meets land.
        const shore = (d[i + shrink] as number) > 0 || (d[i - shrink] as number) > 0 || (d[i + shrink * w] as number) > 0 || (d[i - shrink * w] as number) > 0;
        if (shore) [r, g, b] = [64, 92, 134];
      }
      px[o] = r;
      px[o + 1] = g;
      px[o + 2] = b;
      px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export class NightMap {
  readonly #canvas: HTMLCanvasElement;
  readonly #ctx: CanvasRenderingContext2D;
  readonly #terrain: Terrain;
  readonly #relief: HTMLCanvasElement;
  readonly #events: MapEvents;
  readonly #still: boolean;
  readonly #squeeze: number;
  #shed: HTMLCanvasElement | null = null;
  #chain: Chain;
  #progress: Progress = null;
  #leg = 0;
  #station: number | null = null;
  /** Pixels per degree of latitude, and the place in the middle. */
  #scale = 100;
  #middle: Place = { lat: 39, lon: 24.6 };
  #home = 100;
  #moved = false;
  #frame = 0;
  #size = { w: 1, h: 1, dpr: 1 };

  constructor(canvas: HTMLCanvasElement, terrain: Terrain, chain: Chain, events: MapEvents, still: boolean) {
    this.#canvas = canvas;
    this.#ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.#terrain = terrain;
    this.#relief = relief(terrain);
    this.#events = events;
    this.#still = still;
    this.#chain = chain;
    this.#squeeze = Math.cos((39 * Math.PI) / 180);
    this.#gestures();
    new ResizeObserver(() => this.#resize()).observe(canvas);
    this.#resize();
  }

  set chain(c: Chain) {
    this.#chain = c;
    this.draw();
  }
  set progress(p: Progress) {
    this.#progress = p;
    this.draw();
  }
  select(leg: number, station: number | null): void {
    this.#leg = leg;
    this.#station = station;
    this.draw();
  }

  set shed(s: Shed | null) {
    if (!s) this.#shed = null;
    else {
      const c = document.createElement('canvas');
      c.width = s.width;
      c.height = s.height;
      const ctx = c.getContext('2d') as CanvasRenderingContext2D;
      const img = ctx.createImageData(s.width, s.height);
      s.cells.forEach((v, i) => {
        if (!v) return;
        img.data.set([255, 176, 58, v === 2 ? 118 : 52], i * 4);
      });
      ctx.putImageData(img, 0, 0);
      this.#shed = c;
    }
    this.draw();
  }

  /** Frame the whole chain, with room for its labels. */
  fit(): void {
    const s = this.#chain.stations;
    const lats = s.map((p) => p.lat);
    const lons = s.map((p) => p.lon);
    const [n, u, e, w] = [Math.max(...lats), Math.min(...lats), Math.max(...lons), Math.min(...lons)];
    this.#middle = { lat: (n + u) / 2, lon: (e + w) / 2 };
    const pad = Math.min(56, this.#size.w * 0.13);
    this.#scale = Math.min((this.#size.w - 2 * pad) / Math.max(0.6, (e - w) * this.#squeeze), (this.#size.h - 2 * pad) / Math.max(0.6, n - u));
    this.#home = this.#scale;
    this.#moved = false;
    this.#clamp();
    this.draw();
  }

  zoom(by: number): void {
    this.#zoomAt(by, this.#size.w / 2, this.#size.h / 2);
  }

  #resize(): void {
    const [w, h] = [this.#canvas.clientWidth, this.#canvas.clientHeight];
    if (!w || !h) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    this.#size = { w, h, dpr };
    this.#canvas.width = Math.round(w * dpr);
    this.#canvas.height = Math.round(h * dpr);
    if (this.#moved) this.#clamp();
    else this.fit();
    this.#paint(performance.now());
  }

  #clamp(): void {
    const t = this.#terrain;
    const { w, h } = this.#size;
    // Fill the frame with terrain, unless that would push part of the chain out of it.
    const cover = Math.max(w / ((t.east - t.meta.west) * this.#squeeze), h / (t.meta.north - t.south));
    const least = Math.min(cover, Math.max(this.#home, w / ((t.east - t.meta.west) * this.#squeeze)));
    this.#scale = Math.min(2600, Math.max(least, this.#scale));
    const [hw, hh] = [w / 2 / this.#scale / this.#squeeze, h / 2 / this.#scale];
    const hold = (v: number, lo: number, hi: number): number => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
    this.#middle = { lon: hold(this.#middle.lon, t.meta.west + hw, t.east - hw), lat: hold(this.#middle.lat, t.south + hh, t.meta.north - hh) };
  }

  #xy(p: Place): [number, number] {
    return [this.#size.w / 2 + (p.lon - this.#middle.lon) * this.#squeeze * this.#scale, this.#size.h / 2 - (p.lat - this.#middle.lat) * this.#scale];
  }
  #place(x: number, y: number): Place {
    return { lon: this.#middle.lon + (x - this.#size.w / 2) / this.#scale / this.#squeeze, lat: this.#middle.lat - (y - this.#size.h / 2) / this.#scale };
  }
  #zoomAt(by: number, x: number, y: number): void {
    const before = this.#place(x, y);
    this.#scale *= by;
    this.#moved = true;
    this.#clamp();
    const after = this.#place(x, y);
    this.#middle = { lat: this.#middle.lat + before.lat - after.lat, lon: this.#middle.lon + before.lon - after.lon };
    this.#clamp();
    this.draw();
  }

  draw(): void {
    if (!this.#frame) this.#frame = requestAnimationFrame((t) => this.#paint(t));
  }

  #paint(now: number): void {
    this.#frame = 0;
    const c = this.#ctx;
    const { w, h, dpr } = this.#size;
    const t = this.#terrain;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#13264a';
    c.fillRect(0, 0, w, h);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    const [x0, y0] = this.#xy({ lat: t.meta.north, lon: t.meta.west });
    const [x1, y1] = this.#xy({ lat: t.south, lon: t.east });
    c.drawImage(this.#relief, x0, y0, x1 - x0, y1 - y0);
    if (this.#shed) {
      c.globalCompositeOperation = 'screen';
      c.drawImage(this.#shed, x0, y0, x1 - x0, y1 - y0);
      c.globalCompositeOperation = 'source-over';
    }
    this.#legs();
    this.#fires(now);
    this.#labels();
    const alight = this.#progress !== null && !this.#still && !document.hidden;
    if (alight) this.draw();
  }

  /** Points along a leg, from its start to a fraction of the way. */
  #line(a: Station, b: Station, to = 1): [number, number][] {
    const at = along(a, b);
    return Array.from({ length: 25 }, (_, i) => this.#xy(at((i / 24) * to)));
  }

  #stroke(points: [number, number][], colour: string, width: number, dash: number[] = []): void {
    const c = this.#ctx;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  }

  #legs(): void {
    const { stations, legs } = this.#chain;
    const c = this.#ctx;
    legs.forEach((s, i) => {
      const [a, b] = [stations[i] as Station, stations[i + 1] as Station];
      const line = this.#line(a, b);
      if (i === this.#leg) this.#stroke(line, 'rgba(240,244,255,.28)', 9);
      const colour = s.seen ? (s.brightness === 'plain' ? 'rgba(255,214,150,.8)' : 'rgba(255,214,150,.62)') : '#b9c6e4';
      this.#stroke(line, colour, 1.6, s.seen ? (s.brightness === 'plain' ? [] : [6, 5]) : [2, 6]);
      if (s.blocked) {
        const [x, y] = this.#xy(along(a, b)(s.pinch.at / s.metres));
        c.strokeStyle = '#ffffff';
        c.lineWidth = 2.4;
        c.beginPath();
        for (const k of [1, -1]) {
          c.moveTo(x - 5, y - 5 * k);
          c.lineTo(x + 5, y + 5 * k);
        }
        c.stroke();
      }
    });
    const p = this.#progress;
    if (p === null) return;
    for (let i = 0; i < Math.min(legs.length, Math.ceil(p)); i++) {
      const s = legs[i] as (typeof legs)[number];
      let to = Math.min(1, p - i);
      if (!s.seen) to *= s.blocked ? s.pinch.at / s.metres : 0.55;
      const [a, b] = [stations[i] as Station, stations[i + 1] as Station];
      this.#stroke(this.#line(a, b, to), 'rgba(255,190,90,.35)', 7);
      this.#stroke(this.#line(a, b, to), '#ffe2ad', 2.4);
    }
  }

  #fires(now: number): void {
    const c = this.#ctx;
    const p = this.#progress;
    const { stations, legs } = this.#chain;
    const broken = this.#chain.brokenAt;
    stations.forEach((s, i) => {
      const [x, y] = this.#xy(s);
      const lit = p !== null && i <= Math.floor(p + 1e-9) && (broken < 0 || i <= broken) && i < legs.length + 1;
      if (lit) {
        const flicker = this.#still ? 1 : 1 + 0.12 * Math.sin(now / 90 + i * 2) + 0.08 * Math.sin(now / 37 + i * 5);
        const r = 30 * flicker;
        c.globalCompositeOperation = 'lighter';
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,236,180,.95)');
        g.addColorStop(0.16, 'rgba(255,176,58,.7)');
        g.addColorStop(1, 'rgba(255,110,20,0)');
        c.fillStyle = g;
        c.fillRect(x - r, y - r, 2 * r, 2 * r);
        c.globalCompositeOperation = 'source-over';
      }
      c.beginPath();
      c.arc(x, y, i === this.#station ? 7 : 5, 0, Math.PI * 2);
      c.fillStyle = lit ? '#fff3cf' : i === this.#station ? FLAME : '#0c1833';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = lit ? '#fff3cf' : '#ffd696';
      c.stroke();
    });
    const [tx, ty] = this.#xy(TROY);
    c.fillStyle = '#dfe7fb';
    c.fillRect(tx - 3, ty - 3, 6, 6);
  }

  #labels(): void {
    const c = this.#ctx;
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const taken: [number, number, number, number][] = this.#chain.stations.map((s) => {
      const [x, y] = this.#xy(s);
      return [x - 7, y - 7, x + 7, y + 7];
    });
    const write = (text: string, x: number, y: number, bold: boolean, must: boolean): void => {
      c.font = `${bold ? 700 : 500} ${bold ? 16 : 15}px ${FONT}`;
      const wide = c.measureText(text).width;
      const spots: [number, number][] = [[x + 11, y], [x - 11 - wide, y], [x - wide / 2, y - 18], [x - wide / 2, y + 18], [x + 9, y - 15], [x + 9, y + 15], [x - 9 - wide, y - 15], [x - 9 - wide, y + 15]];
      const free = ([a, b]: [number, number]): boolean =>
        a > 4 && a + wide < this.#size.w - 4 && b > 10 && b < this.#size.h - 10 && taken.every((t) => a > t[2] || a + wide < t[0] || b - 9 > t[3] || b + 9 < t[1]);
      const at = spots.find(free) ?? (must ? spots[0] : undefined);
      if (!at) return;
      taken.push([at[0], at[1] - 9, at[0] + wide, at[1] + 9]);
      c.strokeStyle = 'rgba(9,18,40,.85)';
      c.lineWidth = 4;
      c.strokeText(text, ...at);
      c.fillStyle = bold ? '#ffffff' : '#dfe7fb';
      c.fillText(text, ...at);
    };
    const order = this.#chain.stations.map((s, i) => ({ s, i })).sort((a, b) => Number(b.i === this.#station) - Number(a.i === this.#station));
    for (const { s, i } of order) write(nameOf(s), ...this.#xy(s), i === this.#station, i === this.#station);
    write('Troy', ...this.#xy(TROY), false, false);
  }

  #gestures(): void {
    const el = this.#canvas;
    const held = new Map<number, { x: number; y: number }>();
    let grabbed: number | null = null;
    let travelled = 0;
    const spot = (e: PointerEvent | WheelEvent): { x: number; y: number } => {
      const box = el.getBoundingClientRect();
      return { x: e.clientX - box.x, y: e.clientY - box.y };
    };
    const nearest = (x: number, y: number, within: number): number | null => {
      let best = within;
      let hit: number | null = null;
      this.#chain.stations.forEach((s, i) => {
        const [sx, sy] = this.#xy(s);
        const d = Math.hypot(sx - x, sy - y);
        if (d < best) [best, hit] = [d, i];
      });
      return hit;
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      const p = spot(e);
      held.set(e.pointerId, p);
      travelled = 0;
      // Only the chosen fire can be dragged, so a pan never moves one by accident.
      const near = nearest(p.x, p.y, 26);
      grabbed = held.size === 1 && near !== null && near === this.#station ? near : null;
    });
    el.addEventListener('pointermove', (e) => {
      const was = held.get(e.pointerId);
      if (!was) return;
      const p = spot(e);
      if (held.size === 2) {
        const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
        if (other) {
          const [d0, d1] = [Math.hypot(was.x - other.x, was.y - other.y), Math.hypot(p.x - other.x, p.y - other.y)];
          if (d0 > 10) this.#zoomAt(d1 / d0, (p.x + other.x) / 2, (p.y + other.y) / 2);
        }
        travelled = 99;
      } else {
        travelled += Math.hypot(p.x - was.x, p.y - was.y);
        if (travelled > 6 && grabbed !== null) this.#events.drag(grabbed, this.#place(p.x, p.y), false);
        else if (travelled > 6) {
          this.#moved = true;
          this.#middle = { lat: this.#middle.lat + (p.y - was.y) / this.#scale, lon: this.#middle.lon - (p.x - was.x) / this.#scale / this.#squeeze };
          this.#clamp();
          this.draw();
        }
      }
      held.set(e.pointerId, p);
    });
    const end = (e: PointerEvent): void => {
      const p = held.get(e.pointerId);
      held.delete(e.pointerId);
      if (!p || held.size) return;
      if (grabbed !== null && travelled > 6) this.#events.drag(grabbed, this.#place(p.x, p.y), true);
      else if (travelled <= 6 && e.type === 'pointerup') this.#tap(p.x, p.y, nearest(p.x, p.y, 26));
      grabbed = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      const p = spot(e);
      this.#zoomAt(Math.exp(-e.deltaY * 0.0016), p.x, p.y);
    }, { passive: false });
  }

  #tap(x: number, y: number, station: number | null): void {
    if (station !== null) {
      this.#events.pickStation(station);
      return;
    }
    let best = 18;
    let hit = -1;
    this.#chain.legs.forEach((_, i) => {
      for (const [a, b] of this.#line(this.#chain.stations[i] as Station, this.#chain.stations[i + 1] as Station)) {
        const d = Math.hypot(a - x, b - y);
        if (d < best) [best, hit] = [d, i];
      }
    });
    if (hit >= 0) this.#events.pickLeg(hit);
  }
}
