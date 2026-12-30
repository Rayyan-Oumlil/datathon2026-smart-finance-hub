// Two assets side by side: the last price, what the daily closes say, and the profile's own checks on each.
// Facts only: nothing here ranks one above the other.

import type { FilterCheck, Sourced, UniverseEntry } from '@/lib/domain/types';
import type { Scope } from '@/lib/session';
import { shownChecks } from '@/components/watchlist/format';
import { RULES } from '@/lib/rules';
import { getEntry } from '@/lib/universe';
import { runFilters } from '@/lib/watchlist/filters';
import type { Locale } from '@/lib/watchlist/text';
import { ServiceError } from './errors';
import { correlation, maxDrawdown, periodReturn, windowOf, type Series } from './portfolio-stats';
import { getProfile } from './profile';
import { dailyClosesFor, isTradable, liveQuote, signalsFor } from './quotes';
import { serviceRef } from './text';

export type CompareFact = 'marketCapUsd' | 'pe' | 'revenueGrowthPct' | 'beta' | 'volatility1y';
export type CompareSide = {
    symbol: string;
    name: string;
    assetClass: UniverseEntry['assetClass'];
    sector: string | null;
    price: Sourced | null;
    changePercent: Sourced | null;
    facts: Record<CompareFact, Sourced | null>;
    /** From one year of daily closes, in %; null when there are not enough. */
    returns: { '1m': number | null; '3m': number | null; '1y': number | null };
    worstFall1y: number | null;
    closes: Pick<Sourced<unknown>, 'source' | 'fetchedAt' | 'asOf'> | null;
    checks: FilterCheck[];
};
export type Comparison = {
    sides: [CompareSide, CompareSide];
    /** How closely the two moved together over a year, from -1 to 1. */
    correlation1y: number | null;
    /** Both price lines on the dates they share, 100 = the first one. */
    lines: { dates: string[]; index: [number[], number[]] } | null;
};

function entryOf(symbol: string): UniverseEntry {
    const entry = getEntry(symbol);
    if (!entry) throw new ServiceError(404, serviceRef('svc.not_in_universe', { symbol: symbol.trim().toUpperCase() }));
    if (!isTradable(entry)) throw new ServiceError(400, serviceRef('svc.reference_value', { name: entry.name }));
    return entry;
}

function sharedLines(a: Series, b: Series): Comparison['lines'] {
    const inB = new Map(windowOf(b.closes.value, '1y').map((row) => [row.date, row.close]));
    const rows = windowOf(a.closes.value, '1y').filter((row) => inB.has(row.date));
    if (rows.length < 2) return null;
    const rebase = (values: number[]) => values.map((value) => Math.round((value / values[0]) * 1e4) / 100);
    return { dates: rows.map((row) => row.date), index: [rebase(rows.map((row) => row.close)), rebase(rows.map((row) => inB.get(row.date)!))] };
}

export async function compareAssets(symbols: [string, string], locale: Locale, scope?: Scope): Promise<Comparison> {
    const entries = symbols.map(entryOf);
    const profile = await getProfile(locale, scope);
    if (!profile) throw new ServiceError(409, serviceRef('svc.no_profile', {}));

    const read = await Promise.all(entries.map(async (entry) => {
        const [quote, day, closes] = await Promise.all([
            liveQuote(entry, { forScreen: true }).catch(() => null),
            signalsFor(entry),
            dailyClosesFor(entry).catch(() => null),
        ]);
        return { entry, quote, day, series: closes && { symbol: entry.symbol, closes } };
    }));

    const sides = read.map(({ entry, quote, day: { signals, fxUsdCad }, series }): CompareSide => ({
        symbol: entry.symbol,
        name: entry.name,
        assetClass: entry.assetClass,
        sector: entry.sector ?? null,
        price: quote?.price ?? null,
        changePercent: quote?.changePercent ?? null,
        facts: {
            marketCapUsd: signals.marketCapUsd ?? null, pe: signals.pe ?? null, revenueGrowthPct: signals.revenueGrowthPct ?? null,
            beta: signals.beta ?? null, volatility1y: signals.volatility1y ?? null,
        },
        returns: {
            '1m': series && periodReturn(series, '1m').result,
            '3m': series && periodReturn(series, '3m').result,
            '1y': series && periodReturn(series, '1y').result,
        },
        worstFall1y: series && maxDrawdown(series, '1y').result,
        closes: series && { source: series.closes.source, fetchedAt: series.closes.fetchedAt, asOf: series.closes.asOf },
        checks: shownChecks(runFilters(signals, profile, RULES, fxUsdCad, locale)),
    }));
    const [a, b] = read.map(({ series }) => series);
    return {
        sides: [sides[0], sides[1]],
        correlation1y: a && b ? correlation(a, b, '1y').result : null,
        lines: a && b ? sharedLines(a, b) : null,
    };
}
