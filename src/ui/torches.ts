import type { Signal } from '../chain/polybius.ts';

/** Two screens on a dark ridge, with up to five torches showing above each. */
export function drawTorches(canvas: HTMLCanvasElement, signal: Signal | null, now: number): void {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (!w || !h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0a1430');
  sky.addColorStop(1, '#2a4476');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const ground = h * 0.78;
  c.fillStyle = '#0a1328';
  c.beginPath();
  c.moveTo(0, h);
  for (let x = 0; x <= w; x += 6) c.lineTo(x, ground + 7 * Math.sin(x / 47) + 4 * Math.sin(x / 19) + (Math.abs(x - w / 2) / w) * 16);
  c.lineTo(w, h);
  c.fill();
  const half = w * 0.36;
  const gap = half / 5;
  for (const [side, count] of [[0, signal?.left ?? 0], [1, signal?.right ?? 0]] as const) {
    const x0 = side ? w - w * 0.07 - half : w * 0.07;
    c.fillStyle = '#26375f';
    c.fillRect(x0, ground - 30, half, 42);
    for (let i = 0; i < count; i++) {
      const x = x0 + gap * (i + 0.5);
      const y = ground - 58 + (now ? 1.5 * Math.sin(now / 130 + i * 2 + side) : 0);
      const r = 26;
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,240,196,1)');
      g.addColorStop(0.2, 'rgba(255,176,58,.75)');
      g.addColorStop(1, 'rgba(255,110,20,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#6b4a2c';
      c.fillRect(x - 1.5, y + 6, 3, 23);
    }
  }
}
