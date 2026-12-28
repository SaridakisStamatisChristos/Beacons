import { Terrain } from './geo/terrain.ts';
import type { TerrainMeta } from './geo/terrain.ts';
import type { Place } from './geo/sphere.ts';
import { shed } from './physics/shed.ts';
import type { Shed } from './physics/shed.ts';
import type { Night } from './physics/sight.ts';
import { fewestFires, peaks } from './chain/solver.ts';
import type { Peak, Route } from './chain/solver.ts';

export type Ask =
  | { readonly kind: 'terrain'; readonly meta: TerrainMeta; readonly data: Int16Array }
  | { readonly kind: 'shed'; readonly id: number; readonly at: Place; readonly night: Night }
  | { readonly kind: 'route'; readonly id: number; readonly start: Peak; readonly end: Peak; readonly night: Night };
export type Answer =
  | { readonly kind: 'shed'; readonly id: number; readonly shed: Shed }
  | { readonly kind: 'route'; readonly id: number; readonly route: Route | null };

const port = self as unknown as { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(a: Answer, move?: Transferable[]): void };
let terrain: Terrain | null = null;
let summits: Peak[] | null = null;

port.onmessage = ({ data: ask }) => {
  if (ask.kind === 'terrain') {
    terrain = new Terrain(ask.meta, ask.data);
    return;
  }
  if (!terrain) return;
  if (ask.kind === 'shed') {
    const s = shed(terrain, ask.at, ask.night);
    port.postMessage({ kind: 'shed', id: ask.id, shed: s }, [s.cells.buffer]);
  } else {
    summits ??= peaks(terrain);
    port.postMessage({ kind: 'route', id: ask.id, route: fewestFires(terrain, ask.start, ask.end, ask.night, summits) });
  }
};
