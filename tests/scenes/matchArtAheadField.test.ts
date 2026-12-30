import { afterEach, expect, it, vi } from 'vitest';
import type { TurfPixels } from '../../src/art/match/pitchWear';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it.each([100, 80, 60] as const)('starts an art worker with the frozen %sm field and matching fallback extent', async length => {
  vi.resetModules();
  vi.stubGlobal('name', length === 60 ? 'match-art' : `match-art--field-${length}`);
  const { FIELD_LENGTH } = await import('../../src/match/core/field');
  const { fieldOffsetX } = await import('../../src/scenes/matchField');
  const { paintFixtureArt } = await import('../../src/art/match/fixtureArt');
  const { pitchWearReady, pitchWear } = await import('../../src/art/match/pitchWear');
  const { fixtureArtFor, fixtureKits, warmMatchArt, clearFixtureArt } = await import('../../src/scenes/matchArtAhead');
  expect(FIELD_LENGTH).toBe(length);
  const kits = fixtureKits({ clubId: 'H', colors: ['#111111', '#ffffff'] }, { clubId: 'A', colors: ['#ff1111', '#eeeeee'] });
  const names: string[] = [];
  const messages: unknown[] = [];
  vi.stubGlobal('window', {});
  vi.stubGlobal('Worker', class {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(_url: URL, options: WorkerOptions) { names.push(options.name!); }
    postMessage(request: { warm?: number }): void {
      messages.push(request);
      if (!('warm' in request)) queueMicrotask(() => this.onerror?.());
    }
    terminate(): void {}
  });
  warmMatchArt();
  const offset = fieldOffsetX();
  const art = await fixtureArtFor(offset, kits);
  // A failed worker still finishes the correct turf before the scene builds.
  expect(pitchWearReady()).toBe(true);
  expect(pitchWear('wet')[1]!.buf.opaqueCount()).toBeGreaterThan(0);
  const here = paintFixtureArt(offset, kits);
  expect(names).toEqual([length === 60 ? 'match-art' : `match-art--field-${length}`]);
  expect(messages[0]).toEqual({ warm: offset });
  expect(messages[1]).toMatchObject({ offsetX: offset, kits });
  const extent = (chunks: typeof art.bg) => chunks.map(c => [c.x, c.y, c.buf.w, c.buf.h]);
  expect(extent(art.bg)).toEqual(extent(here.bg));
  expect(extent(art.fg)).toEqual(extent(here.fg));
  expect(art.key).toBe(here.key);
  clearFixtureArt();
}, 30_000);

it('takes the turf from the first worker reply even if the fixture changes in flight (#2069)', async () => {
  vi.resetModules();
  const { PixelBuffer } = await import('../../src/art/pixel');
  const { pitchWear, pitchWearReady, TURF_LAYERS } = await import('../../src/art/match/pitchWear');
  const { fieldOffsetX } = await import('../../src/scenes/matchField');
  const { fixtureArtFor, fixtureKits, warmMatchArt, clearFixtureArt } = await import('../../src/scenes/matchArtAhead');
  const requested: boolean[] = [];
  const replies: { turf?: TurfPixels }[] = [];
  const detached: number[] = [];
  let receive: ((event: { data: unknown }) => void) | null;
  // Use the real art worker and move its buffers across the test boundary.
  const scope = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    postMessage(value: { turf?: TurfPixels }, options: { transfer: ArrayBuffer[] }) {
      const data = structuredClone(value, options);
      replies.push(data);
      if (value.turf) for (const p of Object.values(value.turf).flat()) detached.push(p.buf.data.byteLength);
      receive?.({ data });
    },
  };
  vi.stubGlobal('self', scope);
  await import('../../src/art/match/artWorker');
  vi.stubGlobal('window', {});
  vi.stubGlobal('Worker', class {
    onmessage: typeof receive = null;
    postMessage(data: { warm?: number; turf?: boolean }) {
      if (!('warm' in data)) requested.push(!!data.turf);
      receive = this.onmessage;
      queueMicrotask(() => scope.onmessage!({ data }));
    }
    terminate() {}
  });
  warmMatchArt();
  expect(pitchWearReady()).toBe(false);
  const home = { clubId: 'H', colors: ['#111111', '#ffffff'] } as const;
  const away = { clubId: 'A', colors: ['#ff1111', '#eeeeee'] } as const;
  const offset = fieldOffsetX();
  const first = fixtureArtFor(offset, fixtureKits(home, away));
  const second = fixtureArtFor(offset, fixtureKits(away, home));
  await Promise.all([first, second]);
  expect(requested).toEqual([true, false]);
  expect(replies[1]?.turf).toBeUndefined();
  expect(detached).toEqual(Array(9).fill(0));
  expect(pitchWearReady()).toBe(true);
  for (const layer of TURF_LAYERS) {
    const received = replies[0]!.turf![layer];
    for (const [i, { buf }] of pitchWear(layer).entries()) {
      expect(buf).toBeInstanceOf(PixelBuffer);
      expect(buf.data).toBe(received[i]!.buf.data);
      expect(buf.data.byteLength).toBe(4 * buf.w * buf.h);
    }
  }
  clearFixtureArt();
}, 30_000);
