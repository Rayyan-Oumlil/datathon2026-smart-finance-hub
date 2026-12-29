import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UniverseEntry } from '@/lib/domain/types';
import { collectDailySlice, loadDailySignals, marketDate, refreshDailySignals } from '@/lib/sources/daily-signals';
import { readShared } from '@/lib/store';
import { resetMemoryStore } from '@/lib/store/memory';
import { freshCache, mockProviders } from './helpers';

beforeEach(() => {
    freshCache();
    resetMemoryStore();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-14T22:00:00Z'));
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const entry = (symbol: string, assetClass: UniverseEntry['assetClass'], market: UniverseEntry['market']): UniverseEntry =>
    ({ symbol, name: symbol, assetClass, market, themes: [], esg: 'not screened', listSource: 'test list' });
const RY = entry('RY.TO', 'stock', 'Canada');
const BTC = entry('BTC', 'crypto', 'none');
const CA5Y = entry('CA5Y', 'bond_yield', 'none');

describe('daily signals', () => {
    it('dates the file by the Toronto day, not the UTC day', () => {
        expect(marketDate(new Date('2026-11-15T03:00:00Z'))).toBe('2026-11-14');
        expect(marketDate(new Date('2026-11-15T06:00:00Z'))).toBe('2026-11-15');
    });

    it('collects once, stores the set, then answers from it without calling a provider', async () => {
        const calls = mockProviders();
        const first = await loadDailySignals([RY, BTC]);
        expect(first).toMatchObject({ date: '2026-11-14', stale: false });
        const callsAfterFirst = calls.length;

        vi.setSystemTime(new Date('2026-11-14T23:30:00Z'));
        const second = await loadDailySignals([BTC, RY]);
        expect(calls.length).toBe(callsAfterFirst);
        expect(second.signals.map((set) => set.symbol)).toEqual(['BTC', 'RY.TO']);
        expect(second.signals[1].price?.fetchedAt).toBe('2026-11-14T22:00:00.000Z');
    });

    it('serves the earlier set as stale, each value keeping the time it was fetched', async () => {
        mockProviders();
        await refreshDailySignals([RY, BTC]);
        vi.setSystemTime(new Date('2026-11-16T15:00:00Z'));
        const calls = mockProviders(() => ({ status: 503 }));
        const later = await loadDailySignals([RY]);
        expect(later).toMatchObject({ date: '2026-11-14', stale: true, collectedAt: '2026-11-14T22:00:00.000Z' });
        expect(later.signals[0].price).toMatchObject({ value: 288.37, fetchedAt: '2026-11-14T22:00:00.000Z' });
        expect(later.fxUsdCad?.fetchedAt).toBe('2026-11-14T22:00:00.000Z');
        expect(calls).toHaveLength(0);
    });

    it('collects an entry missing from the set of the day and adds it', async () => {
        mockProviders();
        await refreshDailySignals([RY]);
        const loaded = await loadDailySignals([RY, CA5Y]);
        expect(loaded.signals.map((set) => set.symbol)).toEqual(['RY.TO', 'CA5Y']);
        expect(loaded.signals[1].price?.value).toBe(3.53);
        const stored = await readShared<{ signals: Array<{ symbol: string }> }>('signals');
        expect(stored?.signals.map((set) => set.symbol)).toEqual(['RY.TO', 'CA5Y']);
    });

    it('refresh replaces the set with a new collection', async () => {
        mockProviders();
        await refreshDailySignals([RY]);
        vi.setSystemTime(new Date('2026-11-14T23:00:00Z'));
        const again = await refreshDailySignals([RY, BTC]);
        expect(again.collectedAt).toBe('2026-11-14T23:00:00.000Z');
        expect(again.signals).toHaveLength(2);
    });

    it('collects a day in slices, goes on where it stopped, and serves the earlier set until the new one is whole', async () => {
        const universe = [RY, BTC, CA5Y, entry('XIU.TO', 'etf', 'Canada'), entry('ETH', 'crypto', 'none')];
        mockProviders();
        await refreshDailySignals(universe);
        vi.setSystemTime(new Date('2026-11-16T15:00:00Z'));

        // A slice starts nothing after its budget: here every entry takes a second
        const slow = { concurrency: 1, onProgress: () => { vi.setSystemTime(Date.now() + 1000); } };
        expect(await collectDailySlice(universe, 2500, slow)).toEqual({ date: '2026-11-16', done: 3, total: 5, complete: false });
        expect(await loadDailySignals(universe)).toMatchObject({ date: '2026-11-14', stale: true });

        expect(await collectDailySlice(universe, 2500, slow)).toMatchObject({ done: 5, complete: true });
        const served = await loadDailySignals(universe);
        expect(served).toMatchObject({ date: '2026-11-16', stale: false });
        expect(served.signals.map((set) => set.symbol)).toEqual(['RY.TO', 'BTC', 'CA5Y', 'XIU.TO', 'ETH']);

        const calls = mockProviders();
        expect(await collectDailySlice(universe, 500)).toMatchObject({ complete: true });
        expect(calls).toHaveLength(0);
    });

    it('keeps the earlier set and fails when the providers gave almost no price', async () => {
        mockProviders();
        await refreshDailySignals([RY, BTC]);
        vi.setSystemTime(new Date('2026-11-18T15:00:00Z'));
        freshCache();
        mockProviders(() => ({ status: 503 }));
        await expect(collectDailySlice([RY, BTC], 60_000)).rejects.toThrow('only 0 of 2 entries have a price');
        expect(await loadDailySignals([RY, BTC])).toMatchObject({ date: '2026-11-14', stale: true });
    });
});
