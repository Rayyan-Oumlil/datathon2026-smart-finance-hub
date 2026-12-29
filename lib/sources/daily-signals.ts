// The day's signals, collected once for everyone and kept in the shared store, so a visitor never waits on a
// provider and a restart loses nothing. Two documents: `signals` is the last complete set, the one served;
// `signals-next` is the set being collected, a slice at a time, by the daily collector (collectDailySlice).
// Until the new set is complete the previous one is served, flagged stale: every value in it still carries the
// time it was really fetched, which is how its age is shown.

import type { Sourced, SignalSet, UniverseEntry } from '@/lib/domain/types';
import { readShared, writeShared } from '@/lib/store';
import { collectSignals, type CollectOptions } from './signals';

export type DailySignals = {
    date: string;               // the day the set was collected for (Toronto date)
    collectedAt: string;
    stale: boolean;             // true when the set is from an earlier day
    fxUsdCad?: Sourced;
    signals: SignalSet[];
};
type DailySet = Omit<DailySignals, 'stale'>;
export type SliceProgress = { date: string; done: number; total: number; complete: boolean };

const SERVED = 'signals';
const NEXT = 'signals-next';
// Below this share of prices the providers were down: the set served now is better than the new one
const MIN_PRICED = 0.8;

// The day turns over with the Toronto market, not at midnight UTC
export const marketDate = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(now);

/** The day of the set being served, or null when there is none yet. */
export const servedDate = async (): Promise<string | null> => (await readShared<DailySet>(SERVED))?.date ?? null;

/** Collects every entry now and serves the result as today's set. */
export async function refreshDailySignals(entries: UniverseEntry[], options: CollectOptions = {}): Promise<DailySignals> {
    const collected = await collectSignals(entries, options);
    const set: DailySet = { date: marketDate(), collectedAt: new Date().toISOString(), ...collected };
    await writeShared(SERVED, set);
    return { ...set, stale: false };
}

/**
 * Signals for these entries, in their order, from the set being served (stale: true when it is an earlier day's);
 * collected now when there is none yet. Entries the set does not hold are collected now, and added when it is today's.
 */
export async function loadDailySignals(entries: UniverseEntry[], options: CollectOptions = {}): Promise<DailySignals> {
    const served = await readShared<DailySet>(SERVED);
    if (!served) return refreshDailySignals(entries, options);

    const today = marketDate();
    const held = new Map(served.signals.map((set) => [set.symbol, set]));
    const absent = entries.filter((entry) => !held.has(entry.symbol));
    const fresh = absent.length > 0 ? await collectSignals(absent, options) : undefined;
    for (const set of fresh?.signals ?? []) held.set(set.symbol, set);
    const full: DailySet = { ...served, fxUsdCad: served.fxUsdCad ?? fresh?.fxUsdCad, signals: [...held.values()] };
    if (fresh && full.date === today) await writeShared(SERVED, full);
    // The list row may have been edited since the set was collected; the caller's entry is the current one
    return { ...full, stale: full.date !== today, signals: entries.map((entry) => ({ ...held.get(entry.symbol)!, entry })) };
}

/**
 * Collects as many of the day's missing entries as fit in budgetMs, keeps them, and serves the new set once it is
 * whole. Called again until complete, by one collector at a time; a call after a restart goes on where it stopped.
 */
export async function collectDailySlice(universe: UniverseEntry[], budgetMs: number, options: CollectOptions = {}): Promise<SliceProgress> {
    const date = marketDate();
    const total = universe.length;
    const missingFrom = (set: DailySet | null) => {
        const held = new Set(set?.signals.map(({ symbol }) => symbol));
        return universe.filter((entry) => !held.has(entry.symbol));
    };
    const served = await readShared<DailySet>(SERVED);
    if (served?.date === date && missingFrom(served).length === 0) return { date, done: total, total, complete: true };

    const started = await readShared<DailySet>(NEXT);
    const before = started?.date === date ? started : null;
    const slice = await collectSignals(missingFrom(before), { ...options, until: Date.now() + budgetMs });
    const next: DailySet = {
        date,
        collectedAt: new Date().toISOString(),
        fxUsdCad: slice.fxUsdCad ?? before?.fxUsdCad,
        signals: [...(before?.signals ?? []), ...slice.signals],
    };
    const left = missingFrom(next).length;
    if (left > 0) {
        await writeShared(NEXT, next);
        return { date, done: total - left, total, complete: false };
    }
    const priced = next.signals.filter((set) => set.price).length;
    if (priced < total * MIN_PRICED) {
        await writeShared(NEXT, { ...next, signals: next.signals.filter((set) => set.price) });
        throw new Error(`daily signals: only ${priced} of ${total} entries have a price; the previous set stays`);
    }
    await writeShared(SERVED, next);
    return { date, done: total, total, complete: true };
}
