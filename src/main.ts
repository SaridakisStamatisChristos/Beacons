import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/greek-400.css';
import '@fontsource/alegreya-sans/greek-700.css';
import '@fontsource-variable/alegreya';
import './ui/style.css';
import { Chain, DEFAULT_NIGHT, LIMITS, MOST_STATIONS, stationAt, stationNear } from './chain/chain.ts';
import type { Station } from './chain/chain.ts';
import { encode, minutesToSend, spacing } from './chain/polybius.ts';
import { SITE, SITES } from './chain/stations.ts';
import { distance } from './geo/sphere.ts';
import { Terrain, unpack } from './geo/terrain.ts';
import type { TerrainMeta } from './geo/terrain.ts';
import { NightMap } from './ui/map.ts';
import { drawTorches } from './ui/torches.ts';
import { drawEye, drawSide } from './ui/views.ts';
import { km, metres, nameOf, sayAir, sayFire, sayLeg, sayLegShort, sayTime, sayVerdict } from './ui/words.ts';
import type { Answer, Ask } from './worker.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

async function loadTerrain(): Promise<Terrain> {
  const [meta, res] = await Promise.all([
    fetch('./terrain.json').then((r) => (r.ok ? (r.json() as Promise<TerrainMeta>) : Promise.reject(new Error(`terrain.json: ${r.status}`)))),
    fetch('./terrain.bin.gz'),
  ]);
  if (!res.ok || !res.body) throw new Error(`terrain.bin.gz: ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  const reader = res.body.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    parts.push(r.value as Uint8Array<ArrayBuffer>);
    got += r.value.length;
    if (total) $('loading').textContent = `Raising the mountains… ${Math.min(99, Math.round((got / total) * 100))}%`;
  }
  const blob = new Blob(parts);
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  // Some servers unpack .gz files on the way out, so look before unpacking.
  const zipped = head[0] === 0x1f && head[1] === 0x8b;
  const raw = await (zipped ? new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))) : new Response(blob)).arrayBuffer();
  return new Terrain(meta, unpack(new Int16Array(raw), meta.width));
}

function start(terrain: Terrain): void {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const ask = (a: Ask): void => worker.postMessage(a);
  ask({ kind: 'terrain', meta: terrain.meta, data: terrain.data });

  let chain = Chain.fromHash(terrain, location.hash) ?? Chain.aeschylus(terrain);
  let leg = 0;
  let picked: number | null = null;
  let shedOn = false;
  let shedAsk = 0;
  let routeAsk = 0;
  let run = 0;
  let views = 0;

  const map = new NightMap($<HTMLCanvasElement>('map'), terrain, chain, {
    pickStation: (i) => pick(picked === i ? null : i),
    pickLeg: (i) => showLeg(i),
    drag: (i, to, done) => {
      if (!terrain.contains(to)) return;
      change(chain.move(i, done ? stationNear(terrain, to) : { site: null, ...to, height: terrain.height(to.lat, to.lon) }), done);
    },
  }, still);

  /** A new chain, or the same one on a different night. */
  function change(next: Chain, settled = true): void {
    if (run) putOut();
    chain = next;
    leg = Math.min(leg, chain.legs.length - 1);
    if (picked !== null) picked = Math.min(picked, chain.stations.length - 1);
    map.chain = chain;
    map.progress = null;
    map.select(leg, picked);
    if (!settled) return;
    $('verdict').textContent = 'Will the news reach the far end? Light the first fire.';
    show();
    card();
    askShed();
    history.replaceState(null, '', chain.toHash());
  }

  // ---- the run --------------------------------------------------------------

  function putOut(): void {
    cancelAnimationFrame(run);
    run = 0;
    $('light').textContent = 'Light the first fire';
  }

  function light(): void {
    putOut();
    pick(null);
    const last = chain.brokenAt < 0 ? chain.legs.length : chain.brokenAt + 1;
    const arrive = chain.arrivals;
    const pace = 1250;
    const t0 = performance.now();
    let spoken = -1;
    $('light').textContent = 'Put it out';
    const finish = (): void => {
      putOut();
      map.progress = chain.brokenAt < 0 ? last : last - 1e-6;
      $('verdict').textContent = sayVerdict(chain);
      $('light').textContent = 'Light it again';
      if (chain.brokenAt >= 0) showLeg(chain.brokenAt);
    };
    const step = (now: number): void => {
      const p = still ? last : Math.min(last, Math.max(0, now - t0) / pace);
      if (p >= last) {
        finish();
        return;
      }
      // Light is instant; it is the catching and the noticing that take the time.
      const whole = Math.floor(p);
      map.progress = whole + Math.min(1, Math.max(0, (p - whole - 0.35) / 0.65)) * 0.9999;
      if (whole !== spoken) {
        spoken = whole;
        $('verdict').textContent = whole ? `${nameOf(chain.stations[whole] as Station)} is burning, ${sayTime(arrive[whole] as number)} in.` : `The pile is lit: ${nameOf(chain.stations[0] as Station)}.`;
      }
      run = requestAnimationFrame(step);
    };
    run = requestAnimationFrame(step);
  }
  $('light').addEventListener('click', () => {
    if (run) {
      putOut();
      map.progress = null;
      $('verdict').textContent = 'Dark again.';
    } else light();
  });

  // ---- one leg ----------------------------------------------------------------

  function showLeg(i: number): void {
    leg = i;
    map.select(leg, picked);
    show();
  }

  function show(): void {
    const s = chain.legs[leg];
    const [a, b] = [chain.stations[leg], chain.stations[leg + 1]];
    if (!s || !a || !b) return;
    $('leg-title').textContent = `${nameOf(a)} to ${nameOf(b)}, ${km(s.metres)}`;
    $('leg-says').textContent = sayLeg(s);
    $<HTMLButtonElement>('prev').disabled = leg === 0;
    $<HTMLButtonElement>('next').disabled = leg === chain.legs.length - 1;
    $('fire-says').textContent = sayFire(chain.night.fire);
    $('air-says').textContent = sayAir(chain.night.visibility);
    $<HTMLInputElement>('fire').value = String(chain.night.fire);
    $<HTMLInputElement>('air').value = String(airToSlider(chain.night.visibility));
    $('list').replaceChildren(...chain.legs.map((l, i) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-current', String(i === leg));
      const [name, far, how] = ['span', 'span', 'small'].map((t) => document.createElement(t)) as [HTMLElement, HTMLElement, HTMLElement];
      name.textContent = `${nameOf(chain.stations[i] as Station)} to ${nameOf(chain.stations[i + 1] as Station)}`;
      far.textContent = km(l.metres);
      how.textContent = sayLegShort(l).replace(/^./, (x) => x.toUpperCase());
      how.className = l.seen ? '' : 'bad';
      button.append(name, far, how);
      button.addEventListener('click', () => showLeg(i));
      li.append(button);
      return li;
    }));
    torchWords();
    cancelAnimationFrame(views);
    views = requestAnimationFrame(() => {
      drawEye($<HTMLCanvasElement>('eye'), chain, leg);
      drawSide($<HTMLCanvasElement>('side'), chain, leg);
    });
  }
  $('prev').addEventListener('click', () => showLeg(leg - 1));
  $('next').addEventListener('click', () => showLeg(leg + 1));
  let width = innerWidth;
  addEventListener('resize', () => {
    // Phones fire this whenever the address bar slides away; only a new width matters.
    if (innerWidth !== width) show();
    width = innerWidth;
  });

  // ---- one fire -----------------------------------------------------------------

  function pick(i: number | null): void {
    picked = i;
    if (i === null) shedOn = false;
    if (i !== null) leg = Math.min(i, chain.legs.length - 1);
    map.select(leg, picked);
    show();
    card();
    askShed();
  }

  function askShed(): void {
    shedAsk += 1;
    const s = picked === null ? undefined : chain.stations[picked];
    if (!shedOn || !s) {
      map.shed = null;
      return;
    }
    ask({ kind: 'shed', id: shedAsk, at: { lat: s.lat, lon: s.lon }, night: chain.night });
  }

  function card(): void {
    const el = $('card');
    const s = picked === null ? undefined : chain.stations[picked];
    el.hidden = !s;
    if (!s || picked === null) return;
    const i = picked;
    const known = s.site ? SITE.get(s.site) : undefined;
    const make = (tag: string, text: string): HTMLElement => {
      const e = document.createElement(tag);
      e.textContent = text;
      return e;
    };
    const button = (text: string, act: () => void, pressed?: boolean): HTMLButtonElement => {
      const b = make('button', text) as HTMLButtonElement;
      b.type = 'button';
      if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
      b.addEventListener('click', act);
      return b;
    };
    const row = (...children: HTMLElement[]): HTMLElement => {
      const d = document.createElement('div');
      d.className = 'row';
      d.append(...children);
      return d;
    };
    const close = button('×', () => pick(null));
    close.className = 'close';
    close.setAttribute('aria-label', 'Close');
    const rivals = known ? SITES.filter((r) => r.group === known.group && r.id !== known.id) : [];
    el.replaceChildren(
      make('h3', `${nameOf(s)}${known ? `, ${metres(known.height)}` : ''}`),
      make('p', known ? known.note : 'A fire of your own. Drag it on the map and it settles on the highest ground nearby.'),
      ...(rivals.length ? [row(...rivals.map((r) => button(`Try ${r.name}`, () => change(chain.move(i, stationAt(terrain, r.id))))))] : []),
      row(
        button('Who can see it?', () => {
          shedOn = !shedOn;
          card();
          askShed();
        }, shedOn),
        ...(i < chain.stations.length - 1 && chain.stations.length < MOST_STATIONS ? [button('Add a fire after it', () => {
          const next = chain.insertAfter(i);
          picked = i + 1;
          change(next);
        })] : []),
        ...(chain.stations.length > 2 ? [button('Remove it', () => {
          const next = chain.remove(i);
          picked = null;
          change(next);
        })] : []),
      ),
      close,
    );
  }

  // ---- the night ------------------------------------------------------------------

  // Visibility runs over a wide range, so the slider moves by ratios.
  const [airLow, airHigh] = LIMITS.visibility;
  function airToSlider(v: number): number {
    return Math.round((Math.log(v / airLow) / Math.log(airHigh / airLow)) * 100);
  }
  const sliderToAir = (x: number): number => Math.round((airLow * (airHigh / airLow) ** (x / 100)) / 1000) * 1000;
  $('fire').addEventListener('input', () => change(chain.withNight({ fire: Number($<HTMLInputElement>('fire').value) })));
  $('air').addEventListener('input', () => change(chain.withNight({ visibility: sliderToAir(Number($<HTMLInputElement>('air').value)) })));

  // ---- whole chains -----------------------------------------------------------------

  const use = (next: Chain, words: string): void => {
    leg = 0;
    picked = null;
    shedOn = false;
    change(next);
    map.fit();
    $('status').textContent = words;
  };
  $('aeschylus').addEventListener('click', () => use(Chain.aeschylus(terrain, chain.night), 'The chain is as Aeschylus gives it.'));
  $('fewest').addEventListener('click', () => {
    routeAsk += 1;
    $('status').textContent = 'Trying every summit…';
    const [a, b] = [chain.stations[0], chain.stations.at(-1)] as [Station, Station];
    ask({ kind: 'route', id: routeAsk, start: { ...a }, end: { ...b }, night: chain.night });
  });
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    if (data.kind === 'shed') {
      if (data.id === shedAsk) map.shed = data.shed;
      return;
    }
    if (data.id !== routeAsk) return;
    if (!data.route) {
      $('status').textContent = 'No chain of summits works tonight, whatever the number of fires. Try bigger fires or clearer air.';
      return;
    }
    const known = SITES.map((s) => stationAt(terrain, s.id));
    const ends = [chain.stations[0], chain.stations.at(-1)] as [Station, Station];
    const stops = data.route.stops.map((p, i, all) =>
      i === 0 ? ends[0] : i === all.length - 1 ? ends[1] : (known.find((k) => distance(k, p) < 200) ?? { site: null, lat: p.lat, lon: p.lon, height: p.height }));
    const saved = chain.stations.length - stops.length;
    use(new Chain(terrain, stops, chain.night), `${stops.length} fires are enough tonight${saved > 0 ? `, ${saved} fewer than before` : ''}. Fewer cannot do it from any summit on the map.`);
  };
  $('share').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}${chain.toHash()}`;
    try {
      await navigator.clipboard.writeText(url);
      $('status').textContent = 'Link copied. It carries every fire and the weather.';
    } catch {
      $('status').textContent = url;
    }
  });
  const tryWith = (group: string, id: string): void => {
    const play = Chain.aeschylus(terrain, { ...DEFAULT_NIGHT });
    const i = play.stations.findIndex((s) => s.site && SITE.get(s.site)?.group === group);
    use(play.move(i, stationAt(terrain, id)), '');
    showLeg(Math.min(i, chain.legs.length - 1));
    $('legs').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
  };
  $('try-summit').addEventListener('click', () => tryWith('ida', 'ida'));
  $('try-mycenae').addEventListener('click', () => tryWith('palace', 'mycenae'));
  $('fit').addEventListener('click', () => map.fit());
  $('in').addEventListener('click', () => map.zoom(1.6));
  $('out').addEventListener('click', () => map.zoom(1 / 1.6));
  addEventListener('hashchange', () => {
    const next = Chain.fromHash(terrain, location.hash);
    if (next) use(next, '');
  });

  // ---- torches ------------------------------------------------------------------------

  const signals = (): ReturnType<typeof encode> => encode($<HTMLInputElement>('text').value);
  let torchRun = 0;
  function spell(active: number): void {
    $('greek').replaceChildren(...signals().map((s, i) => {
      const e = document.createElement(i === active ? 'b' : 'span');
      e.textContent = s.letter;
      return e;
    }));
  }
  function torchWords(): void {
    const list = signals();
    const longest = Math.max(...chain.legs.map((l) => l.metres));
    if (!list.length) {
      $('torch-says').textContent = 'Type some letters to send.';
      return;
    }
    $('torch-says').textContent = `${list.length} letters over ${chain.legs.length} legs would take ${sayTime(minutesToSend(list.length, chain.legs.length))}, at a minute a letter. But on the longest leg, ${km(longest)}, the lights would have to stand ${metres(spacing(longest))} apart to be counted, and each would have to be as big as a beacon. Polybius’s torches are for short hops.`;
  }
  function restTorches(): void {
    cancelAnimationFrame(torchRun);
    torchRun = 0;
    $('send').textContent = 'Send it';
    spell(-1);
    drawTorches($<HTMLCanvasElement>('signal'), signals()[0] ?? null, 0);
    torchWords();
  }
  $('text').addEventListener('input', restTorches);
  $('send').addEventListener('click', () => {
    if (torchRun) {
      restTorches();
      return;
    }
    const list = signals();
    if (!list.length) return;
    $('send').textContent = 'Stop';
    const t0 = performance.now();
    let shown = -1;
    const step = (now: number): void => {
      const t = Math.max(0, now - t0) / 1100;
      const i = Math.floor(t);
      const s = list[i];
      if (!s) {
        restTorches();
        return;
      }
      if (i !== shown) spell((shown = i));
      drawTorches($<HTMLCanvasElement>('signal'), t - i < 0.82 ? s : null, still ? 0 : now);
      torchRun = requestAnimationFrame(step);
    };
    torchRun = requestAnimationFrame(step);
  });
  $('signal').setAttribute('aria-label', 'Two rows of torches on a ridge, showing one letter at a time.');

  $('credit').textContent = `Terrain: ${terrain.meta.source}. ${terrain.meta.credit}.`;
  $<HTMLButtonElement>('light').disabled = false;
  show();
  restTorches();
  document.body.classList.add('ready');
}

async function boot(): Promise<void> {
  try {
    const [terrain] = await Promise.all([loadTerrain(), document.fonts.load('500 15px "Alegreya Sans"').catch(() => null), document.fonts.load('700 15px "Alegreya Sans"').catch(() => null)]);
    start(terrain);
  } catch (error) {
    console.error(error);
    $('loading').textContent = 'The terrain did not load. Check your connection and reload the page.';
  }
}

void boot();
