// "What changed today" on the simulated portfolio: read from the figures the Portfolio tab already shows, plus the
// published headlines about the position that moved it most. No AI: every line can be checked against its source.

import { getNews } from '@/lib/actions/finnhub.actions';
import type { SimulatedTrade } from '@/lib/domain/types';
import { hasFinnhubCompanyData } from '@/lib/markets';
import type { Scope } from '@/lib/session';
import { marketDate } from '@/lib/sources/daily-signals';
import type { Locale } from '@/lib/watchlist/text';
import { getPortfolio, type PositionView } from './portfolio';

const MAX_MOVERS = 3;
const MAX_HEADLINES = 2;

export type Mover = Pick<PositionView, 'symbol' | 'name' | 'price'> & { dayChangeCad: number; dayChangePct: number | null };
export type Headline = { title: string; url: string; source: string; at: string };
export type Today = {
    market: { open: boolean; lastSession: string };
    movers: Mover[];
    /** The simulated trades of the session's day, newest first. */
    trades: Array<Pick<SimulatedTrade, 'id' | 'symbol' | 'side' | 'origin' | 'valueCad'>>;
    /** About the first mover. null: the news source did not answer. */
    headlines: Headline[] | null;
};

async function headlinesFor(symbol: string | undefined): Promise<Headline[] | null> {
    if (!symbol || !hasFinnhubCompanyData(symbol)) return [];
    const articles = await getNews([symbol]).catch(() => null);
    // Without company news the source answers with general news, which says nothing about this symbol
    return articles && articles
        .filter((article) => article.category === 'company' && /^https?:\/\//.test(article.url))
        .slice(0, MAX_HEADLINES)
        .map((article) => ({ title: article.headline, url: article.url, source: article.source, at: new Date(article.datetime * 1000).toISOString() }));
}

export async function getToday(locale: Locale, scope?: Scope): Promise<Today> {
    const { market, positions, portfolio } = await getPortfolio(locale, scope);
    const movers = positions
        .flatMap(({ symbol, name, price, dayChangeCad, dayChangePct }) => (dayChangeCad ? [{ symbol, name, price, dayChangeCad, dayChangePct }] : []))
        .sort((a, b) => Math.abs(b.dayChangeCad) - Math.abs(a.dayChangeCad))
        .slice(0, MAX_MOVERS);
    const trades = portfolio.trades
        .filter((trade) => marketDate(new Date(trade.at)) >= market.lastSession)
        .map(({ id, symbol, side, origin, valueCad }) => ({ id, symbol, side, origin, valueCad }))
        .reverse();
    return { market, movers, trades, headlines: await headlinesFor(movers[0]?.symbol) };
}
