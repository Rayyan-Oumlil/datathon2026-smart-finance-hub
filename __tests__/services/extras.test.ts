import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_SCOPE } from '@/__tests__/test-user';
import { compareAssets } from '@/lib/services/compare';
import { simulateTrade } from '@/lib/services/portfolio';
import { resetReplayCache, sharedReplay, shareReplay } from '@/lib/services/replay';
import { createRule, evaluateRules } from '@/lib/services/rules-engine';
import { getToday } from '@/lib/services/today';
import { listDecisions } from '@/lib/store';
import { freshWorld, market, sourced } from './helpers';

const news = vi.hoisted(() => ({ articles: [] as unknown[] | null }));
vi.mock('@/lib/services/quotes', async (original) => (await import('./market-stub')).quotesMock(await original()));
vi.mock('@/lib/actions/finnhub.actions', () => ({
    getNews: async () => { if (!news.articles) throw new Error('down'); return news.articles; },
}));

beforeEach(async () => { news.articles = []; await freshWorld(); });

const article = (over: object) => ({ headline: 'A headline', url: 'https://example.com/a', source: 'Wire', datetime: 1_790_000_000, category: 'company', ...over });

describe('compareAssets', () => {
    it('gives both assets their price and the checks of the profile', async () => {
        market.signals.AAPL = { volatility1y: sourced(0.9) };
        const { sides, lines, correlation1y } = await compareAssets(['aapl', 'RY.TO'], 'en', TEST_SCOPE);
        expect(sides.map((side) => [side.symbol, side.price?.value])).toEqual([['AAPL', 100], ['RY.TO', 50]]);
        expect(sides[0].checks.filter((check) => !check.pass).map((check) => check.filter)).toEqual(['volatility']);
        expect(sides[1].checks.every((check) => check.pass)).toBe(true);
        expect([lines, correlation1y, sides[0].returns['1y']]).toEqual([null, null, null]);   // no closes: nothing invented
    });

    it('leaves out the demo ESG tag, as the watchlist does', async () => {
        const { sides } = await compareAssets(['AAPL', 'RY.TO'], 'en', TEST_SCOPE);
        expect(sides.flatMap((side) => side.checks.map((check) => check.filter))).not.toContain('esg');
    });

    it('refuses an unknown symbol and a reference value', async () => {
        await expect(compareAssets(['NOPE', 'AAPL'], 'en', TEST_SCOPE)).rejects.toMatchObject({ status: 404 });
        await expect(compareAssets(['AAPL', 'GOLD'], 'en', TEST_SCOPE)).rejects.toMatchObject({ status: 400 });
    });
});

describe('getToday', () => {
    it('names what moved, the trades of the day and only the news about that symbol', async () => {
        await simulateTrade({ symbol: 'AAPL', side: 'buy', amountCad: 500, acknowledgeConflict: true }, 'en', TEST_SCOPE);
        market.prices.AAPL = { value: 110, currency: 'USD', change: 10 };
        news.articles = [article({}), article({ category: 'general' }), article({ url: 'javascript:alert(1)' })];
        const { resetPortfolioCache } = await import('@/lib/services/portfolio');
        resetPortfolioCache();
        const today = await getToday('en', TEST_SCOPE);
        expect(today.movers).toEqual([expect.objectContaining({ symbol: 'AAPL', dayChangeCad: 50 })]);
        expect(today.trades).toEqual([expect.objectContaining({ symbol: 'AAPL', side: 'buy' })]);
        expect(today.headlines).toEqual([{ title: 'A headline', url: 'https://example.com/a', source: 'Wire', at: expect.any(String) }]);
        news.articles = null;
        expect((await getToday('en', TEST_SCOPE)).headlines).toBeNull();
    });

    it('says so when nothing moved, with the news of the largest company held', async () => {
        await simulateTrade({ symbol: 'RY.TO', side: 'buy', amountCad: 900, acknowledgeConflict: true }, 'en', TEST_SCOPE);
        await simulateTrade({ symbol: 'AAPL', side: 'buy', amountCad: 500, acknowledgeConflict: true }, 'en', TEST_SCOPE);
        news.articles = [article({})];
        const today = await getToday('en', TEST_SCOPE);
        expect([today.movers, today.quiet, today.newsSymbol, today.headlines?.length]).toEqual([[], 'unchanged', 'AAPL', 1]);
    });

    it('is empty for a portfolio that is all cash', async () => {
        expect(await getToday('en', TEST_SCOPE)).toMatchObject({ movers: [], trades: [], quiet: null, newsSymbol: null, headlines: [] });
    });
});

describe('the last trades made by rules', () => {
    it('stay in the answer after the rule acted, and leave out the visitor\'s own trades', async () => {
        await simulateTrade({ symbol: 'RY.TO', side: 'buy', amountCad: 100, acknowledgeConflict: true }, 'en', TEST_SCOPE);
        expect(await evaluateRules('en', TEST_SCOPE)).toMatchObject({ fired: [], checks: [], recent: [] });
        await createRule({ text: 'x', symbol: 'AAPL', trigger: { type: 'price_below', value: 120 }, action: { side: 'buy', amountCad: 200 } }, TEST_SCOPE);
        await evaluateRules('en', TEST_SCOPE);
        const later = await evaluateRules('en', TEST_SCOPE);
        expect(later.fired).toEqual([]);
        expect(later.recent).toEqual([expect.objectContaining({ symbol: 'AAPL', origin: 'rule', reason: expect.stringContaining('was below 120.00 USD') })]);
        expect(later.recent[0].reason).not.toContain(later.recent[0].ruleId);   // an internal id means nothing to the visitor
    });
});

describe('a shared replay', () => {
    const input = { portfolio: [{ symbol: 'XIU.TO', weightPct: 60 }], capitalCad: 10_000, strategy: null, startDate: '2021-01-04' };

    it('opens for anyone with the link, after the process forgot it, and is stored once', async () => {
        const id = await shareReplay(input, { scope: TEST_SCOPE });
        expect(await shareReplay(input, { scope: TEST_SCOPE })).toBe(id);
        resetReplayCache();
        const opened = await sharedReplay(id);
        expect(opened).toMatchObject({ replayId: id, params: { capitalCad: 10_000 } });
        const rows = await listDecisions(`share:${id}`);
        expect(rows).toHaveLength(1);
        expect(JSON.stringify(rows)).not.toContain(TEST_SCOPE.scopeId);
    }, 30_000);   // the first replay of a process reads the historical data

    it('runs a shared strategy again to the same result', async () => {
        const strategy = { name: 'Guard', version: 1, rules: [{ id: 'r1', kind: 'price_threshold', symbol: 'XIU.TO', trigger: { type: 'change_pct_below', value: -3 }, action: { side: 'sell', amountCad: 500 }, once: false }] };
        const id = await shareReplay({ ...input, strategy }, { scope: TEST_SCOPE });
        resetReplayCache();
        expect((await sharedReplay(id))?.params.strategy.rules).toHaveLength(1);
    });

    it('is null for an id nobody shared', async () => {
        expect(await sharedReplay('rp_00000000000000000000')).toBeNull();
        expect(await sharedReplay('../x')).toBeNull();
    });
});
